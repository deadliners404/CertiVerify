import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { ACADEMIC_DEPARTMENTS } from '../config/departments.js';
import Application from '../models/Application.js';
import Attachment from '../models/Attachment.js';
import Counter from '../models/Counter.js';
import IssuedDocument from '../models/IssuedDocument.js';
import MlSample from '../models/MlSample.js';
import Otp from '../models/Otp.js';
import RegistrationRequest from '../models/RegistrationRequest.js';
import StudentProfile from '../models/StudentProfile.js';
import User from '../models/User.js';

const DEFAULT_YEAR_QUOTAS = { '1': 3, '2': 3, '3': 4 }; // 10 per department
const AVATAR_CONCURRENCY = 10;

const YEAR_MAP = {
  '1': 'First Year',
  '2': 'Second Year',
  '3': 'Third Year'
};

const YEAR_CODE_MAP = {
  '1': '1',
  '2': '2',
  '3': '3',
  'First Year': '1',
  'Second Year': '2',
  'Third Year': '3'
};

const VALID_YEARS = new Set(Object.values(YEAR_MAP));

const DEPT_COLORS = {
  'Civil Engineering': '#0ea5e9',
  'Mechanical Engineering': '#f59e0b',
  'Computer Engineering': '#10b981',
  'Medical Electronics': '#8b5cf6',
  'Polymer Technology': '#ec4899'
};

const escapeXml = (str) =>
  String(str || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const parseCsvRows = (raw) => {
  const clean = raw.replace(/^\uFEFF/, '');
  const records = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '"') {
      if (inQuotes && clean[i + 1] === '"') {
        field += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(field.trim());
      field = '';
    } else if ((ch === '\r' || ch === '\n') && !inQuotes) {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell.length > 0)) records.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) records.push(row);
  }
  return records;
};

export const parseCsv = (raw) => {
  const records = parseCsvRows(raw);
  if (records.length < 2) return [];
  const headers = records[0];
  const blocked = new Set(['__proto__', 'constructor', 'prototype']);
  return records.slice(1).map((values) => {
    const item = Object.create(null);
    headers.forEach((key, idx) => {
      if (!key || blocked.has(key)) return;
      item[key] = values[idx] ?? '';
    });
    return item;
  });
};

const normalizeYearOfStudy = (raw) => {
  const trimmed = String(raw || '').trim();
  if (YEAR_MAP[trimmed]) return YEAR_MAP[trimmed];
  if (VALID_YEARS.has(trimmed)) return trimmed;
  return 'Third Year';
};

const normalizeAcademicYear = (raw) => {
  const match = String(raw || '').trim().match(/^(\d{4})-(\d{2})$/);
  return match ? `${match[1]}-20${match[2]}` : (raw || '2026-2027');
};

const initialsFor = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const makeAvatarPng = async ({ fullName, department, enrollmentNo, yearOfStudy }) => {
  const bg = DEPT_COLORS[department] || '#10b981';
  const initials = escapeXml(initialsFor(fullName));
  const enroll = escapeXml(enrollmentNo);
  const deptShort = escapeXml(department.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 4));
  const yrShort = escapeXml(yearOfStudy.split(' ')[0].toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240" viewBox="0 0 200 240">
    <rect width="200" height="240" fill="#0f172a"/>
    <circle cx="100" cy="94" r="48" fill="${bg}" fill-opacity="0.22" stroke="${bg}" stroke-width="3"/>
    <text x="100" y="107" text-anchor="middle" font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="#f8fafc">${initials}</text>
    <rect x="24" y="168" width="152" height="24" rx="12" fill="${bg}" fill-opacity="0.25"/>
    <text x="100" y="184" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="#e2e8f0">${deptShort} · ${yrShort} YEAR</text>
    <text x="100" y="216" text-anchor="middle" font-family="monospace" font-size="11" fill="#94a3b8">${enroll}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
};

const mapInChunks = async (items, chunkSize, fn) => {
  const out = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    const batch = await Promise.all(items.slice(i, i + chunkSize).map(fn));
    out.push(...batch);
  }
  return out;
};

export const selectMixedSeedRows = (rows, yearQuotas = DEFAULT_YEAR_QUOTAS) => {
  const counts = Object.fromEntries(ACADEMIC_DEPARTMENTS.map((d) => [d, { '1': 0, '2': 0, '3': 0 }]));
  const picked = [];
  const seenUser = new Set();
  const seenEmail = new Set();
  const seenEnroll = new Set();

  for (const yearCode of ['1', '2', '3']) {
    const quota = yearQuotas[yearCode] || 0;
    for (const dept of ACADEMIC_DEPARTMENTS) {
      for (const row of rows) {
        const rowDept = row.department?.trim();
        const rowYear = YEAR_CODE_MAP[String(row.year_of_study || '').trim()];
        const u = row.username?.trim().toLowerCase();
        const e = row.email?.trim().toLowerCase();
        const enr = row.enrollment_number?.trim().toUpperCase();
        const hasRequired = Boolean(u && e && enr && row.full_name?.trim());
        if (rowDept !== dept || rowYear !== yearCode || !hasRequired) continue;
        if (seenUser.has(u) || seenEmail.has(e) || seenEnroll.has(enr)) continue;
        if (counts[dept][yearCode] >= quota) break;
        counts[dept][yearCode] += 1;
        seenUser.add(u);
        seenEmail.add(e);
        seenEnroll.add(enr);
        picked.push(row);
      }
    }
  }

  return { picked, counts };
};

