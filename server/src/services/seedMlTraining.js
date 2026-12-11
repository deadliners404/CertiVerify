import mongoose from 'mongoose';
import env from '../config/env.js';
import { ACADEMIC_DEPARTMENTS } from '../config/departments.js';
import { DEMO_CSV_STUDENTS } from '../data/demoStudents.js';
import Application from '../models/Application.js';
import Attachment from '../models/Attachment.js';
import AuditLog from '../models/AuditLog.js';
import Counter from '../models/Counter.js';
import DocumentType from '../models/DocumentType.js';
import IssuedDocument from '../models/IssuedDocument.js';
import MlSample from '../models/MlSample.js';
import StudentProfile from '../models/StudentProfile.js';
import User from '../models/User.js';
import { ensureDemoUsers, ensureDocumentTypes } from '../seed.js';
import { AUDIT } from './audit.js';
import { computePhash } from './ai/phash.js';
import {
  buildMlSamplePayload,
  getPythonHealth,
  syncAndRetrainPythonMl
} from './ai/pythonClient.js';
import { analyzeApplication } from './ai/risk.js';
import {
  buildSnapshot,
  ensureSigningKeys,
  hashPayload,
  randomToken,
  sha256,
  signHash
} from './crypto.js';
import { buildCardImageBuffer, buildTextPdfBuffer } from './mlDocumentFixtures.js';
import { generateDocumentPdf } from './pdf.js';
import { signPdf } from './pdfSignature.js';

export const ML_TRAINING_SEED_KEY = 'SEED_V4_50_ML_APPS_DONE';
const ML_TRAINING_LOCK_KEY = 'SEED_V4_50_ML_APPS_LOCK';
const LOCK_LEASE_MS = 60000;

const PURPOSES = [
  'Scholarship',
  'Education Loan',
  'Internship',
  'Passport Verification',
  'Hostel Admission',
  'Railway / Bus Pass'
];

const DEST_BOARDS = [
  'Savitribai Phule Pune University',
  'University of Mumbai',
  'Shivaji University, Kolhapur',
  'Dr. Babasaheb Ambedkar Technological University',
  'MSBTE Equivalence Board'
];

const FAKE_IDENTITIES = [
  { fullName: 'Vikramaditya R. Deshpande', enrollmentNo: '19990008811' },
  { fullName: 'Sanjana Mahesh Kulkarni', enrollmentNo: '19990008822' },
  { fullName: 'Omkar Santosh Waghmare', enrollmentNo: '19990008833' },
  { fullName: 'Pranali Vijay Salunkhe', enrollmentNo: '19990008844' },
  { fullName: 'Nikhil Dnyaneshwar Gore', enrollmentNo: '19990008855' }
];

const SCENARIO_BY_POS = {
  0: 'AUTHENTIC_PDF',
  1: 'AUTHENTIC_PDF',
  2: 'WRONG_INFO_OCR_MISMATCH',
  3: 'AUTHENTIC_JPEG',
  4: 'AUTHENTIC_PDF',
  5: 'MISMATCH_OR_TAMPER_PDF',
  6: 'AUTHENTIC_PDF',
  7: 'AUTHENTIC_PDF',
  8: 'AUTHENTIC_PDF',
  9: 'TAMPER_IMG_OR_DUPLICATE'
};

const DOC_CODE_BY_POS = {
  0: 'bonafide',
  1: 'character',
  2: 'character',
  3: 'bonafide',
  4: 'leaving',
  5: 'migration',
  6: 'migration',
  7: 'leaving',
  8: 'character',
  9: 'bonafide'
};

const formDataForType = (code, globalIdx) => {
  if (code === 'bonafide') {
    return {
      purpose: PURPOSES[globalIdx % PURPOSES.length],
      purposeDetail: 'Official institutional verification for 2026-27 academic portal submission.'
    };
  }
  if (code === 'character') {
    return {
      periodFrom: '2024-07-01',
      conduct: 'Exemplary conduct and punctual attendance'
    };
  }
  if (code === 'leaving') {
    return {
      lastAttendedDate: '2026-04-30',
      reason: 'Completed final academic semester requirements',
      duesCleared: 'Yes, all library and laboratory dues cleared'
    };
  }
  return {
    destinationBoard: DEST_BOARDS[globalIdx % DEST_BOARDS.length],
    passingYear: 2026
  };
};

const resolveScenario = (deptIdx, pos) => {
  const base = SCENARIO_BY_POS[pos] || 'AUTHENTIC_PDF';
  if (base === 'MISMATCH_OR_TAMPER_PDF') {
    return deptIdx % 2 === 0 ? 'MISMATCHED_DOCUMENT' : 'TAMPERED_PDF_REVISION';
  }
  if (base === 'TAMPER_IMG_OR_DUPLICATE') {
    return deptIdx % 2 === 0 ? 'TAMPERED_IMAGE_ELA' : 'DUPLICATE_CROSS_STUDENT';
  }
  return base;
};

