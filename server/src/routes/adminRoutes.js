import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import {
  createUserSchema,
  patchUserSchema,
  documentTypeSchema,
  listUsers,
  createUser,
  patchUser,
  getDeletionImpact,
  deleteUser,
  listDocumentTypes,
  createDocumentType,
  updateDocumentType,
  previewDocumentType,
  deleteDocumentType,
  getAuditLogs,
  getAnalytics
} from '../controllers/adminController.js';

const router = express.Router();
router.use(requireAuth, requireRole('ADMIN'));

router.get('/users', listUsers);
router.post('/users', validate(createUserSchema), createUser);
router.patch('/users/:id', validateObjectId('id'), validate(patchUserSchema), patchUser);
router.get('/users/:id/deletion-impact', validateObjectId('id'), getDeletionImpact);
router.delete('/users/:id', validateObjectId('id'), deleteUser);

router.get('/document-types', listDocumentTypes);
router.post('/document-types', validate(documentTypeSchema), createDocumentType);
router.patch('/document-types/:id', validateObjectId('id'), validate(documentTypeSchema.partial()), updateDocumentType);
router.post('/document-types/preview', validate(documentTypeSchema.partial()), previewDocumentType);
router.delete('/document-types/:id', validateObjectId('id'), deleteDocumentType);

router.get('/audit', getAuditLogs);
router.get('/analytics', getAnalytics);

export default router;