/** Deletes all existing student users, profiles, registrations, applications, attachments, and issued docs. */
export const purgeOldStudentData = async () => {
  const legacyUsernames = ['sairaj', 'ananya', 'rohit', 'aarav_cse', 'priya_it', 'rohan_cse', '2439', 'cv_admin', 'cv_hod_cse', 'cv_hod_it'];
  const [userRes, profileRes, regRes, appRes, attRes, docRes, otpRes, mlRes] = await Promise.all([
    User.deleteMany({ $or: [{ role: 'STUDENT' }, { role: 'student' }, { username: { $in: legacyUsernames } }] }),
    StudentProfile.deleteMany({}),
    RegistrationRequest.deleteMany({}),
    Application.deleteMany({}),
    Attachment.deleteMany({}),
    IssuedDocument.deleteMany({}),
    Otp.deleteMany({}),
    MlSample.deleteMany({})
  ]);
  await Counter.deleteMany({ _id: /^(APP-|DOC-|SEED_V2_)/ });

  return {
    usersDeleted: userRes.deletedCount || 0,
    profilesDeleted: profileRes.deletedCount || 0,
    registrationsDeleted: regRes.deletedCount || 0,
    applicationsDeleted: appRes.deletedCount || 0,
    attachmentsDeleted: attRes.deletedCount || 0,
    documentsDeleted: docRes.deletedCount || 0,
    otpsDeleted: otpRes.deletedCount || 0,
    mlSamplesDeleted: mlRes.deletedCount || 0
  };
};

