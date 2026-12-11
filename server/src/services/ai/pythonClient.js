import crypto from 'node:crypto';
import MlSample from '../../models/MlSample.js';
import env from '../../config/env.js';

const DEFAULT_TIMEOUT_MS = Number(process.env.PYTHON_AI_TIMEOUT_MS || (process.env.VERCEL ? 12000 : 8000));
const FAST_TIMEOUT_MS = Number(process.env.PYTHON_AI_FAST_TIMEOUT_MS || 2200);

const mlDiagnostics = {
  lastError: null,
  lastSuccessAt: null,
  lastSyncCount: 0,
  modelMeta: null
};

export const pythonAiDiagnostics = () => ({
  url: resolvePythonAiUrl(),
  ...mlDiagnostics
});

export const resolvePythonAiUrl = () => {
  const configured = String(process.env.AI_SERVICE_URL || '').trim().replace(/\/+$/, '');
  if (['off', 'disabled', 'none', 'false'].includes(configured.toLowerCase())) return null;
  if (configured) return configured;

  if (process.env.VERCEL) {
    const host =
      process.env.VERCEL_ENV === 'production'
        ? process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
        : process.env.VERCEL_URL;
    return host ? `https://${host}/api/py` : null;
  }

  return 'http://127.0.0.1:8000';
};

const resolveInternalSecret = () => {
  const explicit = String(process.env.AI_INTERNAL_SECRET || '').trim();
  if (explicit) return explicit;
  if (env.jwtSecret) {
    return crypto.createHmac('sha256', env.jwtSecret).update('certiverify-python-internal').digest('hex');
  }
  return '';
};

const endpointFor = (base, path) => {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (base.endsWith('/api/py')) {
    const stripped = clean.startsWith('/api/') ? clean.slice('/api'.length) : clean;
    return `${base}${stripped}`;
  }
  return `${base}${clean}`;
};

const internalHeaders = (extra = {}) => {
  const secret = resolveInternalSecret();
  return {
    ...(secret ? { 'x-ai-secret': secret } : {}),
    ...extra
  };
};

const fetchJson = async (url, { method = 'GET', body = undefined, headers = {}, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) => {
  const res = await fetch(url, {
    method,
    headers: internalHeaders(headers),
    body,
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    const text = (await res.text()).slice(0, 200);
    throw new Error(`HTTP ${res.status}: ${text}`);
  }
  return res.json();
};

export const getPythonHealth = async () => {
  const base = resolvePythonAiUrl();
  if (!base) return { available: false, reason: 'Python AI disabled.' };
  try {
    const data = await fetchJson(endpointFor(base, '/health'), { timeoutMs: FAST_TIMEOUT_MS });
    mlDiagnostics.lastError = null;
    mlDiagnostics.lastSuccessAt = new Date().toISOString();
    mlDiagnostics.modelMeta = data;
    return { available: true, url: base, ...data };
  } catch (err) {
    mlDiagnostics.lastError = err.message;
    return { available: false, url: base, reason: err.message };
  }
};

export const getPythonMlStatus = async () => {
  const base = resolvePythonAiUrl();
  if (!base) return null;
  try {
    const data = await fetchJson(endpointFor(base, '/api/ml/status'), { timeoutMs: FAST_TIMEOUT_MS });
    mlDiagnostics.lastError = null;
    mlDiagnostics.lastSuccessAt = new Date().toISOString();
    mlDiagnostics.modelMeta = data;
    return data;
  } catch (err) {
    mlDiagnostics.lastError = err.message;
    return null;
  }
};

export const syncAndRetrainPythonMl = async () => {
  const samples = await MlSample.find().sort({ updatedAt: -1 }).limit(500).lean();
  mlDiagnostics.lastSyncCount = samples.length;

  const base = resolvePythonAiUrl();
  if (!base) return { synced: false, feedbackSamples: samples.length, reason: 'Python AI disabled.' };

  try {
    const meta = await fetchJson(endpointFor(base, '/api/ml/retrain'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        use_existing_feedback: false,
        feedback_samples: samples.map((s) => ({
          features: s.features,
          label: s.label,
          source: s.source || 'reviewer_decision',
          application_id: String(s.application),
          document_type: s.documentTypeCode || null,
          note: s.note || null,
          retrain: false
        }))
      }),
      timeoutMs: DEFAULT_TIMEOUT_MS
    });
    mlDiagnostics.lastError = null;
    mlDiagnostics.lastSuccessAt = new Date().toISOString();
    mlDiagnostics.modelMeta = meta;
    return { synced: true, feedbackSamples: samples.length, model: meta };
  } catch (err) {
    mlDiagnostics.lastError = err.message;
    return { synced: false, feedbackSamples: samples.length, reason: err.message };
  }
};

