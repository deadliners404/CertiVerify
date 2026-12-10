import express from 'express';
import multer from 'multer';
import { withUpload } from '../middleware/upload.js';
import {
  listDocumentTypes,
  getPublicStats,
  verifyCertificateByIdentifier,
  verifyCertificateFile,
  getPublicKey,
  getTransparencyEntries
} from '../controllers/publicController.js';

const MAX_VERIFY_MB = process.env.VERCEL ? 4 : 10;

const uploadFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VERIFY_MB * 1024 * 1024, files: 1 }
}).single('file');

const router = express.Router();

router.get('/document-types', listDocumentTypes);
router.get('/stats', getPublicStats);
router.get(['/verify/:identifier', '/verify/*'], verifyCertificateByIdentifier);
router.post('/verify-file', withUpload(uploadFile, MAX_VERIFY_MB), verifyCertificateFile);
router.get('/public-key', getPublicKey);
router.get('/transparency', getTransparencyEntries);

export default router;
