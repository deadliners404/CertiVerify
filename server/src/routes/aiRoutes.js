import express from 'express';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import { uploadSingle, withUpload } from '../middleware/upload.js';
import {
  assistantSchema,
  mlFeedbackSchema,
  getStatus,
  postAssistant,
  getApplicationSummary,
  explainVerificationResult,
  previewFileAnalysis,
  reanalyzeApplication,
  getMlModelStatus,
  submitMlFeedback,
  retrainMlModel
} from '../controllers/aiController.js';

const router = express.Router();

router.get('/status', optionalAuth, getStatus);
router.post('/assistant', optionalAuth, validate(assistantSchema), postAssistant);
router.get('/summary/:applicationId', requireAuth, requireRole('HOD', 'ADMIN'), validateObjectId('applicationId'), getApplicationSummary);
router.get(['/explain/:identifier', '/explain/*'], explainVerificationResult);
router.post('/preview', requireAuth, requireRole('STUDENT'), withUpload(uploadSingle, 4), previewFileAnalysis);
router.post('/applications/:id/analyze', requireAuth, requireRole('HOD', 'ADMIN'), validateObjectId('id'), reanalyzeApplication);

router.get('/ml/status', requireAuth, requireRole('HOD', 'ADMIN'), getMlModelStatus);
router.post('/ml/feedback', requireAuth, requireRole('HOD', 'ADMIN'), validate(mlFeedbackSchema), submitMlFeedback);
router.post('/ml/retrain', requireAuth, requireRole('ADMIN'), retrainMlModel);

export default router;
