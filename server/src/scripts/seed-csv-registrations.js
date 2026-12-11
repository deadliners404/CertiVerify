// Seed pending student registration requests (10 per department by default)
// from a CSV export so every department HOD has realistic records to review.
// Run: node server/src/scripts/seed-csv-registrations.js [path/to/students.csv]
import fs from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import '../config/env.js';
import { ACADEMIC_DEPARTMENTS } from '../config/departments.js';
import { connectDB, stopDB } from '../config/db.js';
import RegistrationRequest from '../models/RegistrationRequest.js';
import User from '../models/User.js';
import StudentProfile from '../models/StudentProfile.js';
import { seedData } from '../seed.js';

const DEFAULT_CSV = process.env.SEED_CSV_PATH || 'c:\\Users\\Admin\\Downloads\\certiverify_students_500.csv';
const PER_DEPARTMENT = 10;

const YEAR_MAP = {
  '1': 'First Year',
  '2': 'Second Year',
  '3': 'Third Year'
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

const parseCsv = (raw) => {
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

const makeAvatarPng = async ({ fullName, department, enrollmentNo }) => {
  const bg = DEPT_COLORS[department] || '#10b981';
  const initials = escapeXml(initialsFor(fullName));
  const enroll = escapeXml(enrollmentNo);
  const deptShort = escapeXml(department.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 4));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240" viewBox="0 0 200 240">
    <rect width="200" height="240" fill="#0f172a"/>
    <circle cx="100" cy="96" r="48" fill="${bg}" fill-opacity="0.22" stroke="${bg}" stroke-width="3"/>
    <text x="100" y="109" text-anchor="middle" font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="#f8fafc">${initials}</text>
    <rect x="28" y="170" width="144" height="24" rx="12" fill="${bg}" fill-opacity="0.25"/>
    <text x="100" y="186" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="700" fill="#e2e8f0">${deptShort} · GP MIRAJ</text>
    <text x="100" y="216" text-anchor="middle" font-family="monospace" font-size="11" fill="#94a3b8">${enroll}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
};

export const selectSeedRows = (rows, perDepartment = PER_DEPARTMENT) => {
  const counts = Object.fromEntries(ACADEMIC_DEPARTMENTS.map((d) => [d, 0]));
  const picked = [];
  for (const row of rows) {
    const dept = row.department?.trim();
    const hasRequired = Boolean(row.username?.trim() && row.email?.trim() && row.enrollment_number?.trim() && row.full_name?.trim());
    if (!ACADEMIC_DEPARTMENTS.includes(dept) || !hasRequired) continue;
    if (counts[dept] >= perDepartment) continue;
    counts[dept] += 1;
    picked.push(row);
  }
  return { picked, counts };
};

const run = async () => {
  const csvPath = process.argv[2] || DEFAULT_CSV;
  try {
    await fs.access(csvPath);
  } catch {
    throw new Error(`CSV file not found at "${csvPath}". Pass path as argument or set SEED_CSV_PATH.`);
  }
  const raw = await fs.readFile(csvPath, 'utf8');
  const allRows = parseCsv(raw);
  const { picked, counts } = selectSeedRows(allRows, PER_DEPARTMENT);

  if (picked.length === 0) {
    throw new Error(`No matching rows found in ${csvPath}`);
  }

  await connectDB();
  await seedData({ quiet: true });

  const defaultPass = process.env.SEED_STUDENT_PASSWORD || 'Student@123';
  const sharedHash = await bcrypt.hash(defaultPass, 10);
  const year = new Date().getFullYear();
  let created = 0;
  let skipped = 0;

  for (const row of picked) {
    const username = row.username.trim().toLowerCase();
    const email = row.email.trim().toLowerCase();
    const enrollmentNo = row.enrollment_number.trim().toUpperCase();
    const token = `REG-${year}-${enrollmentNo}`;

    const [dupReq, dupUser, dupProf] = await Promise.all([
      RegistrationRequest.findOne({ $or: [{ token }, { enrollmentNo }, { username }, { email }] }).select('_id'),
      User.findOne({ $or: [{ username }, { email }] }).select('_id'),
      StudentProfile.findOne({ enrollmentNo }).select('_id')
    ]);

    if (dupReq || dupUser || dupProf) {
      skipped += 1;
      continue;
    }

    const dobParsed = row.date_of_birth ? new Date(row.date_of_birth) : null;
    const submittedParsed = row.created_at ? new Date(row.created_at) : new Date();
    const photo = await makeAvatarPng({
      fullName: row.full_name,
      department: row.department,
      enrollmentNo
    });

    await RegistrationRequest.create({
      token,
      username,
      email,
      phone: row.mobile_number || '',
      contactNo: row.mobile_number || '',
      passwordHash: sharedHash,
      fullName: row.full_name,
      enrollmentNo,
      department: row.department,
      yearOfStudy: normalizeYearOfStudy(row.year_of_study),
      academicYear: normalizeAcademicYear(row.academic_year),
      dateOfBirth: dobParsed && !Number.isNaN(dobParsed.getTime()) ? dobParsed : null,
      gender: row.gender || '',
      photo,
      photoType: 'image/png',
      photoSize: photo.length,
      otpVerified: true,
      otpChannel: 'EMAIL',
      otpVerifiedAt: new Date(),
      status: 'PENDING_APPROVAL',
      submittedAt: Number.isNaN(submittedParsed.getTime()) ? new Date() : submittedParsed
    });
    created += 1;
  }

  const queueCounts = await RegistrationRequest.aggregate([
    { $match: { status: 'PENDING_APPROVAL' } },
    { $group: { _id: '$department', count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]);

  console.log('[seed:csv] Selected rows per department:', counts);
  console.log(`[seed:csv] Created: ${created}, Skipped existing: ${skipped}`);
  console.log('[seed:csv] Pending approval counts in DB:', queueCounts);

  await stopDB();
};

if (process.argv[1] && process.argv[1].endsWith('seed-csv-registrations.js')) {
  run().catch(async (err) => {
    console.error('[seed:csv] Failed:', err.message);
    await stopDB().catch(() => {});
    process.exit(1);
  });
}
