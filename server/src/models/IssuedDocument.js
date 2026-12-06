import mongoose from 'mongoose';

const issuedDocumentSchema = new mongoose.Schema({
  application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true, unique: true },
  documentNumber: { type: String, required: true, unique: true, index: true },
  verificationToken: { type: String, required: true, unique: true, index: true },
  documentTypeCode: { type: String, required: true, index: true },
  documentTypeName: { type: String, required: true },
  issueDate: { type: Date, default: Date.now },
  expiresAt: { type: Date, default: null },
  isValid: { type: Boolean, default: true, index: true },
  snapshot: { type: mongoose.Schema.Types.Mixed, default: null },
  documentHash: { type: String, default: null, match: /^[a-f0-9]{64}$/i },
  digitalSignature: { type: String, default: null },
  signatureAlgorithm: { type: String, default: null },
  signingKeyFingerprint: { type: String, default: null },
  // Append-only chain: every issued document links to the one before it, so
  // deleting or silently rewriting a record breaks the chain for everything
  // that came after it.
  // The exact signed file that was handed out, so every download is byte-identical.
  pdfBytes: { type: Buffer, default: null, select: false },
  pdfSha256: { type: String, default: null },
  pdfSigned: { type: Boolean, default: false },
  pdfSignedAt: { type: Date, default: null },
  pdfSignError: { type: String, default: null },
  chainIndex: { type: Number, default: null, unique: true, sparse: true },
  chainHash: { type: String, default: null, index: true },
  previousChainHash: { type: String, default: null },
  revokedAt: { type: Date, default: null },
  revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  revokedByName: { type: String, default: null },
  revocationReason: { type: String, default: null, maxlength: 500 }
}, { timestamps: true });

export default mongoose.model('IssuedDocument', issuedDocumentSchema);
