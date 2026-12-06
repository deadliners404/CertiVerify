import { complete, cloudAvailable } from './cloud.js';
import { cacheGet, cacheSet } from './cache.js';

// Plain-language explanation of a verification result, for the person holding
// the paper: what was checked, what it means, and what to do next.
const TEMPLATES = {
  VALID: {
    headline: 'This document is genuine',
    paragraphs: [
      'The record behind this document is intact and the digital signature matches the key held by the issuing institute. Nothing has been changed since it was issued.',
      'The details shown above are exactly what was recorded on the day the document was approved.'
    ],
    advice: 'You can accept this document. Save the document number if you need to check it again later.'
  },
  REVOKED: {
    headline: 'This document was revoked',
    paragraphs: [
      'The document was genuinely issued by this institute, but it has since been withdrawn. A revoked document is no longer valid, even though the paper itself may look correct.',
      'The reason and the date of revocation are recorded on this page. The student should apply for a fresh document.'
    ],
    advice: 'Do not accept this document. Ask the student for a re-issued copy.'
  },
  TAMPERED: {
    headline: 'The stored record no longer matches',
    paragraphs: [
      'The details saved for this document do not match the digest that was calculated when it was issued. That can only happen if the record was altered afterwards.',
      'Treat the document in front of you as altered, regardless of how it looks.'
    ],
    advice: 'Do not accept this document. Report the document number to the office.'
  },
  BAD_SIGNATURE: {
    headline: 'The digital signature does not verify',
    paragraphs: [
      'The signature on this record was not produced by the institute current signing key. Either the record was changed, or the document came from a different installation.',
      'This is a stronger warning than a simple mismatch.'
    ],
    advice: 'Do not accept this document. Report it to the office with the document number.'
  },
  EXPIRED: {
    headline: 'This document has passed its validity date',
    paragraphs: [
      'The document is authentic and unaltered, but its validity period has ended. Some documents, such as a bonafide certificate, are only valid for a fixed period.'
    ],
    advice: 'Ask for a current document if the purpose requires one.'
  },
  NOT_FOUND: {
    headline: 'No document matches this number',
    paragraphs: [
      'Nothing in the institute register matches the number you entered. This usually means a typing error, but it can also mean the document was never issued here.',
      'Check the number character by character, including slashes, before drawing a conclusion.'
    ],
    advice: 'Re-check the number. If it still does not match, contact the issuing office.'
  }
};

export const explainVerification = async (result) => {
  const cacheKey = `explain:${result.documentNumber || 'none'}:${result.status}:${result.revokedAt || ''}`;
  const cached = cacheGet(cacheKey);
  if (cached) return { ...cached, cached: true };

  const template = TEMPLATES[result.status] || TEMPLATES.NOT_FOUND;

  const checks = [
    { label: 'Record found in the register', ok: result.status !== 'NOT_FOUND', detail: result.documentNumber || null },
    { label: 'Integrity digest (SHA-256)', ok: result.integrityVerified, detail: result.documentHash ? `${result.documentHash.slice(0, 16)}…` : null },
    { label: 'Digital signature (RSA-SHA256)', ok: result.signatureVerified, detail: result.signingKeyFingerprint ? `key ${result.signingKeyFingerprint.slice(0, 12)}…` : null },
    { label: 'Within validity period', ok: result.status === 'EXPIRED' ? false : result.status !== 'NOT_FOUND', detail: result.expiresAt || 'no expiry' },
    { label: 'Not revoked', ok: result.status === 'REVOKED' ? false : result.status !== 'NOT_FOUND', detail: result.revocationReason || null },
    { label: 'PDF file signature (PAdES)', ok: result.pdfSigned === true ? true : null, detail: result.pdfSha256 ? `file ${result.pdfSha256.slice(0, 12)}…` : null },
    { label: 'Append-only chain intact', ok: result.chainVerified, detail: result.chainIndex ? `entry #${result.chainIndex}` : null }
  ];

  let paragraphs = template.paragraphs;
  let source = 'local';

  if (cloudAvailable() && result.documentNumber) {
    const cloudText = await complete({
      system:
        'You explain a document verification result to an employer in plain English. Two short sentences maximum, no markdown, no greetings. Be factual and never claim more certainty than the data supports.',
      prompt: `Status: ${result.status}. Document: ${result.documentTypeName} ${result.documentNumber}. Integrity verified: ${result.integrityVerified}. Signature verified: ${result.signatureVerified}. Reason: ${result.revocationReason || 'n/a'}.`,
      maxTokens: 140
    });
    if (cloudText) {
      paragraphs = [cloudText, ...template.paragraphs.slice(0, 1)];
      source = 'cloud';
    }
  }

  return cacheSet(cacheKey, { ...template, paragraphs, checks, source }, 10 * 60 * 1000);
};
