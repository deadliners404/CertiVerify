import mongoose from 'mongoose';
import User from './models/User.js';
import DocumentType from './models/DocumentType.js';
import Application from './models/Application.js';
import IssuedDocument from './models/IssuedDocument.js';
import Counter, { nextSequence } from './models/Counter.js';
import { DEMO_CSV_STUDENTS } from './data/demoStudents.js';
import { purgeOldStudentData, seedApprovedStudentsFromRows } from './services/seedRegistrations.js';
import { buildSnapshot, hashPayload, signHash, randomToken, sha256 } from './services/crypto.js';
import { generateDocumentPdf } from './services/pdf.js';
import { signPdf } from './services/pdfSignature.js';
import env from './config/env.js';
import { connectDB } from './config/db.js';

const DOCUMENT_TYPES = [
  {
    code: 'bonafide',
    name: 'Bonafide Certificate',
    shortName: 'Bonafide',
    category: 'ACADEMIC',
    description: 'Proof that the student is currently enrolled and studying in the institute. Commonly used for scholarships, bus passes and bank accounts.',
    icon: 'FileBadge',
    accent: 'blue',
    order: 1,
    processingDays: 2,
    validityDays: 180,
    includePhoto: true,
    formFields: [
      { key: 'purpose', label: 'Purpose of the certificate', type: 'select', required: true, options: ['MahaDBT Scholarship', 'Bus / Railway concession', 'Passport application', 'Bank account', 'Other'] },
      { key: 'purposeDetail', label: 'If other, please specify', type: 'textarea', required: false, placeholder: 'Explain in one line' }
    ],
    requirements: [
      { key: 'id-proof', label: 'Student ID card or Aadhaar copy', required: true, accept: ['pdf', 'jpg', 'png'] },
      { key: 'marksheet', label: 'Latest marksheet', required: false, accept: ['pdf', 'jpg', 'png'] }
    ],
    template: {
      title: 'Bonafide Certificate',
      subtitle: 'Issued under the authority of the Principal',
      bodyParagraphs: [
        'This is to certify that {{fullName}}, bearing enrollment number {{enrollmentNo}}, is a bona fide student of this institute studying in {{yearOfStudy}} of the {{department}} department during the academic year {{academicYear}}.',
        'This certificate is issued on the request of the student for the purpose of {{field:purpose}} and is valid for one hundred and eighty days from the date of issue.'
      ],
      footerNote: 'This certificate is digitally signed. Verify authenticity using the QR code or document number at the institution portal.',
      signatoryRole: 'Principal',
      sealText: 'OFFICE OF THE PRINCIPAL'
    }
  },
  {
    code: 'character',
    name: 'Character Certificate',
    shortName: 'Character',
    category: 'ACADEMIC',
    description: 'Confirms the conduct and character of a student during their period of study. Required for higher education and some government applications.',
    icon: 'ShieldCheck',
    accent: 'emerald',
    order: 2,
    processingDays: 3,
    validityDays: 365,
    formFields: [
      { key: 'periodFrom', label: 'Studying since', type: 'date', required: true },
      { key: 'conduct', label: 'Overall conduct', type: 'select', required: true, options: ['Excellent', 'Good', 'Satisfactory'] }
    ],
    requirements: [
      { key: 'id-proof', label: 'Student ID card copy', required: true, accept: ['pdf', 'jpg', 'png'] }
    ],
    template: {
      title: 'Character Certificate',
      subtitle: 'To whomsoever it may concern',
      bodyParagraphs: [
        'This is to certify that {{fullName}}, enrollment number {{enrollmentNo}}, a student of {{department}} in {{yearOfStudy}}, has been studying in this institute from {{field:periodFrom}} to the present date.',
        'During this period, the conduct and character of the student were found to be {{field:conduct}}. No disciplinary action is pending against the student as on {{issueDate}}.'
      ],
      footerNote: 'Digitally signed and verifiable at the institution portal.',
      signatoryRole: 'Principal',
      sealText: 'OFFICE OF THE PRINCIPAL'
    }
  },
  {
    code: 'leaving',
    name: 'Leaving Certificate (TC)',
    shortName: 'Leaving',
    category: 'TRANSFER',
    description: 'Transfer certificate issued when a student leaves the institute, required for admission elsewhere.',
    icon: 'LogOut',
    accent: 'amber',
    order: 3,
    processingDays: 5,
    validityDays: 0,
    formFields: [
      { key: 'lastAttendedDate', label: 'Last date of attendance', type: 'date', required: true },
      { key: 'reason', label: 'Reason for leaving', type: 'select', required: true, options: ['Completed diploma', 'Transfer to another institute', 'Higher education', 'Personal reasons'] },
      { key: 'duesCleared', label: 'All dues cleared', type: 'select', required: true, options: ['Yes', 'No'] }
    ],
    requirements: [
      { key: 'dues-receipt', label: 'Fee clearance / no-dues receipt', required: true, accept: ['pdf', 'jpg', 'png'] },
      { key: 'id-proof', label: 'Student ID card copy', required: true, accept: ['pdf', 'jpg', 'png'] }
    ],
    template: {
      title: 'Leaving Certificate',
      subtitle: 'Transfer Certificate',
      bodyParagraphs: [
        'This is to certify that {{fullName}}, enrollment number {{enrollmentNo}}, was a student of {{yearOfStudy}} in the {{department}} department of this institute and last attended on {{field:lastAttendedDate}}.',
        'The reason recorded for leaving is {{field:reason}}. All institute dues have been recorded as cleared: {{field:duesCleared}}.',
        'This certificate is issued on {{issueDate}} and carries no validity period.'
      ],
      footerNote: 'Digitally signed. Verify at the institution portal before accepting this document.',
      signatoryRole: 'Registrar',
      sealText: 'OFFICE OF THE REGISTRAR'
    }
  },
  {
    code: 'migration',
    name: 'Migration Certificate',
    shortName: 'Migration',
    category: 'TRANSFER',
    description: 'Required when moving to a university or board other than the one the institute is affiliated to.',
    icon: 'ArrowRightLeft',
    accent: 'violet',
    order: 4,
    processingDays: 7,
    validityDays: 0,
    formFields: [
      { key: 'destinationBoard', label: 'Destination university / board', type: 'text', required: true, placeholder: 'e.g. Savitribai Phule Pune University' },
      { key: 'passingYear', label: 'Year of passing', type: 'number', required: true }
    ],
    requirements: [
      { key: 'final-marksheet', label: 'Final year marksheet', required: true, accept: ['pdf', 'jpg', 'png'] },
      { key: 'leaving-certificate', label: 'Leaving certificate copy', required: true, accept: ['pdf', 'jpg', 'png'] }
    ],
    template: {
      title: 'Migration Certificate',
      subtitle: 'Issued for admission to another university or board',
      bodyParagraphs: [
        'This is to certify that {{fullName}}, enrollment number {{enrollmentNo}}, has completed the requirements of the {{department}} programme in the year {{field:passingYear}} at this institute, which is {{institutionName}}.',
        'This student is migrating to {{field:destinationBoard}}. This institute has no objection to the student seeking admission there, and the student has no pending dues with this institute.',
        'Issued on {{issueDate}} under document number {{documentNumber}}.'
      ],
      footerNote: 'Digitally signed and recorded in the institution register.',
      signatoryRole: 'Principal',
      sealText: 'OFFICE OF THE PRINCIPAL'
    }
  }
];