export const analyzeFileWithPython = async ({
  buffer,
  filename = 'certificate',
  contentType = 'application/octet-stream',
  expected = {},
  ocrConsistencyOverride = null,
  syncIfStale = true
}) => {
  const base = resolvePythonAiUrl();
  if (!base) return { available: false, reason: 'Python AI disabled.' };

  try {
    const formData = new FormData();
    const blob = new Blob([buffer], { type: contentType || 'application/octet-stream' });
    formData.append('file', blob, filename);
    if (expected.fullName) formData.append('student_name', expected.fullName);
    if (expected.enrollmentNo) formData.append('enrollment_no', expected.enrollmentNo);
    if (expected.title) formData.append('title', expected.title);
    if (expected.issuer) formData.append('issuer', expected.issuer);
    if (expected.externalCertId) formData.append('external_cert_id', expected.externalCertId);
    if (typeof ocrConsistencyOverride === 'number') {
      formData.append('ocr_consistency_override', String(ocrConsistencyOverride));
    }

    const payload = await fetchJson(endpointFor(base, '/api/verify/analyze'), {
      method: 'POST',
      body: formData,
      timeoutMs: DEFAULT_TIMEOUT_MS
    });

    // If a cold-started serverless Python worker has stale feedback_samples vs MongoDB, sync it once and re-score features.
    if (syncIfStale && payload?.fraud?.ml?.features) {
      const dbCount = await MlSample.estimatedDocumentCount().catch(() => 0);
      const workerSamples = Number(payload.fraud.ml.feedback_samples ?? 0);
      if (dbCount > 0 && workerSamples !== dbCount) {
        const retrained = await syncAndRetrainPythonMl();
        if (retrained.synced) {
          const freshMl = await fetchJson(endpointFor(base, '/api/ml/predict-features'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload.fraud.ml.features),
            timeoutMs: FAST_TIMEOUT_MS
          }).catch(() => null);
          if (freshMl) {
            payload.fraud.ml = freshMl;
            payload.fraud.risk_score = Math.round(freshMl.ml_risk_score * 10) / 10;
            payload.fraud.authenticity_score = Math.round((100 - payload.fraud.risk_score) * 10) / 10;
          }
        }
      }
    }

    mlDiagnostics.lastError = null;
    mlDiagnostics.lastSuccessAt = new Date().toISOString();
    return { available: true, ...payload };
  } catch (err) {
    mlDiagnostics.lastError = err.message;
    return { available: false, reason: err.message };
  }
};

export const classifyTopicWithPython = async (question) => {
  const base = resolvePythonAiUrl();
  if (!base || !question) return null;
  try {
    return await fetchJson(endpointFor(base, '/api/assistant/classify'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
      timeoutMs: FAST_TIMEOUT_MS
    });
  } catch {
    return null;
  }
};

export const buildMlSamplePayload = ({
  application,
  label,
  source = 'reviewer_decision',
  recordedBy = null,
  note = ''
}) => {
  const features = application?.ai?.ml?.features;
  if (!application?._id || !features || typeof features !== 'object') return null;

  return {
    application: application._id,
    applicationNo: application.applicationNo || String(application._id),
    documentTypeCode: application.documentTypeCode || '',
    features,
    label: Number(label) === 1 ? 1 : 0,
    source,
    recordedBy,
    note: String(note || '').slice(0, 300)
  };
};

export const recordMlFeedbackSample = async ({
  application,
  label,
  source = 'reviewer_decision',
  recordedBy = null,
  note = '',
  retrain = true
}) => {
  const doc = buildMlSamplePayload({ application, label, source, recordedBy, note });
  if (!doc) return null;

  await MlSample.findOneAndUpdate(
    { application: application._id },
    doc,
    { upsert: true, new: true }
  );

  if (!retrain) return { synced: false, deferred: true };
  return syncAndRetrainPythonMl();
};