/** Seeds mixed-year CSV students directly as APPROVED & ACTIVE User + StudentProfile records. */
export const seedApprovedStudentsFromRows = async (rows, { yearQuotas = DEFAULT_YEAR_QUOTAS } = {}) => {
  const { picked, counts } = selectMixedSeedRows(rows, yearQuotas);
  if (picked.length === 0) return { pickedCount: 0, created: 0, skipped: 0, counts };

  const year = new Date().getFullYear();
  const candidates = picked.map((row) => {
    const username = row.username.trim().toLowerCase();
    const email = row.email.trim().toLowerCase();
    const enrollmentNo = row.enrollment_number.trim().toUpperCase();
    return {
      row,
      username,
      email,
      enrollmentNo,
      token: `REG-${year}-${enrollmentNo}`
    };
  });

  const usernames = candidates.map((c) => c.username);
  const emails = candidates.map((c) => c.email);
  const enrollments = candidates.map((c) => c.enrollmentNo);
  const tokens = candidates.map((c) => c.token);

  const [existingUsers, existingProfs, existingReqs, hodUsers] = await Promise.all([
    User.find({ $or: [{ username: { $in: usernames } }, { email: { $in: emails } }] }).select('username email').lean(),
    StudentProfile.find({ enrollmentNo: { $in: enrollments } }).select('enrollmentNo').lean(),
    RegistrationRequest.find({
      $or: [{ token: { $in: tokens } }, { enrollmentNo: { $in: enrollments } }, { username: { $in: usernames } }, { email: { $in: emails } }]
    }).select('token enrollmentNo username email').lean(),
    User.find({ role: 'HOD' }).select('_id username department role').lean()
  ]);

  const hodByDept = new Map();
  for (const h of hodUsers) {
    if (!hodByDept.has(h.department) || h.username.startsWith('hod_')) {
      hodByDept.set(h.department, h);
    }
  }

  const takenToken = new Set(existingReqs.map((r) => r.token));
  const takenUser = new Set([...existingUsers.map((u) => u.username), ...existingReqs.map((r) => r.username)]);
  const takenEmail = new Set([...existingUsers.map((u) => u.email), ...existingReqs.map((r) => r.email)]);
  const takenEnroll = new Set([...existingProfs.map((p) => p.enrollmentNo), ...existingReqs.map((r) => r.enrollmentNo)]);

  const fresh = candidates.filter(
    (c) => !takenToken.has(c.token) && !takenUser.has(c.username) && !takenEmail.has(c.email) && !takenEnroll.has(c.enrollmentNo)
  );

  if (fresh.length === 0) {
    return { pickedCount: picked.length, created: 0, skipped: picked.length, counts };
  }

  const defaultPass = process.env.SEED_STUDENT_PASSWORD || 'Student@123';
  const sharedHash = await bcrypt.hash(defaultPass, 10);
  const now = new Date();

  const prepared = await mapInChunks(fresh, AVATAR_CONCURRENCY, async ({ row, username, email, enrollmentNo, token }) => {
    const department = row.department.trim();
    const yearOfStudy = normalizeYearOfStudy(row.year_of_study);
    const academicYear = normalizeAcademicYear(row.academic_year);
    const dobParsed = row.date_of_birth ? new Date(row.date_of_birth) : null;
    const dateOfBirth = dobParsed && !Number.isNaN(dobParsed.getTime()) ? dobParsed : null;
    const submittedParsed = row.created_at ? new Date(row.created_at) : now;
    const submittedAt = Number.isNaN(submittedParsed.getTime()) ? now : submittedParsed;
    const fullName = row.full_name.trim();
    const contactNo = row.mobile_number || '';
    const photo = await makeAvatarPng({ fullName, department, enrollmentNo, yearOfStudy });
    const hod = hodByDept.get(department) || null;

    return {
      department,
      yearOfStudy,
      academicYear,
      dateOfBirth,
      submittedAt,
      fullName,
      contactNo,
      gender: row.gender || '',
      username,
      email,
      enrollmentNo,
      token,
      photo,
      hod
    };
  });

  const userDocs = prepared.map((p) => ({
    username: p.username,
    email: p.email,
    passwordHash: sharedHash,
    role: 'STUDENT',
    department: p.department,
    fullName: p.fullName,
    contactNo: p.contactNo,
    photo: p.photo,
    photoType: 'image/png',
    isActive: true,
    status: 'ACTIVE'
  }));

  let insertedUsers = [];
  let createdUserIds = [];
  try {
    insertedUsers = await User.insertMany(userDocs, { ordered: false });
    createdUserIds = insertedUsers.map((u) => u._id);
  } catch (err) {
    if (err?.code !== 11000 && !Array.isArray(err?.writeErrors)) throw err;
    insertedUsers = await User.find({ username: { $in: prepared.map((p) => p.username) } }).select('_id username').lean();
  }

  const userByName = new Map(insertedUsers.map((u) => [u.username, u._id]));
  const profileDocs = [];
  const regDocs = [];

  for (const p of prepared) {
    const userId = userByName.get(p.username);
    if (!userId) continue;

    profileDocs.push({
      user: userId,
      enrollmentNo: p.enrollmentNo,
      fullName: p.fullName,
      department: p.department,
      yearOfStudy: p.yearOfStudy,
      academicYear: p.academicYear,
      dateOfBirth: p.dateOfBirth,
      gender: p.gender,
      contactNo: p.contactNo,
      photo: p.photo,
      photoType: 'image/png',
      approvedBy: p.hod?._id || null,
      approvedAt: now
    });

    regDocs.push({
      token: p.token,
      username: p.username,
      email: p.email,
      phone: p.contactNo,
      contactNo: p.contactNo,
      passwordHash: sharedHash,
      fullName: p.fullName,
      enrollmentNo: p.enrollmentNo,
      department: p.department,
      yearOfStudy: p.yearOfStudy,
      academicYear: p.academicYear,
      dateOfBirth: p.dateOfBirth,
      gender: p.gender,
      photo: p.photo,
      photoType: 'image/png',
      photoSize: p.photo.length,
      otpVerified: true,
      otpChannel: 'EMAIL',
      otpVerifiedAt: now,
      status: 'APPROVED',
      submittedAt: p.submittedAt,
      decidedBy: p.hod?._id || null,
      decidedByName: p.hod ? `${p.hod.username} (${p.hod.role})` : 'admin (ADMIN)',
      decidedAt: now,
      remarks: 'Approved directly by department HOD (GP Miraj CSV roster)',
      userId
    });
  }

  let createdCount = 0;
  try {
    if (profileDocs.length) {
      const insertedProfiles = await StudentProfile.insertMany(profileDocs, { ordered: false });
      createdCount = insertedProfiles.length;
    }
  } catch (err) {
    if (err?.code === 11000 || Array.isArray(err?.writeErrors)) {
      createdCount = err.insertedDocs?.length || 0;
    } else {
      if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } }).catch(() => {});
      throw err;
    }
  }

  try {
    if (regDocs.length) await RegistrationRequest.insertMany(regDocs, { ordered: false });
  } catch (err) {
    if (err?.code !== 11000 && !Array.isArray(err?.writeErrors)) {
      if (createdUserIds.length) {
        await StudentProfile.deleteMany({ user: { $in: createdUserIds } }).catch(() => {});
        await User.deleteMany({ _id: { $in: createdUserIds } }).catch(() => {});
      }
      throw err;
    }
  }

  return {
    pickedCount: picked.length,
    created: createdCount,
    skipped: picked.length - createdCount,
    counts
  };
};