const getDemoUsers = () => {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
  const hodPassword = process.env.SEED_HOD_PASSWORD || 'Hod@12345';
  return [
    { username: 'admin', email: 'admin@gpmiraj.ac.in', password: adminPassword, role: 'ADMIN', department: 'Administration', fullName: 'Institute Administrator' },
    { username: 'hod_civil', email: 'hod_civil@gpmiraj.ac.in', password: hodPassword, role: 'HOD', department: 'Civil Engineering', fullName: 'HOD Civil Engineering' },
    { username: 'hod_mech', email: 'hod_mech@gpmiraj.ac.in', password: hodPassword, role: 'HOD', department: 'Mechanical Engineering', fullName: 'HOD Mechanical Engineering' },
    { username: 'hod_comp', email: 'hod_comp@gpmiraj.ac.in', password: hodPassword, role: 'HOD', department: 'Computer Engineering', fullName: 'HOD Computer Engineering' },
    { username: 'hod_med', email: 'hod_med@gpmiraj.ac.in', password: hodPassword, role: 'HOD', department: 'Medical Electronics', fullName: 'HOD Medical Electronics' },
    { username: 'hod_poly', email: 'hod_poly@gpmiraj.ac.in', password: hodPassword, role: 'HOD', department: 'Polymer Technology', fullName: 'HOD Polymer Technology' }
  ];
};

export const ensureDocumentTypes = async ({ quiet = false, overwrite = false } = {}) => {
  const log = quiet ? () => {} : (...args) => console.log(...args);
  for (const type of DOCUMENT_TYPES) {
    if (overwrite) {
      await DocumentType.findOneAndUpdate({ code: type.code }, type, { upsert: true, new: true, setDefaultsOnInsert: true });
    } else {
      await DocumentType.updateOne({ code: type.code }, { $setOnInsert: type }, { upsert: true });
    }
  }
  log(`[seed] ${DOCUMENT_TYPES.length} document types ready`);
};

