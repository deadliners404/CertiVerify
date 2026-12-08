import IssuedDocument from '../models/IssuedDocument.js';
import { verifySignature, hashPayload, sha256 } from './crypto.js';

// One place that answers "is this document good?", used by the public page and
// by the plain-language explanation endpoint so the two can never disagree.
export const verifyByIdentifier = async (rawIdentifier) => {
  const raw = String(rawIdentifier || '').trim();
  if (!raw) {
    return { valid: false, status: 'NOT_FOUND', message: 'Provide a verification token or document number.' };
  }

  const doc = await IssuedDocument.findOne({
    $or: [{ verificationToken: raw }, { documentNumber: raw }, { documentNumber: raw.toUpperCase() }]
  }).lean();

  if (!doc) {
    return {
      valid: false,
      status: 'NOT_FOUND',
      message: 'No document matches this token. It may be forged, or the number was typed incorrectly.'
    };
  }

  const integrity = doc.snapshot && doc.documentHash ? hashPayload(doc.snapshot) === doc.documentHash : null;
  const signature = doc.digitalSignature && doc.documentHash
    ? verifySignature({ hash: doc.documentHash, signature: doc.digitalSignature })
    : null;

  // A record is only trustworthy if both its own chain digest and the link
  // to the entry before it match.
  let chainVerified = null;
  if (doc.chainIndex) {
    const expectedChainHash = sha256(
      Buffer.from(`${doc.previousChainHash}:${doc.documentHash}:${doc.pdfSha256 || 'no-pdf'}`, 'utf8')
    );
    const selfValid = doc.chainHash === expectedChainHash;
    if (doc.chainIndex === 1) {
      chainVerified = selfValid && doc.previousChainHash === 'GENESIS';
    } else {
      const previous = await IssuedDocument.findOne({ chainIndex: doc.chainIndex - 1 }).select('chainHash').lean();
      chainVerified = selfValid && Boolean(previous && previous.chainHash === doc.previousChainHash);
    }
  }

  const base = {
    documentNumber: doc.documentNumber,
    pdfSigned: doc.pdfSigned || false,
    pdfSha256: doc.pdfSha256 || null,
    chainIndex: doc.chainIndex || null,
    chainHash: doc.chainHash || null,
    chainVerified,
    documentTypeName: doc.documentTypeName,
    documentTypeCode: doc.documentTypeCode,
    issueDate: doc.issueDate,
    expiresAt: doc.expiresAt,
    integrityVerified: integrity,
    signatureVerified: signature,
    signatureAlgorithm: doc.signatureAlgorithm,
    signingKeyFingerprint: doc.signingKeyFingerprint,
    documentHash: doc.documentHash,
    student: doc.snapshot?.student || null,
    formData: doc.snapshot?.formData || {}
  };

  if (!doc.isValid) {
    return {
      ...base,
      valid: false,
      status: 'REVOKED',
      revokedAt: doc.revokedAt,
      revokedByName: doc.revokedByName,
      revocationReason: doc.revocationReason,
      message: 'This document was revoked by the issuing institution and is no longer valid.'
    };
  }

  if (doc.expiresAt && doc.expiresAt < new Date()) {
    return { ...base, valid: false, status: 'EXPIRED', message: 'This document has passed its validity date.' };
  }

  if (integrity === false) {
    return { ...base, valid: false, status: 'TAMPERED', message: 'The stored record does not match its integrity digest. Treat this document as altered.' };
  }

  if (signature === false) {
    return { ...base, valid: false, status: 'BAD_SIGNATURE', message: 'The digital signature on this record does not verify.' };
  }

  if (chainVerified === false) {
    return { ...base, valid: false, status: 'TAMPERED', message: 'The append-only chain is broken at this record, which means an earlier entry was altered or removed.' };
  }

  return { ...base, valid: true, status: 'VALID', message: 'This document is authentic and was issued by the institution.' };
};
