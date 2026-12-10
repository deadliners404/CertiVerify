import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import {
  approveRemarksSchema,
  rejectRemarksSchema,
  revokeSchema,
  registrationRejectSchema,
  listQueue,
  getApplicationDetail,
  downloadAttachment,
  approveApplication,
  rejectApplication,
  listIssuedDocuments,
  downloadIssuedDocument,
  revokeIssuedDocument,
  listStudents,
  getKeyInfo,
  listRegistrations,
  getRegistrationPhoto,
  approveRegistration,
  rejectRegistration
} from '../controllers/staffController.js';

const router = express.Router();
router.use(requireAuth, requireRole('HOD', 'ADMIN'));

router.get('/queue', listQueue);
router.get('/applications/:id', getApplicationDetail);
router.get('/applications/:id/attachments/:attachmentId', validateObjectId('id', 'attachmentId'), downloadAttachment);
router.post('/applications/:id/approve', validateObjectId('id'), validate(approveRemarksSchema), approveApplication);
router.post('/applications/:id/reject', validateObjectId('id'), validate(rejectRemarksSchema), rejectApplication);

router.get('/documents', listIssuedDocuments);
router.get('/documents/:id/download', validateObjectId('id'), downloadIssuedDocument);
router.post('/documents/:id/revoke', validateObjectId('id'), validate(revokeSchema), revokeIssuedDocument);

router.get('/students', listStudents);
router.get('/key-info', getKeyInfo);

router.get('/registrations', listRegistrations);
router.get('/registrations/:id/photo', validateObjectId('id'), getRegistrationPhoto);
router.post('/registrations/:id/approve', validateObjectId('id'), validate(approveRemarksSchema), approveRegistration);
router.post('/registrations/:id/reject', validateObjectId('id'), validate(registrationRejectSchema), rejectRegistration);

export default router;