export const ensureDemoUsers = async ({ quiet = false } = {}) => {
  const log = quiet ? () => {} : (...args) => console.log(...args);
  const demoUsers = getDemoUsers();

  for (const demo of demoUsers) {
    const exists = await User.findOne({ username: demo.username }).select('_id').lean();
    if (!exists) {
      const user = new User({
        username: demo.username,
        email: demo.email,
        role: demo.role,
        department: demo.department,
        fullName: demo.fullName || '',
        isActive: true,
        status: 'ACTIVE'
      });
      await user.setPassword(demo.password);
      try {
        await user.save();
      } catch (err) {
        if (err?.code !== 11000) throw err;
      }
    }
  }
  log(`[seed] ${demoUsers.length} staff accounts ready`);
};

export const seedData = async ({ quiet = false, withSampleApplications = true } = {}) => {
  const log = quiet ? () => {} : (...args) => console.log(...args);

  await ensureDocumentTypes({ quiet, overwrite: true });
  await ensureDemoUsers({ quiet });

  const studentRes = await seedApprovedStudentsFromRows(DEMO_CSV_STUDENTS);
  log(`[seed] ${studentRes.pickedCount} mixed-year CSV students ready (${studentRes.created} created)`);

  if (!withSampleApplications) return;

  // One pending application and one issued document so tests and verification
  // work cleanly on a fresh test/in-memory database.
  const studentOne = await User.findOne({ username: 'gauri.dilip.sutar.0031' });
  const studentTwo = await User.findOne({ username: 'komal.dattatray.phulari.0041' });
  const hodComp = await User.findOne({ username: 'hod_comp' });
  const bonafide = await DocumentType.findOne({ code: 'bonafide' });
  const character = await DocumentType.findOne({ code: 'character' });
  const year = new Date().getFullYear();

  if (studentOne && bonafide) {
    const existing = await Application.findOne({ student: studentOne._id, status: 'PENDING' });
    if (!existing) {
      const seq = await nextSequence(`APP-${year}`, () => Application.countDocuments({ applicationNo: new RegExp(`^APP-${year}-`) }));
      await Application.create({
        applicationNo: `APP-${year}-${String(seq).padStart(4, '0')}`,
        student: studentOne._id,
        documentType: bonafide._id,
        documentTypeCode: bonafide.code,
        documentTypeName: bonafide.name,
        profileSnapshot: {
          fullName: 'Gauri Dilip Sutar',
          enrollmentNo: '26210240031',
          department: 'Computer Engineering',
          yearOfStudy: 'First Year',
          academicYear: '2026-2027',
          contactNo: '9000000381'
        },
        formData: { purpose: 'MahaDBT Scholarship' },
        status: 'PENDING',
        submittedAt: new Date(),
        ai: {
          score: 10,
          level: 'LOW',
          reasons: [],
          analyzedAt: new Date()
        },
        timeline: [{ status: 'PENDING', by: 'gauri.dilip.sutar.0031', note: 'Submitted for review' }]
      });
      log('[seed] one pending application created for the demo queue');
    }
  }

  const demoDocNo = `CHAR/${year}/0001`;
  if (studentTwo && hodComp && character && !(await IssuedDocument.findOne({ documentNumber: demoDocNo }))) {
    const seq = await nextSequence(`APP-${year}`, () => Application.countDocuments({ applicationNo: new RegExp(`^APP-${year}-`) }));
    const issueDate = new Date();
    const app = await Application.create({
      applicationNo: `APP-${year}-${String(seq).padStart(4, '0')}`,
      student: studentTwo._id,
      documentType: character._id,
      documentTypeCode: character.code,
      documentTypeName: character.name,
      profileSnapshot: {
        fullName: 'Komal Dattatray Phulari',
        enrollmentNo: '24210240041',
        department: 'Computer Engineering',
        yearOfStudy: 'Third Year',
        academicYear: '2026-2027',
        contactNo: '9000000041'
      },
      formData: { periodFrom: '2024-07-01', conduct: 'Excellent' },
      status: 'APPROVED',
      submittedAt: new Date(issueDate.getTime() - 3600000),
      decidedAt: issueDate,
      decidedBy: hodComp._id,
      decidedByName: `${hodComp.username} (${hodComp.role})`,
      remarks: 'Verified against department records. Approved.',
      ai: { score: 0, level: 'LOW', reasons: [], analyzedAt: issueDate },
      timeline: [
        { status: 'PENDING', by: 'komal.dattatray.phulari.0041', note: 'Submitted for review' },
        { status: 'APPROVED', by: 'hod_comp', note: 'Verified against department records. Approved.' }
      ]
    });

    await nextSequence(`DOC-CHAR-${year}`, () => IssuedDocument.countDocuments({ documentNumber: new RegExp(`^CHAR/${year}/`) }));
    const issued = new IssuedDocument({
      application: app._id,
      documentNumber: demoDocNo,
      verificationToken: randomToken(),
      documentTypeCode: character.code,
      documentTypeName: character.name,
      issueDate,
      expiresAt: character.validityDays > 0 ? new Date(issueDate.getTime() + character.validityDays * 86400000) : null,
      isValid: true
    });
    issued.snapshot = buildSnapshot({ application: app, issued, documentType: character, approver: hodComp });
    issued.documentHash = hashPayload(issued.snapshot);

    try {
      const raw = await generateDocumentPdf({
        application: app,
        issued,
        documentType: character,
        qrPayload: `${env.publicBaseUrl}/verify/${issued.verificationToken}`
      });
      const signedPdf = await signPdf(raw, {
        name: env.institution.name,
        reason: `${character.name} approval`,
        location: env.institution.address
      });
      issued.pdfBytes = signedPdf.buffer;
      issued.pdfSigned = signedPdf.signed;
      issued.pdfSignedAt = signedPdf.signed ? issueDate : null;
      issued.pdfSha256 = sha256(signedPdf.buffer);
    } catch {
      issued.pdfBytes = null;
      issued.pdfSha256 = null;
    }

    issued.chainIndex = 1;
    issued.previousChainHash = 'GENESIS';
    issued.chainHash = sha256(
      Buffer.from(`${issued.previousChainHash}:${issued.documentHash}:${issued.pdfSha256 || 'no-pdf'}`, 'utf8')
    );
    const sig = signHash(issued.documentHash);
    issued.digitalSignature = sig.signature;
    issued.signatureAlgorithm = sig.algorithm;
    issued.signingKeyFingerprint = sig.keyFingerprint;
    await issued.save();
    log(`[seed] demo issued certificate ready: ${demoDocNo}`);
  }
};

