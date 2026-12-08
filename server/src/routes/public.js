import express from 'express';
import DocumentType from '../models/DocumentType.js';
import IssuedDocument from '../models/IssuedDocument.js';
import Application from '../models/Application.js';
import crypto from 'node:crypto';
import multer from 'multer';
import { verifyByIdentifier } from '../services/verify.js';
import { getSigningKeys, keyFingerprint } from '../services/crypto.js';
import { withUpload } from '../middleware/upload.js';

// Checking the file a person is holding: hash it and compare with the digest
// stored when it was issued. This is the only way to catch an edit made after
// download, because the QR/token only proves what the register says.
const MAX_VERIFY_MB = process.env.VERCEL ? 4 : 10;

const uploadFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VERIFY_MB * 1024 * 1024, files: 1 }
}).single('file');

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const router = express.Router();

router.get('/document-types', async (req, res, next) => {
  try {
    const types = await DocumentType.find({ isActive: true }).sort({ order: 1, name: 1 }).lean();
    res.setHeader('Cache-Control', 'public, max-age=10, s-maxage=30, stale-while-revalidate=60');
    res.json(types);
  } catch (err) {
    next(err);
  }
});

router.get('/stats', async (req, res, next) => {
  try {
    const [issued, pending, types] = await Promise.all([
      IssuedDocument.countDocuments({ isValid: true }),
      Application.countDocuments({ status: 'PENDING' }),
      DocumentType.countDocuments({ isActive: true })
    ]);
    res.setHeader('Cache-Control', 'public, max-age=10, s-maxage=20, stale-while-revalidate=60');
    res.json({ issued, pending, types });
  } catch (err) {
    next(err);
  }
});

// Public verification. Accepts either the verification token or the printed
// document number (including slashes like CHAR/2026/0001), so an employer can
// type what is on the paper.
router.get(['/verify/:identifier', '/verify/*'], async (req, res, next) => {
  try {
    const raw = req.params.identifier ?? req.params[0] ?? '';
    res.json(await verifyByIdentifier(safeDecode(raw)));
  } catch (err) {
    next(err);
  }
});

// Upload a PDF and find out whether it is the exact file the institute issued.
router.post('/verify-file', withUpload(uploadFile, MAX_VERIFY_MB), async (req, res, next) => {
  if (!req.file) return res.status(400).json({ message: 'No file received.' });

  try {
    const isPdf = req.file.buffer.subarray(0, 4).toString() === '%PDF';
    if (!isPdf) return res.status(400).json({ message: 'That is not a PDF file.' });

    const hash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
    const doc = await IssuedDocument.findOne({ pdfSha256: hash });

    if (!doc) {
      // A file can also be a valid PDF we simply never issued (a re-render).
      return res.json({
        matched: false,
        fileSha256: hash,
        message:
          'This exact file is not in the register. It was either edited after download, or it is a different PDF that was never issued here.',
        hint: 'Open the document in Adobe Reader and check the signature panel, or verify by document number instead.'
      });
    }

    const record = await verifyByIdentifier(doc.documentNumber);
    return res.json({
      matched: true,
      fileSha256: hash,
      signatureIntact: doc.pdfSigned === true,
      document: record
    });
  } catch (err) {
    return next(err);
  }
});

// Anyone can fetch the public key and check a signature without this server.
router.get('/public-key', (req, res) => {
  const { publicKey } = getSigningKeys();
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
  res.json({
    algorithm: 'RSA-SHA256',
    fingerprint: keyFingerprint(),
    publicKeyPem: publicKey,
    usage: 'Verify the signature over the SHA-256 digest of the issuance snapshot.'
  });
});

// Recent chain entries, with no personal data: enough to prove the register has
// not been rewritten behind everyone's back.
router.get('/transparency', async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const [entries, total] = await Promise.all([
      IssuedDocument.find({ chainIndex: { $ne: null } })
        .sort({ chainIndex: -1 })
        .limit(limit)
        .select('chainIndex chainHash previousChainHash documentHash pdfSha256 documentNumber issueDate'),
      IssuedDocument.countDocuments({ chainIndex: { $ne: null } })
    ]);

    res.json({
      total,
      entries: entries.map((entry) => ({
        index: entry.chainIndex,
        chainHash: entry.chainHash,
        previousChainHash: entry.previousChainHash,
        documentHash: entry.documentHash,
        pdfSha256: entry.pdfSha256 || 'no-pdf',
        // The document number is not personal data, but truncate anyway.
        reference: `${String(entry.documentNumber).slice(0, 4)}…`,
        issuedAt: entry.issueDate
      }))
    });
  } catch (err) {
    next(err);
  }
});

export default router;
