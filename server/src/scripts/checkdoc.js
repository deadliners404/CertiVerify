// Checks one document against every layer and prints the result of each.
// Usage (from the server folder):
//   npm run checkdoc -- BONA/2026/0001
//   npm run checkdoc -- <verification-token>
import crypto from 'node:crypto';
import { connectDB, stopDB } from '../config/db.js';
import { verifyByIdentifier } from '../services/verify.js';
import IssuedDocument from '../models/IssuedDocument.js';
import { verifySignature } from '../services/crypto.js';

const id = process.argv[2];

if (!id) {
  console.log('\n  Usage: npm run checkdoc -- <document number or verification token>\n');
  process.exit(1);
}

const line = (label, ok, detail = '') => {
  const mark = ok === true ? 'PASS' : ok === false ? 'FAIL' : 'N/A ';
  const colour = ok === true ? '\x1b[32m' : ok === false ? '\x1b[31m' : '\x1b[90m';
  console.log(`  ${colour}${mark}\x1b[0m  ${label.padEnd(34)} ${detail}`);
};

const run = async () => {
  await connectDB();
  console.log(`\n  Checking: ${id}\n`);

  const result = await verifyByIdentifier(id);
  const found = result.status !== 'NOT_FOUND';

  line('Record exists in the register', found, found ? result.documentNumber : 'no match');
  if (!found) {
    console.log('\n  Nothing else can be checked. The number is wrong, or the document was never issued here.\n');
    await stopDB();
    process.exit(1);
  }

  line('Not revoked', result.status !== 'REVOKED', result.revocationReason || '');
  line('Within validity period', result.status !== 'EXPIRED', result.expiresAt ? `expires ${new Date(result.expiresAt).toISOString().slice(0, 10)}` : 'no expiry');
  line('SHA-256 digest matches', result.integrityVerified, result.documentHash ? `${result.documentHash.slice(0, 16)}…` : '');
  line('RSA signature verifies', result.signatureVerified, result.signingKeyFingerprint ? `key ${result.signingKeyFingerprint.slice(0, 12)}…` : '');
  line('Append-only chain link', result.chainVerified, result.chainIndex ? `entry #${result.chainIndex}` : 'legacy record');
  line('PDF carries a signature', result.pdfSigned === true ? true : result.pdfSigned === false ? false : null, result.pdfSha256 ? `file ${result.pdfSha256.slice(0, 12)}…` : '');

  // Re-hash the stored file: catches a PDF swapped after issuance.
  const stored = await IssuedDocument.findOne({ documentNumber: result.documentNumber }).select('+pdfBytes');
  if (stored?.pdfBytes) {
    const hash = crypto.createHash('sha256').update(stored.pdfBytes).digest('hex');
    line('Stored PDF bytes unchanged', stored.pdfSha256 ? hash === stored.pdfSha256 : null, `${stored.pdfBytes.length} bytes`);
  } else {
    line('Stored PDF bytes unchanged', null, 'no file stored (legacy)');
  }

  console.log('');
  if (result.valid) {
    console.log(`  \x1b[32mRESULT: authentic\x1b[0m — ${result.documentTypeName} ${result.documentNumber} for ${result.student?.fullName || 'unknown student'}\n`);
  } else {
    console.log(`  \x1b[31mRESULT: ${result.status}\x1b[0m — ${result.message}\n`);
  }

  await stopDB();
  process.exit(result.valid ? 0 : 1);
};

run().catch(async (err) => {
  console.error('\n  Check failed:', err.message, '\n');
  await stopDB().catch(() => {});
  process.exit(1);
});