const buildAttachmentPayloads = async ({
  scenario,
  documentType,
  profile,
  deptIdx,
  donorByDept,
  fastServerlessOcr
}) => {
  const deptName = profile.department;
  const reqs = (documentType.requirements || []).length
    ? documentType.requirements
    : [{ key: 'id-proof', label: 'College ID Proof' }];

  const items = [];
  for (let i = 0; i < reqs.length; i += 1) {
    const req = reqs[i];
    const reqLabel = req.label || req.key;

    if (scenario === 'AUTHENTIC_JPEG' && i === 0) {
      const lines = [
        'GOVERNMENT POLYTECHNIC, MIRAJ',
        `${reqLabel} - Verified Student ID`,
        `Name: ${profile.fullName}`,
        `Enrollment No: ${profile.enrollmentNo}`,
        `Department: ${deptName}`,
        `Academic Year: ${profile.academicYear || '2026-27'}`
      ];
      const buffer = await buildCardImageBuffer({
        lines,
        seed: `${profile.enrollmentNo}-${req.key}`,
        paletteIdx: deptIdx,
        tampered: false,
        lowResolution: false
      });
      const phash = await computePhash(buffer);
      items.push({
        requirementKey: req.key,
        requirementLabel: reqLabel,
        originalName: `${profile.enrollmentNo}_${req.key}.jpg`,
        extension: 'jpg',
        contentType: 'image/jpeg',
        buffer,
        phash,
        ocrText: fastServerlessOcr ? lines.join('\n') : '',
        storeAsDonor: true
      });
      continue;
    }

    if (scenario === 'WRONG_INFO_OCR_MISMATCH') {
      const fake = FAKE_IDENTITIES[deptIdx % FAKE_IDENTITIES.length];
      const lines = [
        'GOVERNMENT POLYTECHNIC, MIRAJ',
        `${reqLabel} - Academic Verification Copy`,
        `Slot Reference: ${req.key.toUpperCase()}`,
        `Name: ${fake.fullName}`,
        `Enrollment No: ${fake.enrollmentNo}`,
        `Department: Civil Infrastructure External`,
        'Status: Unmatched Candidate Record'
      ];
      const buffer = buildTextPdfBuffer({ lines, title: `${reqLabel} - ${fake.fullName}` });
      items.push({
        requirementKey: req.key,
        requirementLabel: reqLabel,
        originalName: `${profile.enrollmentNo}_wrong_info.pdf`,
        extension: 'pdf',
        contentType: 'application/pdf',
        buffer,
        phash: null,
        ocrText: fastServerlessOcr ? lines.join('\n') : ''
      });
      continue;
    }

    if (scenario === 'MISMATCHED_DOCUMENT') {
      const fake = FAKE_IDENTITIES[(deptIdx + 2) % FAKE_IDENTITIES.length];
      const lines = [
        'EXTERNAL PRIVATE COACHING INSTITUTE, PUNE',
        `Unrelated ${reqLabel} Replacement Slip (2021)`,
        `Slot: ${req.key}`,
        `Name: ${fake.fullName}`,
        `Enrollment No: 88110022994`,
        'Remarks: Submitted unrelated event slip instead of institutional record.'
      ];
      const buffer = buildTextPdfBuffer({
        lines,
        title: 'Workshop Receipt 2021',
        author: 'External Workshop Portal',
        creator: 'Generic Slip Maker'
      });
      items.push({
        requirementKey: req.key,
        requirementLabel: reqLabel,
        originalName: `${profile.enrollmentNo}_mismatched_doc.pdf`,
        extension: 'pdf',
        contentType: 'application/pdf',
        buffer,
        phash: null,
        ocrText: fastServerlessOcr ? lines.join('\n') : ''
      });
      continue;
    }

    if (scenario === 'TAMPERED_PDF_REVISION') {
      const wrongEnrollment = `99${String(profile.enrollmentNo).slice(2, -3)}999`;
      const lines = [
        'GOVERNMENT POLYTECHNIC, MIRAJ',
        `${reqLabel} - Altered Revision Extract (${req.key})`,
        `Name: Unauthorized Record Copy`,
        `Enrollment No: ${wrongEnrollment}`,
        `Department: ${deptName}`,
        'Note: Post-processed and re-exported outside official ERP.'
      ];
      const buffer = buildTextPdfBuffer({
        lines,
        title: `Edited ${reqLabel}`,
        creator: 'Canva Pro PDF Export',
        producer: 'Adobe Photoshop CC 2025 / iLovePDF Editor',
        revisions: 4
      });
      items.push({
        requirementKey: req.key,
        requirementLabel: reqLabel,
        originalName: `${profile.enrollmentNo}_edited_pdf.pdf`,
        extension: 'pdf',
        contentType: 'application/pdf',
        buffer,
        phash: null,
        ocrText: fastServerlessOcr ? lines.join('\n') : ''
      });
      continue;
    }

    if (scenario === 'TAMPERED_IMAGE_ELA') {
      const wrongEnrollment = `88${String(profile.enrollmentNo).slice(2, -2)}77`;
      const lines = [
        'GOVERNMENT POLYTECHNIC, MIRAJ',
        `${reqLabel} - Tampered Verification Image`,
        `Document Slot: ${reqLabel}`,
        'Name: Modified Identity Entry',
        `Enrollment No: ${wrongEnrollment}`,
        `Department: ${deptName}`,
        'Stamp: Digitally Altered Region'
      ];
      const buffer = await buildCardImageBuffer({
        lines,
        seed: `tamper-${profile.enrollmentNo}-${req.key}`,
        paletteIdx: deptIdx + i,
        tampered: true,
        editorSoftware: 'Adobe Photoshop CC 2025'
      });
      const phash = await computePhash(buffer);
      items.push({
        requirementKey: req.key,
        requirementLabel: reqLabel,
        originalName: `${profile.enrollmentNo}_tampered_${req.key}.jpg`,
        extension: 'jpg',
        contentType: 'image/jpeg',
        buffer,
        phash,
        ocrText: fastServerlessOcr ? lines.join('\n') : ''
      });
      continue;
    }

    if (scenario === 'DUPLICATE_CROSS_STUDENT') {
      const donor = donorByDept.get(deptName);
      if (donor) {
        items.push({
          requirementKey: req.key,
          requirementLabel: reqLabel,
          originalName: `${profile.enrollmentNo}_reused_id.jpg`,
          extension: 'jpg',
          contentType: 'image/jpeg',
          buffer: donor.buffer,
          phash: donor.phash,
          ocrText: fastServerlessOcr ? donor.ocrText : ''
        });
        continue;
      }
      const fallbackLines = [
        'GOVERNMENT POLYTECHNIC, MIRAJ',
        'Blurred Low-Res Duplicate Proof',
        'Name: Unverified Uploader',
        'Enrollment No: 99001122334'
      ];
      const lowResBuf = await buildCardImageBuffer({
        lines: fallbackLines,
        seed: `lowres-${profile.enrollmentNo}`,
        paletteIdx: deptIdx,
        lowResolution: true
      });
      items.push({
        requirementKey: req.key,
        requirementLabel: reqLabel,
        originalName: `${profile.enrollmentNo}_lowres.jpg`,
        extension: 'jpg',
        contentType: 'image/jpeg',
        buffer: lowResBuf,
        phash: await computePhash(lowResBuf),
        ocrText: fastServerlessOcr ? fallbackLines.join('\n') : ''
      });
      continue;
    }

    // AUTHENTIC_PDF default
    const lines = [
      'GOVERNMENT POLYTECHNIC, MIRAJ',
      'MSBTE APPROVED INSTITUTION - VERIFIED RECORD',
      `Document: ${reqLabel}`,
      `Name: ${profile.fullName}`,
      `Enrollment No: ${profile.enrollmentNo}`,
      `Department: ${deptName}`,
      `Year: ${profile.yearOfStudy} (${profile.academicYear || '2026-27'})`
    ];
    const buffer = buildTextPdfBuffer({
      lines,
      title: `${reqLabel} - ${profile.enrollmentNo}`,
      creator: 'GP Miraj Academic ERP',
      producer: 'MSBTE Verified Student Record Engine',
      revisions: 1
    });
    items.push({
      requirementKey: req.key,
      requirementLabel: reqLabel,
      originalName: `${profile.enrollmentNo}_${req.key}.pdf`,
      extension: 'pdf',
      contentType: 'application/pdf',
      buffer,
      phash: null,
      ocrText: fastServerlessOcr ? lines.join('\n') : ''
    });
  }

  return items;
};

