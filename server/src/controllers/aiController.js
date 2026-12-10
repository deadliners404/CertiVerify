import mongoose from 'mongoose';
import { z } from 'zod';
import Application from '../models/Application.js';
import Attachment from '../models/Attachment.js';
import DocumentType from '../models/DocumentType.js';
import MlSample from '../models/MlSample.js';
import { canAccessDepartment } from '../middleware/auth.js';
import { sniffFileType } from '../middleware/upload.js';
import { analyzeApplication } from '../services/ai/risk.js';
import { runOcr, extractAndMatch } from '../services/ai/ocr.js';
import { analyzeTamper } from '../services/ai/tamper.js';
import { computePhash } from '../services/ai/phash.js';
import { cloudAvailable, cloudDiagnostics } from '../services/ai/cloud.js';
import { askAssistant } from '../services/ai/assistant.js';
import { summarizeApplication } from '../services/ai/summary.js';
import { explainVerification } from '../services/ai/explain.js';
import {
  analyzeFileWithPython,
  getPythonHealth,
  getPythonMlStatus,
  pythonAiDiagnostics,
  recordMlFeedbackSample,
  syncAndRetrainPythonMl
} from '../services/ai/pythonClient.js';
import { verifyByIdentifier } from '../services/verify.js';
import { recordAudit, AUDIT } from '../services/audit.js';
import env from '../config/env.js';

export const assistantSchema = z.object({ question: z.string().min(2).max(500) });
export const mlFeedbackSchema = z.object({
  applicationId: z.string().min(1),
  label: z.union([z.literal(0), z.literal(1)]),
  note: z.string().max(300).optional()
});

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export const getStatus = async (req, res) => {
  const [diagnostics, pyHealth] = await Promise.all([
    Promise.resolve(cloudDiagnostics()),
    getPythonHealth()
  ]);

  const isAdmin = req.user?.role === 'ADMIN';

  res.json({
    local: {
      ocr: env.ai.ocrEnabled,
      duplicateDetection: true,
      imageForensics: true,
      riskScoring: true,
      assistant: true,
      summary: true
    },
    python: {
      enabled: Boolean(pythonAiDiagnostics().url),
      online: Boolean(pyHealth.available),
      mlReady: Boolean(pyHealth.mlReady),
      modelName: pyHealth.modelName || 'CertiVerifyRandomForest',
      modelVersion: pyHealth.modelVersion || null,
      ...(isAdmin
        ? {
            service: pyHealth.service || 'certiverify-python-ai',
            cvAccuracy: pyHealth.cvAccuracy ?? null,
            totalSamples: pyHealth.totalSamples ?? null,
            feedbackSamples: pyHealth.feedbackSamples ?? null,
            reason: pyHealth.available ? null : pyHealth.reason
          }
        : {})
    },
    cloud: {
      enabled: env.ai.cloudEnabled,
      configured: cloudAvailable(),
      lastError: isAdmin ? diagnostics.lastError : Boolean(diagnostics.lastError),
      ...(isAdmin
        ? {
            provider: env.ai.cloudProvider,
            model: diagnostics.resolvedModel || env.ai.cloudModel || (env.ai.cloudProvider === 'openai' ? 'gpt-4o-mini' : '(auto-detect on first call)'),
            modelSource: diagnostics.modelSource,
            lastSuccessAt: diagnostics.lastSuccessAt,
            calls: diagnostics.calls
          }
        : {})
    }
  });
};

