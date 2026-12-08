// Offline self-test: exercises the parts that do not need a database —
// signing, hashing, PDF rendering, image hashing and forensic heuristics.
// Run: node src/scripts/selftest.js
import sharp from 'sharp';
import { getSigningKeys, keyFingerprint, buildSnapshot, hashPayload, signHash, verifySignature, randomToken } from '../services/crypto.js';
import { computePhash, hammingDistance, classifyMatch } from '../services/ai/phash.js';
import { analyzeTamper } from '../services/ai/tamper.js';
import { similarity, extractAndMatch } from '../services/ai/ocr.js';
import { pickModel } from '../services/ai/cloud.js';
import { generateDocumentPdf } from '../services/pdf.js';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

// A rough stand-in for a scanned student ID: photo block, name, enrollment.
const makeImage = async (label, enrollment, photoShade) => {
  const svg = `<svg width="600" height="300" xmlns="http://www.w3.org/2000/svg">
    <rect width="600" height="300" fill="#ffffff"/>
    <rect x="420" y="60" width="120" height="140" fill="${photoShade}"/>
    <text x="30" y="80" font-family="Helvetica" font-size="26" fill="#111">GOVERNMENT POLYTECHNIC, MIRAJ</text>
    <text x="30" y="130" font-family="Helvetica" font-size="20" fill="#333">Name: ${label}</text>
    <text x="30" y="170" font-family="Helvetica" font-size="20" fill="#333">Enrollment: ${enrollment}</text>
    <text x="30" y="210" font-family="Helvetica" font-size="18" fill="#555">Department: Computer Engineering</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer();
};

const makeMarksheet = async (label, enrollment) => {
  const svg = `<svg width="600" height="400" xmlns="http://www.w3.org/2000/svg">
    <rect width="600" height="400" fill="#f8fafc"/>
    <rect x="20" y="20" width="560" height="360" fill="none" stroke="#1e293b" stroke-width="4"/>
    <rect x="30" y="30" width="540" height="55" fill="#0f172a"/>
    <text x="50" y="65" font-family="Helvetica" font-size="22" fill="#fff">STATEMENT OF MARKS — ${enrollment}</text>
    <text x="40" y="130" font-family="Helvetica" font-size="18" fill="#111">Candidate: ${label}</text>
    <rect x="40" y="160" width="520" height="170" fill="#e2e8f0"/>
    <line x1="40" y1="215" x2="560" y2="215" stroke="#475569" stroke-width="2"/>
    <line x1="40" y1="270" x2="560" y2="270" stroke="#475569" stroke-width="2"/>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer();
};

const run = async () => {
  getSigningKeys();
  check('RSA key pair available', keyFingerprint().length === 32, `fingerprint ${keyFingerprint().slice(0, 12)}…`);

  const issued = { documentNumber: 'CHAR/2026/0001', verificationToken: randomToken(), issueDate: new Date() };
  const application = {
    profileSnapshot: { fullName: 'Sairaj Ghadage', enrollmentNo: '2103040', department: 'Computer Engineering', yearOfStudy: 'Third Year', academicYear: '2026-2027' },
    formData: { periodFrom: '2024-07-01', conduct: 'Good' }
  };
  const documentType = {
    code: 'character',
    name: 'Character Certificate',
    template: {
      title: 'Character Certificate',
      subtitle: 'To whomsoever it may concern',
      bodyParagraphs: ['This is to certify that {{fullName}} ({{enrollmentNo}}) of {{department}} has been a student from {{field:periodFrom}}.', 'Conduct recorded as {{field:conduct}}.'],
      footerNote: 'Verify at the portal.',
      signatoryRole: 'Principal'
    },
    formFields: [
      { key: 'periodFrom', label: 'Studying since' },
      { key: 'conduct', label: 'Overall conduct' }
    ]
  };

  const snapshot = buildSnapshot({ application, issued, documentType, approver: { username: 'hod.cse', role: 'HOD' } });
  const hash = hashPayload(snapshot);
  check('snapshot hashes to 64 hex chars', /^[a-f0-9]{64}$/.test(hash), hash.slice(0, 16) + '…');

  const hashAgain = hashPayload(JSON.parse(JSON.stringify(snapshot)));
  check('hash is deterministic across serialisation', hash === hashAgain);

  const signed = signHash(hash);
  check('signature produced', signed.signature.length > 100 && signed.algorithm === 'RSA-SHA256');
  check('signature verifies', verifySignature({ hash, signature: signed.signature }) === true);
  check('signature fails on altered hash', verifySignature({ hash: hashPayload({ ...snapshot, documentNumber: 'X' }), signature: signed.signature }) === false);

  const imgA = await makeImage('Sairaj Ghadage', '2103040', '#9aa7b8');
  const imgB = await makeImage('Sairaj Ghadage', '2103040', '#9aa7b8');
  const imgC = await makeMarksheet('Rohit Jadhav', '2205012');
  const imgRecompressed = await sharp(imgA).jpeg({ quality: 92 }).toBuffer();

  const hashA = await computePhash(imgA);
  const hashB = await computePhash(imgB);
  const hashC = await computePhash(imgC);
  const hashR = await computePhash(imgRecompressed);

  check('perceptual hash computed (256 bits)', hashA?.length === 64, `${hashA?.length} hex chars`);
  check('same document hashes identically', hammingDistance(hashA, hashB) === 0, `distance ${hammingDistance(hashA, hashB)}`);
  check('re-saved copy is still recognised', classifyMatch(hammingDistance(hashA, hashR)) === 'STRONG', `distance ${hammingDistance(hashA, hashR)} (${classifyMatch(hammingDistance(hashA, hashR))})`);
  check('a different student document is not flagged', classifyMatch(hammingDistance(hashA, hashC)) === 'DIFFERENT', `distance ${hammingDistance(hashA, hashC)} (${classifyMatch(hammingDistance(hashA, hashC))})`);

  const tamper = await analyzeTamper(imgA, 'image/jpeg');
  check('image forensics returns a score', tamper.available === true && typeof tamper.score === 'number', `score ${tamper.score}`);

  check('fuzzy name match tolerates OCR noise', similarity('Sairaj Ghadage', 'Sairaj Ghadagc') > 0.85);
  const match = extractAndMatch('Name: Sairaj Ghadage\nEnrollment No: 2103040', application.profileSnapshot);
  check('OCR field extraction matches the profile', match.mismatches === 0 && match.matches.enrollmentNo === true, JSON.stringify(match.extracted));

  const pdf = await generateDocumentPdf({ application, issued: { ...issued, documentHash: hash, signatureAlgorithm: 'RSA-SHA256', signingKeyFingerprint: keyFingerprint() }, documentType, qrPayload: 'http://localhost:5173/verify/test' });
  check('PDF generated with QR', pdf.subarray(0, 4).toString() === '%PDF' && pdf.length > 4000, `${pdf.length} bytes`);

  const picked = pickModel([
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.1-flash-lite-preview',
    'gemini-flash-lite-latest',
    'gemini-3-flash-preview',
    'gemini-2.5-flash-preview-tts'
  ]);
  check('Gemini model picker prefers current flash-lite preview over retired/non-preview aliases', picked === 'gemini-3.1-flash-lite-preview', picked || 'none');

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
};

run().catch((err) => {
  console.error('SELFTEST FAILED', err);
  process.exit(1);
});