const evaluateAiDecision = (ai) => {
  const reasons = [];
  if ((ai?.duplicates?.crossStudent?.length || 0) > 0) {
    reasons.push('cross-student duplicate document match');
  }
  if ((ai?.ocr?.mismatches || 0) > 0) {
    reasons.push('OCR mismatch between document text and student profile');
  }
  if (Number(ai?.ml?.mlRiskScore || 0) >= 55) {
    reasons.push(`ML fraud risk (${ai?.ml?.mlRiskScore ?? 0}/100)`);
  }
  if ((ai?.tamper?.score || 0) >= 55) {
    reasons.push('forensic tamper / editing tool indicators');
  }
  if (Number(ai?.score || 0) >= 30 && reasons.length === 0) {
    reasons.push(`elevated combined AI risk score (${ai.score})`);
  }

  return {
    reject: reasons.length > 0,
    summary: reasons.join('; ')
  };
};

const initMemoryCounters = async () => {
  const year = new Date().getFullYear();
  const defs = [
    {
      key: `APP-${year}`,
      count: () => Application.countDocuments({ applicationNo: new RegExp(`^APP-${year}-`) })
    },
    ...['BONA', 'CHAR', 'LEAV', 'MIGR'].map((prefix) => ({
      key: `DOC-${prefix}-${year}`,
      count: () => IssuedDocument.countDocuments({ documentNumber: new RegExp(`^${prefix}/${year}/`) })
    }))
  ];
  const state = new Map();
  await Promise.all(
    defs.map(async ({ key, count }) => {
      const existing = await Counter.findById(key).lean();
      if (existing) {
        state.set(key, Number(existing.seq) || 0);
      } else {
        const baseline = await count();
        await Counter.updateOne({ _id: key }, { $setOnInsert: { seq: baseline } }, { upsert: true });
        state.set(key, baseline);
      }
    })
  );
  return {
    nextAppNo: () => {
      const k = `APP-${year}`;
      const seq = (state.get(k) || 0) + 1;
      state.set(k, seq);
      return `APP-${year}-${String(seq).padStart(4, '0')}`;
    },
    nextDocNo: (code) => {
      const prefix = code.toUpperCase().slice(0, 4);
      const k = `DOC-${prefix}-${year}`;
      const seq = (state.get(k) || 0) + 1;
      state.set(k, seq);
      return `${prefix}/${year}/${String(seq).padStart(4, '0')}`;
    },
    flush: async () => {
      const ops = [...state.entries()].map(([key, seq]) => ({
        updateOne: { filter: { _id: key }, update: { $max: { seq } }, upsert: true }
      }));
      if (ops.length) await Counter.bulkWrite(ops);
    }
  };
};