export const postAssistant = async (req, res, next) => {
  try {
    const types = await DocumentType.find({ isActive: true }).sort({ order: 1, name: 1 }).lean();
    let applications = [];

    if (req.user?.role === 'STUDENT') {
      applications = await Application.find({ student: req.user._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('documentTypeName status submittedAt')
        .lean();
    }

    const result = await askAssistant({ question: req.validated.body.question, user: req.user, types, applications });
    res.json({
      ...result,
      cloudNote: env.ai.cloudEnabled && result.source !== 'cloud' ? 'Cloud AI temporarily unavailable' : null
    });
  } catch (err) {
    next(err);
  }
};

export const getApplicationSummary = async (req, res, next) => {
  try {
    const application = await Application.findById(req.params.applicationId);
    if (!application) return res.status(404).json({ message: 'Application not found.' });

    if (!canAccessDepartment(req.user, application.profileSnapshot?.department)) {
      return res.status(403).json({ message: 'This application belongs to another department.' });
    }

    const [documentType, attachments] = await Promise.all([
      DocumentType.findById(application.documentType),
      Attachment.find({ application: application._id }).select('-data')
    ]);

    const summary = await summarizeApplication({ application, documentType, attachments, ai: application.ai || {} });
    return res.json(summary);
  } catch (err) {
    return next(err);
  }
};

export const explainVerificationResult = async (req, res, next) => {
  try {
    const raw = req.params.identifier ?? req.params[0] ?? '';
    const result = await verifyByIdentifier(safeDecode(raw));
    const explanation = await explainVerification(result);
    res.json(explanation);
  } catch (err) {
    next(err);
  }
};

export const previewFileAnalysis = async (req, res, next) => {
  if (!req.file) return res.status(400).json({ message: 'No file received.' });

  try {
    const sniffed = sniffFileType(req.file.buffer);
    if (!sniffed) return res.status(400).json({ message: 'Only PDF, JPG or PNG files are accepted.' });

    const expected = {
      fullName: req.body.fullName || '',
      enrollmentNo: req.body.enrollmentNo || ''
    };

    const py = await analyzeFileWithPython({
      buffer: req.file.buffer,
      filename: req.file.originalname,
      contentType: sniffed.contentType,
      expected
    });

    if (py.available && py.fraud) {
      let ocrBlock;
      if (py.ocr?.ocr_available) {
        ocrBlock = {
          available: true,
          confidence: py.ocr.ocr_confidence,
          text: String(py.ocr.extracted_text || '').slice(0, 1200),
          match: {
            extracted: py.ocr.extracted_fields || {},
            matches: {
              name: py.ocr.matched_fields?.includes('studentName')
                ? true
                : py.ocr.mismatched_fields?.includes('studentName')
                  ? false
                  : null,
              enrollmentNo: py.ocr.matched_fields?.includes('enrollmentNo')
                ? true
                : py.ocr.mismatched_fields?.includes('enrollmentNo')
                  ? false
                  : null
            }
          }
        };
      } else {
        const nodeOcr = await runOcr(req.file.buffer, sniffed.contentType);
        const match = nodeOcr.available ? extractAndMatch(nodeOcr.text, expected) : null;
        ocrBlock = nodeOcr.available
          ? { available: true, confidence: nodeOcr.confidence, text: nodeOcr.text.slice(0, 1200), match }
          : nodeOcr;
      }

      return res.json({
        file: { name: req.file.originalname, type: sniffed.contentType, size: req.file.size },
        phash: py.fraud.phash || (sniffed.contentType.startsWith('image/') ? await computePhash(req.file.buffer) : null),
        tamper: {
          available: true,
          score: py.fraud.risk_score,
          cues: py.fraud.flags,
          metrics: py.fraud.metrics,
          engine: 'python-ml'
        },
        ml: py.fraud.ml || null,
        ocr: ocrBlock
      });
    }

    const phash = sniffed.contentType.startsWith('image/') ? await computePhash(req.file.buffer) : null;
    const tamper = await analyzeTamper(req.file.buffer, sniffed.contentType);
    const ocr = await runOcr(req.file.buffer, sniffed.contentType);
    const match = ocr.available ? extractAndMatch(ocr.text, expected) : null;

    return res.json({
      file: { name: req.file.originalname, type: sniffed.contentType, size: req.file.size },
      phash,
      tamper,
      ml: null,
      ocr: ocr.available
        ? { available: true, confidence: ocr.confidence, text: ocr.text.slice(0, 1200), match }
        : ocr
    });
  } catch (error) {
    return next(error);
  }
};

export const reanalyzeApplication = async (req, res, next) => {
  try {
    const application = await Application.findById(req.params.id);
    if (!application) return res.status(404).json({ message: 'Application not found.' });
    if (!canAccessDepartment(req.user, application.profileSnapshot?.department)) {
      return res.status(403).json({ message: 'This application belongs to another department.' });
    }

    application.ai = await analyzeApplication(application);
    await application.save();

    await recordAudit({
      req,
      action: AUDIT.AI_ANALYZED,
      targetType: 'Application',
      targetId: application._id,
      targetLabel: application.applicationNo,
      metadata: { score: application.ai.score, level: application.ai.level, mlUsed: Boolean(application.ai?.ml?.used) }
    });

    return res.json({ ai: application.ai });
  } catch (err) {
    return next(err);
  }
};

export const getMlModelStatus = async (req, res, next) => {
  try {
    const [pyStatus, storedSamples] = await Promise.all([
      getPythonMlStatus(),
      MlSample.countDocuments()
    ]);

    return res.json({
      online: Boolean(pyStatus),
      storedFeedbackSamples: storedSamples,
      model: pyStatus || {
        status: 'fallback',
        model_name: 'CertiVerifyRandomForest',
        model_version: 'offline',
        feedback_samples: storedSamples
      }
    });
  } catch (err) {
    return next(err);
  }
};

export const submitMlFeedback = async (req, res, next) => {
  try {
    const { applicationId, label, note } = req.validated.body;
    if (!mongoose.isValidObjectId(applicationId)) {
      return res.status(400).json({ message: 'Invalid application id.' });
    }
    const application = await Application.findById(applicationId);
    if (!application) return res.status(404).json({ message: 'Application not found.' });
    if (!canAccessDepartment(req.user, application.profileSnapshot?.department)) {
      return res.status(403).json({ message: 'This application belongs to another department.' });
    }
    if (!application.ai?.ml?.features) {
      return res.status(400).json({ message: 'Re-run AI analysis on this application first to capture ML features.' });
    }

    const sync = await recordMlFeedbackSample({
      application,
      label,
      source: 'manual_reviewer_feedback',
      recordedBy: req.user._id,
      note: note || `Labeled ${label === 1 ? 'suspicious' : 'authentic'} by ${req.user.username}`
    });

    await recordAudit({
      req,
      action: AUDIT.AI_ANALYZED,
      targetType: 'Application',
      targetId: application._id,
      targetLabel: application.applicationNo,
      metadata: { mlFeedbackLabel: label, synced: Boolean(sync?.synced), feedbackSamples: sync?.feedbackSamples }
    });

    return res.json({
      ok: true,
      label,
      synced: Boolean(sync?.synced),
      feedbackSamples: sync?.feedbackSamples ?? 0,
      model: sync?.model || null
    });
  } catch (err) {
    return next(err);
  }
};

export const retrainMlModel = async (req, res, next) => {
  try {
    const sync = await syncAndRetrainPythonMl();
    await recordAudit({
      req,
      action: AUDIT.AI_ANALYZED,
      targetType: 'System',
      targetLabel: 'Python ML Retrain',
      metadata: { synced: sync.synced, feedbackSamples: sync.feedbackSamples }
    });
    if (!sync.synced) {
      return res.status(503).json({
        message: `Python AI service unavailable (${sync.reason || 'unreachable'}). Feedback samples are still safely stored in MongoDB (${sync.feedbackSamples}).`,
        ...sync
      });
    }
    return res.json(sync);
  } catch (err) {
    return next(err);
  }
};
