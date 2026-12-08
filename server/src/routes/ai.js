import express from 'express';
import { z } from 'zod';
import Application from '../models/Application.js';
import Attachment from '../models/Attachment.js';
import DocumentType from '../models/DocumentType.js';
import { requireAuth, requireRole, optionalAuth, canAccessDepartment } from '../middleware/auth.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import { uploadSingle, sniffFileType, withUpload } from '../middleware/upload.js';
import { analyzeApplication } from '../services/ai/risk.js';
import { runOcr, extractAndMatch } from '../services/ai/ocr.js';
import { analyzeTamper } from '../services/ai/tamper.js';
import { computePhash } from '../services/ai/phash.js';
import { cloudAvailable, cloudDiagnostics } from '../services/ai/cloud.js';
import { askAssistant } from '../services/ai/assistant.js';
import { summarizeApplication } from '../services/ai/summary.js';
import { explainVerification } from '../services/ai/explain.js';
import { verifyByIdentifier } from '../services/verify.js';
import { recordAudit, AUDIT } from '../services/audit.js';
import env, { envFile, envFileExists, envFileCandidates } from '../config/env.js';

const router = express.Router();

router.get('/status', (req, res) => {
  const diagnostics = cloudDiagnostics();
  res.json({
    local: { ocr: env.ai.ocrEnabled, duplicateDetection: true, imageForensics: true, riskScoring: true, assistant: true, summary: true },
    cloud: {
      enabled: env.ai.cloudEnabled,
      configured: cloudAvailable(),
      provider: env.ai.cloudProvider,
      model: diagnostics.resolvedModel || env.ai.cloudModel || (env.ai.cloudProvider === 'openai' ? 'gpt-4o-mini' : '(auto-detect on first call)'),
      modelSource: diagnostics.modelSource,
      keyLooksValid: Boolean(env.ai.cloudKey && env.ai.cloudKey.length >= 20),
      lastError: diagnostics.lastError,
      lastSuccessAt: diagnostics.lastSuccessAt,
      calls: diagnostics.calls,
      keyLength: env.ai.cloudKey ? env.ai.cloudKey.length : 0,
      envFile,
      envFileExists,
      envFileCandidates
    }
  });
});

// ---- assistant chat -------------------------------------------------------
router.post(
  '/assistant',
  optionalAuth,
  validate(z.object({ question: z.string().min(2).max(500) })),
  async (req, res, next) => {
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
      const diagnostics = cloudDiagnostics();
      res.json({
        ...result,
        cloudNote: env.ai.cloudEnabled && result.source !== 'cloud' ? diagnostics.lastError || 'Cloud call did not return an answer.' : null
      });
    } catch (err) {
      next(err);
    }
  }
);

// ---- staff summary + suggested remarks ------------------------------------
router.get('/summary/:applicationId', requireAuth, requireRole('HOD', 'ADMIN'), validateObjectId('applicationId'), async (req, res, next) => {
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
});

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

// ---- public explanation of a verification result --------------------------
router.get(['/explain/:identifier', '/explain/*'], async (req, res, next) => {
  try {
    const raw = req.params.identifier ?? req.params[0] ?? '';
    const result = await verifyByIdentifier(safeDecode(raw));
    const explanation = await explainVerification(result);
    res.json(explanation);
  } catch (err) {
    next(err);
  }
});

// ---- student preview of a single file -------------------------------------
router.post('/preview', requireAuth, requireRole('STUDENT'), withUpload(uploadSingle, 4), async (req, res, next) => {
  if (!req.file) return res.status(400).json({ message: 'No file received.' });

  try {
    const sniffed = sniffFileType(req.file.buffer);
    if (!sniffed) return res.status(400).json({ message: 'Only PDF, JPG or PNG files are accepted.' });

    const phash = sniffed.contentType.startsWith('image/') ? await computePhash(req.file.buffer) : null;
    const tamper = await analyzeTamper(req.file.buffer, sniffed.contentType);
    const ocr = await runOcr(req.file.buffer, sniffed.contentType);

    const match = ocr.available
      ? extractAndMatch(ocr.text, { fullName: req.body.fullName || '', enrollmentNo: req.body.enrollmentNo || '' })
      : null;

    return res.json({
      file: { name: req.file.originalname, type: sniffed.contentType, size: req.file.size },
      phash,
      tamper,
      ocr: ocr.available
        ? { available: true, confidence: ocr.confidence, text: ocr.text.slice(0, 1200), match }
        : ocr
    });
  } catch (error) {
    return next(error);
  }
});

// ---- staff re-run of the full analysis ------------------------------------
router.post('/applications/:id/analyze', requireAuth, requireRole('HOD', 'ADMIN'), validateObjectId('id'), async (req, res, next) => {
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
      metadata: { score: application.ai.score, level: application.ai.level }
    });

    return res.json({ ai: application.ai });
  } catch (err) {
    return next(err);
  }
});

export default router;