const waitBriefly = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const acquireSeedLock = async () => {
  const now = Date.now();
  const leaseUntil = now + LOCK_LEASE_MS;
  try {
    const acquired = await Counter.findOneAndUpdate(
      {
        _id: ML_TRAINING_LOCK_KEY,
        $or: [{ seq: { $exists: false } }, { seq: { $lt: now } }]
      },
      { $set: { seq: leaseUntil } },
      { upsert: true, new: true }
    );
    return Number(acquired?.seq) === leaseUntil;
  } catch (err) {
    if (err?.code === 11000) return false;
    throw err;
  }
};

const releaseSeedLock = async () => {
  await Counter.updateOne({ _id: ML_TRAINING_LOCK_KEY }, { $set: { seq: 0 } }).catch(() => {});
};

/**
 * Populate 50 applications from the 50 approved students across 5 GP Miraj departments,
 * run Python AI/ML forensics + OCR + duplicate detection, have each department HOD
 * approve genuine applications (issuing RSA-2048 signed certificates) or reject
 * fraud/mismatch/tamper cases, record 50 labeled MlSample observations, and retrain
 * CertiVerifyRandomForest.
 */
export const ensureMlTrainingSeed = async ({
  quiet = false,
  fastServerlessOcr = Boolean(process.env.VERCEL),
  deferPdfBytes = false,
  maxPreSignedPdfs = process.env.VERCEL ? 5 : null,
  skipIfSeeded = true
} = {}) => {
  if (skipIfSeeded && (await Counter.exists({ _id: ML_TRAINING_SEED_KEY }))) {
    return { skipped: true, reason: 'already_seeded' };
  }

  const lockAcquired = await acquireSeedLock();
  if (!lockAcquired) {
    return { skipped: true, reason: 'seed_in_progress' };
  }

  try {
    if (skipIfSeeded && (await Counter.exists({ _id: ML_TRAINING_SEED_KEY }))) {
      return { skipped: true, reason: 'already_seeded' };
    }

    // Warm Python AI up briefly before processing all 50 documents.
    let pyHealth = await getPythonHealth();
    if (!pyHealth?.available) {
      await waitBriefly(1200);
      pyHealth = await getPythonHealth();
    }
    if (!pyHealth?.available) {
      const reason = `Python AI service unavailable (${pyHealth?.reason || 'no response'})`;
      if (!quiet) console.warn(`[ml-seed] deferred: ${reason}`);
      return { skipped: true, reason };
    }

    const hasTypes = (await DocumentType.countDocuments({ isActive: true })) >= 4;
    if (!hasTypes) await ensureDocumentTypes({ quiet: true });
    const hasStudents = (await User.countDocuments({ role: 'STUDENT', isActive: true })) >= 50;
    if (!hasStudents) await ensureDemoUsers({ quiet: true });
    await ensureSigningKeys();
    const counters = await initMemoryCounters();

    const [docTypes, hodUsers, studentUsers] = await Promise.all([
      DocumentType.find({ isActive: true }).lean(),
      User.find({ role: 'HOD', isActive: true }).lean(),
      User.find({
        username: { $in: DEMO_CSV_STUDENTS.map((s) => s.username.toLowerCase()) },
        isActive: true
      }).lean()
    ]);

    const docTypeByCode = new Map(docTypes.map((d) => [d.code, d]));
    const hodByDept = new Map(hodUsers.map((h) => [String(h.department || '').trim().toLowerCase(), h]));
    const userByUsername = new Map(studentUsers.map((u) => [u.username.toLowerCase(), u]));
    const profiles = await StudentProfile.find({ user: { $in: studentUsers.map((u) => u._id) } })
      .select('+photo')
      .lean();
    const profileByUserId = new Map(profiles.map((p) => [String(p.user), p]));

    // Group the 50 CSV students cleanly by department (0..9 within each department).
    const studentsByDept = new Map(ACADEMIC_DEPARTMENTS.map((dept) => [dept, []]));
    for (const row of DEMO_CSV_STUDENTS) {
      const list = studentsByDept.get(row.department);
      if (list) list.push(row);
    }

    const donorByDept = new Map();
    const auditBuffer = [];
    const mlSampleOps = [];
    const results = [];
    let approvedCount = 0;
    let rejectedCount = 0;
    let skippedExisting = 0;
    let signedPdfCount = 0;

    // Fetch existing chain tail once and advance sequentially as certificates issue.
    const lastIssued = await IssuedDocument.findOne({ chainIndex: { $ne: null } })
      .sort({ chainIndex: -1 })
      .select('chainIndex chainHash')
      .lean();
    let chainCursor = {
      index: lastIssued?.chainIndex || 0,
      hash: lastIssued?.chainHash || 'GENESIS'
    };

    const nowMs = Date.now();

    // Pre-populate donor index if a student from pos=3 already uploaded earlier.
    for (const dept of ACADEMIC_DEPARTMENTS) {
      const list = studentsByDept.get(dept) || [];
      const donorRow = list[3];
      const donorUser = donorRow ? userByUsername.get(donorRow.username.toLowerCase()) : null;
      if (donorUser) {
        const existingApp = await Application.findOne({ student: donorUser._id }).select('_id').lean();
        if (existingApp) {
          const existingAtt = await Attachment.findOne({ application: existingApp._id }).select('+data phash ocrText').lean();
          if (existingAtt) {
            donorByDept.set(dept, {
              buffer: existingAtt.data,
              phash: existingAtt.phash,
              ocrText: existingAtt.ocrText || ''
            });
          }
        }
      }
    }

    const existingApps = await Application.find({
      student: { $in: studentUsers.map((u) => u._id) },
      status: { $in: ['PENDING', 'APPROVED', 'REJECTED'] }
    })
      .select('student status')
      .lean();
    const existingAppByStudent = new Map(existingApps.map((a) => [String(a.student), a]));

    const mapLimited = async (items, concurrency, worker) => {
      const out = new Array(items.length);
      let cursor = 0;
      const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
        while (cursor < items.length) {
          const idx = cursor;
          cursor += 1;
          out[idx] = await worker(items[idx], idx);
        }
      });
      await Promise.all(runners);
      return out;
    };

    // Process Phase A (pos=0..8, 45 independent apps) in bulk, then Phase B (pos=9, 5 apps needing pos=3 donor JPEGs).
    const phases = [[0, 1, 2, 3, 4, 5, 6, 7, 8], [9]];

    for (const positions of phases) {
      const jobs = [];
      for (const pos of positions) {
        for (let deptIdx = 0; deptIdx < ACADEMIC_DEPARTMENTS.length; deptIdx += 1) {
          const dept = ACADEMIC_DEPARTMENTS[deptIdx];
          const row = (studentsByDept.get(dept) || [])[pos];
          if (!row) continue;

          const student = userByUsername.get(row.username.toLowerCase());
          const profile = student ? profileByUserId.get(String(student._id)) : null;
          const hod = hodByDept.get(dept.toLowerCase()) || hodUsers[0];
          if (!student || !profile || !hod) continue;

          const already = existingAppByStudent.get(String(student._id));
          if (already) {
            skippedExisting += 1;
            if (already.status === 'APPROVED') approvedCount += 1;
            else if (already.status === 'REJECTED') rejectedCount += 1;
            continue;
          }

          jobs.push({ deptIdx, pos, dept, student, profile, hod });
        }
      }

      if (!jobs.length) continue;

      const tPrep = Date.now();
      const prepared = await mapLimited(jobs, 10, async (job) => {
        const { deptIdx, pos, dept, student, profile } = job;
        const globalIdx = deptIdx * 10 + pos;
        const scenario = resolveScenario(deptIdx, pos);
        const docCode = DOC_CODE_BY_POS[pos] || 'bonafide';
        const documentType = docTypeByCode.get(docCode) || docTypes[0];
        const daysAgo = 14 - Math.floor((globalIdx * 13) / 49);
        const submitDate = new Date(nowMs - daysAgo * 86400000 - ((globalIdx % 5) + 1) * 3600000);
        const decisionHours = 2 + (globalIdx % 9) * 1.25;
        const decideDate = new Date(Math.min(nowMs - 60000, submitDate.getTime() + decisionHours * 3600000));
        const appId = new mongoose.Types.ObjectId();

        const appDoc = {
          _id: appId,
          applicationNo: counters.nextAppNo(),
          student: student._id,
          documentType: documentType._id,
          documentTypeCode: documentType.code,
          documentTypeName: documentType.name,
          profileSnapshot: {
            fullName: profile.fullName,
            enrollmentNo: profile.enrollmentNo,
            department: profile.department,
            yearOfStudy: profile.yearOfStudy,
            academicYear: profile.academicYear,
            contactNo: profile.contactNo,
            dateOfBirth: profile.dateOfBirth
          },
          formData: formDataForType(documentType.code, globalIdx),
          status: 'PENDING',
          submittedAt: submitDate,
          timeline: [
            { status: 'DRAFT', at: new Date(submitDate.getTime() - 1800000), by: student.username, note: 'Application started' },
            { status: 'PENDING', at: submitDate, by: student.username, note: 'Submitted for verification' }
          ]
        };

        const attachmentSpecs = await buildAttachmentPayloads({
          scenario,
          documentType,
          profile,
          deptIdx,
          donorByDept,
          fastServerlessOcr
        });

        const attDocs = attachmentSpecs.map((item) => {
          if (item.storeAsDonor && !donorByDept.has(dept)) {
            donorByDept.set(dept, {
              buffer: item.buffer,
              phash: item.phash,
              ocrText: item.ocrText || ''
            });
          }
          return {
            _id: new mongoose.Types.ObjectId(),
            application: appId,
            uploadedBy: student._id,
            requirementKey: item.requirementKey,
            requirementLabel: item.requirementLabel,
            originalName: item.originalName,
            extension: item.extension,
            contentType: item.contentType,
            size: item.buffer.length,
            sha256: sha256(item.buffer),
            phash: item.phash || null,
            ocrText: item.ocrText || '',
            data: item.buffer
          };
        });

        return { ...job, scenario, documentType, decideDate, appDoc, attDocs };
      });

      const tDb1 = Date.now();
      await Application.insertMany(prepared.map((p) => p.appDoc));
      const allAtts = prepared.flatMap((p) => p.attDocs);
      if (allAtts.length) {
        await Attachment.insertMany(allAtts);
      }

      // 2A. Run async Python FastAPI + Node AI analysis without blocking JS event loop with CPU PDF signing.
      const tAnalyze = Date.now();
      const analyzedBatch = await mapLimited(prepared, 8, async (entry) => {
        const { scenario, documentType, hod, dept, profile, decideDate, appDoc, attDocs } = entry;
        let ai = await analyzeApplication(appDoc, {
          skipCloudAi: true,
          skipNodeOcr: fastServerlessOcr,
          syncIfStale: false,
          attachments: attDocs
        });

        if (!ai?.ml?.features) {
          await waitBriefly(350);
          ai = await analyzeApplication(appDoc, {
            skipCloudAi: true,
            skipNodeOcr: fastServerlessOcr,
            syncIfStale: false,
            attachments: attDocs
          });
        }

        const verdict = evaluateAiDecision(ai);
        return { scenario, documentType, hod, dept, profile, decideDate, appDoc, ai, verdict };
      });

      // 2B. Generate & PAdES-sign certificates for approved applications after all Python HTTP I/O settles.
      const tPdf = Date.now();
      const decidedBatch = [];
      for (const item of analyzedBatch) {
        const { scenario, documentType, hod, dept, profile, decideDate, appDoc, ai, verdict } = item;
        const enrichedApp = { ...appDoc, ai };

        if (verdict.reject) {
          const reasonMap = {
            WRONG_INFO_OCR_MISMATCH: `Rejected: Wrong student information detected (${verdict.summary}).`,
            MISMATCHED_DOCUMENT: `Rejected: Mismatched supporting document uploaded for requested certificate (${verdict.summary}).`,
            TAMPERED_PDF_REVISION: `Rejected: PDF editing metadata and multiple incremental revisions indicate tampering (${verdict.summary}).`,
            TAMPERED_IMAGE_ELA: `Rejected: Image ELA forensics and Photoshop EXIF tags indicate document manipulation (${verdict.summary}).`,
            DUPLICATE_CROSS_STUDENT: `Rejected: Duplicate or low-resolution document reuse across student accounts (${verdict.summary}).`
          };
          const remarks = reasonMap[scenario] || `Rejected after AI/ML fraud verification (${verdict.summary}).`;
          const timeline = [
            ...appDoc.timeline,
            { status: 'REJECTED', at: decideDate, by: hod.username, note: remarks }
          ];
          decidedBatch.push({
            decision: 'REJECTED',
            scenario,
            dept,
            hod,
            decideDate,
            verdict,
            ai,
            remarks,
            timeline,
            application: enrichedApp
          });
          continue;
        }

        const documentNumber = counters.nextDocNo(documentType.code);
        const verificationToken = randomToken();
        const expiresAt =
          documentType.validityDays > 0
            ? new Date(decideDate.getTime() + documentType.validityDays * 86400000)
            : null;

        const issuedDoc = {
          _id: new mongoose.Types.ObjectId(),
          application: appDoc._id,
          documentNumber,
          verificationToken,
          documentTypeCode: documentType.code,
          documentTypeName: documentType.name,
          issueDate: decideDate,
          expiresAt,
          isValid: true
        };
        issuedDoc.snapshot = buildSnapshot({ application: appDoc, issued: issuedDoc, documentType, approver: hod });
        issuedDoc.documentHash = hashPayload(issuedDoc.snapshot);

        let pdfBuffer = null;
        const shouldGeneratePdf =
          !deferPdfBytes && (maxPreSignedPdfs === null || signedPdfCount < maxPreSignedPdfs);
        if (shouldGeneratePdf) {
          signedPdfCount += 1;
          try {
            const rawPdf = await generateDocumentPdf({
              application: appDoc,
              issued: issuedDoc,
              documentType,
              photo: documentType.includePhoto ? profile?.photo || null : null,
              qrPayload: `${env.publicBaseUrl}/verify/${issuedDoc.verificationToken}`
            });
            const pades = await signPdf(rawPdf, {
              name: env.institution.name,
              reason: `${documentType.name} approval`,
              location: env.institution.address
            });
            pdfBuffer = pades.buffer;
            issuedDoc.pdfSigned = pades.signed;
            issuedDoc.pdfSignedAt = pades.signed ? decideDate : null;
            issuedDoc.pdfSignError = pades.error || null;
          } catch (pdfErr) {
            issuedDoc.pdfSignError = pdfErr.message;
          }
        }
        issuedDoc.pdfBytes = pdfBuffer;
        issuedDoc.pdfSha256 = pdfBuffer ? sha256(pdfBuffer) : null;

        decidedBatch.push({
          decision: 'APPROVED',
          scenario,
          dept,
          hod,
          decideDate,
          ai,
          issuedDoc,
          application: enrichedApp
        });
      }
      const tSave = Date.now();
      if (!quiet) {
        console.log(
          `[ml-seed] phase(${jobs.length}): prep=${tDb1 - tPrep}ms insert=${tAnalyze - tDb1}ms analyze=${tPdf - tAnalyze}ms pdf=${tSave - tPdf}ms`
        );
      }

      // 3. Chain hash links sequentially in memory and bulk-commit phase outputs.
      const issuedInsertList = [];
      const appBulkOps = [];

      for (const item of decidedBatch) {
        const { application, hod, dept, decideDate, scenario, ai } = item;

        if (item.decision === 'REJECTED') {
          const { remarks, timeline, verdict } = item;
          appBulkOps.push({
            updateOne: {
              filter: { _id: application._id },
              update: {
                $set: {
                  ai,
                  status: 'REJECTED',
                  decidedAt: decideDate,
                  decidedBy: hod._id,
                  decidedByName: `${hod.username} (${hod.role})`,
                  remarks,
                  timeline
                }
              }
            }
          });

          const sampleDoc = buildMlSamplePayload({
            application,
            label: 1,
            source: 'reviewer_rejection',
            recordedBy: hod._id,
            note: `[${scenario}] ${remarks}`
          });
          if (sampleDoc) {
            mlSampleOps.push({
              updateOne: { filter: { application: application._id }, update: { $set: sampleDoc }, upsert: true }
            });
          }

          auditBuffer.push({
            actor: hod._id,
            actorLabel: `${hod.username} (${hod.role})`,
            action: AUDIT.APPLICATION_REJECTED,
            targetType: 'Application',
            targetId: application._id,
            targetLabel: application.applicationNo,
            metadata: { scenario, department: dept, aiScore: ai?.score, aiLevel: ai?.level, summary: verdict.summary },
            createdAt: decideDate
          });

          rejectedCount += 1;
          results.push({
            applicationNo: application.applicationNo,
            department: dept,
            scenario,
            status: 'REJECTED',
            aiScore: ai?.score,
            aiLevel: ai?.level,
            mlRiskScore: ai?.ml?.mlRiskScore
          });
          continue;
        }

        const { issuedDoc } = item;
        chainCursor.index += 1;
        issuedDoc.chainIndex = chainCursor.index;
        issuedDoc.previousChainHash = chainCursor.hash;
        issuedDoc.chainHash = sha256(
          Buffer.from(`${issuedDoc.previousChainHash}:${issuedDoc.documentHash}:${issuedDoc.pdfSha256 || 'no-pdf'}`, 'utf8')
        );
        chainCursor.hash = issuedDoc.chainHash;

        const signed = signHash(issuedDoc.documentHash);
        issuedDoc.digitalSignature = signed.signature;
        issuedDoc.signatureAlgorithm = signed.algorithm;
        issuedDoc.signingKeyFingerprint = signed.keyFingerprint;
        issuedInsertList.push(issuedDoc);

        const remarks = 'Approved after automated AI/ML authenticity and OCR verification.';
        const timeline = [
          ...application.timeline,
          { status: 'APPROVED', at: decideDate, by: hod.username, note: remarks }
        ];
        appBulkOps.push({
          updateOne: {
            filter: { _id: application._id },
            update: {
              $set: {
                ai,
                status: 'APPROVED',
                decidedAt: decideDate,
                decidedBy: hod._id,
                decidedByName: `${hod.username} (${hod.role})`,
                remarks,
                timeline
              }
            }
          }
        });

        const sampleDoc = buildMlSamplePayload({
          application,
          label: 0,
          source: 'reviewer_approval',
          recordedBy: hod._id,
          note: `[${scenario}] ${remarks}`
        });
        if (sampleDoc) {
          mlSampleOps.push({
            updateOne: { filter: { application: application._id }, update: { $set: sampleDoc }, upsert: true }
          });
        }

        auditBuffer.push({
          actor: hod._id,
          actorLabel: `${hod.username} (${hod.role})`,
          action: AUDIT.APPLICATION_APPROVED,
          targetType: 'IssuedDocument',
          targetId: issuedDoc._id,
          targetLabel: issuedDoc.documentNumber,
          metadata: {
            applicationNo: application.applicationNo,
            student: application.profileSnapshot.fullName,
            department: dept,
            aiScore: ai?.score,
            aiLevel: ai?.level
          },
          createdAt: decideDate
        });

        approvedCount += 1;
        results.push({
          applicationNo: application.applicationNo,
          department: dept,
          scenario,
          status: 'APPROVED',
          aiScore: ai?.score,
          aiLevel: ai?.level,
          mlRiskScore: ai?.ml?.mlRiskScore
        });
      }

      if (issuedInsertList.length) {
        await IssuedDocument.insertMany(issuedInsertList);
      }
      if (appBulkOps.length) {
        await Application.bulkWrite(appBulkOps);
      }
    }

    await counters.flush();
    if (mlSampleOps.length) {
      await MlSample.bulkWrite(mlSampleOps, { ordered: false });
    }
    if (auditBuffer.length) {
      await AuditLog.insertMany(auditBuffer, { ordered: false }).catch(() => {});
    }

    const mlSampleCount = await MlSample.countDocuments();
    const mlRetrain = await syncAndRetrainPythonMl();
    const mlMeta = mlRetrain?.model || null;

    if (mlSampleCount >= 50 && mlRetrain?.synced && mlMeta?.status === 'ready') {
      await Counter.updateOne(
        { _id: ML_TRAINING_SEED_KEY },
        { $set: { seq: mlSampleCount } },
        { upsert: true }
      );
    }

    if (!quiet) {
      console.log(
        `[ml-seed] processed=${approvedCount + rejectedCount} (approved=${approvedCount}, rejected=${rejectedCount}, skipped=${skippedExisting}) | mlSamples=${mlSampleCount} | mlVersion=${mlMeta?.model_version || 'n/a'}`
      );
    }

    return {
      skipped: false,
      approvedCount,
      rejectedCount,
      skippedExisting,
      mlSampleCount,
      mlRetrain,
      results
    };
  } finally {
    await releaseSeedLock();
  }
};