export const GP_MIRAJ_SEED_KEY = 'SEED_V3_MIXED_50_APPROVED';
const LOCK_KEY = 'SEED_V3_LOCK';
const LOCK_TTL_MS = 25000;

const acquireSeedLock = async () => {
  const expiresAt = Date.now() + LOCK_TTL_MS;
  try {
    await Counter.create({ _id: LOCK_KEY, seq: expiresAt });
    return true;
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }
  // Recover automatically if a previous cold start died holding an expired lease.
  const stolen = await Counter.findOneAndUpdate(
    { _id: LOCK_KEY, seq: { $lt: Date.now() } },
    { $set: { seq: expiresAt } },
    { new: true }
  );
  return Boolean(stolen);
};

/**
 * One-time atomic database migration: removes old student/pending data and seeds
 * 50 directly approved mixed-year students (3 Y1 + 3 Y2 + 4 Y3 per department).
 */
export const ensureGpMirajSeed = async ({ quiet = false } = {}) => {
  const alreadyMigrated = Boolean(await Counter.exists({ _id: GP_MIRAJ_SEED_KEY })) && (await User.estimatedDocumentCount()) > 0;
  if (alreadyMigrated) return;

  const lockAcquired = await acquireSeedLock();
  if (!lockAcquired) {
    for (let i = 0; i < 30; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (await Counter.exists({ _id: GP_MIRAJ_SEED_KEY }) && (await User.estimatedDocumentCount()) > 0) return;
    }
    throw new Error('Database initialization in progress; retry shortly.');
  }

  try {
    if (await Counter.exists({ _id: GP_MIRAJ_SEED_KEY }) && (await User.estimatedDocumentCount()) > 0) return;
    await purgeOldStudentData();
    await ensureDocumentTypes({ quiet, overwrite: false });
    await ensureDemoUsers({ quiet });
    await seedApprovedStudentsFromRows(DEMO_CSV_STUDENTS);
    await Counter.updateOne(
      { _id: GP_MIRAJ_SEED_KEY },
      { $setOnInsert: { seq: 1 } },
      { upsert: true }
    );
  } finally {
    await Counter.deleteOne({ _id: LOCK_KEY }).catch(() => {});
  }
};

const run = async () => {
  await connectDB();
  await ensureGpMirajSeed();
  console.log(`\nDemo sign-ins (institution: ${env.institution.name})`);
  console.log('  Admin    : admin    / Admin@12345');
  console.log('  HODs     : hod_civil, hod_mech, hod_comp, hod_med, hod_poly / Hod@12345');
  console.log('  Students : 50 active CSV students (e.g. gauri.dilip.sutar.0031) / Student@123');
  await mongoose.disconnect();
  process.exit(0);
};

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export default seedData;
