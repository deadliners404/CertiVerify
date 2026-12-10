import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import { uploadSingle, withUpload } from '../middleware/upload.js';
import {
  profileSchema,
  getProfile,
  updateProfile,
  listApplications,
  createApplicationSchema,
  createApplication,
  getApplication,
  updateApplicationSchema,
  updateApplication,
  uploadAttachment,
  deleteAttachment,
  downloadAttachment,
  submitApplication,
  cancelApplication,
  downloadIssuedDocument
} from '../controllers/studentController.js';

const router = express.Router();
router.use(requireAuth, requireRole('STUDENT'));

router.get('/profile', getProfile);
router.put('/profile', validate(profileSchema), updateProfile);

router.get('/applications', listApplications);
router.post('/applications', validate(createApplicationSchema), createApplication);
router.get('/applications/:id', getApplication);
router.patch('/applications/:id', validate(updateApplicationSchema), updateApplication);
router.post('/applications/:id/attachments', withUpload(uploadSingle, 4), uploadAttachment);
router.delete('/applications/:id/attachments/:attachmentId', validateObjectId('id', 'attachmentId'), deleteAttachment);
router.get('/applications/:id/attachments/:attachmentId', validateObjectId('id', 'attachmentId'), downloadAttachment);
router.post('/applications/:id/submit', submitApplication);
router.post('/applications/:id/cancel', cancelApplication);

router.get('/documents/:id/download', validateObjectId('id'), downloadIssuedDocument);

export default router;
