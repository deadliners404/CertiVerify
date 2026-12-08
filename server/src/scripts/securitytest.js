// Diploma-level security regression suite: tests ObjectId checks, audit date
// filtering, department validation, admin self/last-admin protection, rate
// limiter 429 behavior, CSV formula escaping, and production demo gating.
// Run: node server/src/scripts/securitytest.js
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import env from '../config/env.js';
import { connectDB, stopDB } from '../config/db.js';
import { createApp } from '../app.js';
import { seedData } from '../seed.js';
import User from '../models/User.js';
import { sanitizeCsvCell, buildCsv } from '../../../web/src/lib/csv.js';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

const makeClient = (base, cookie = '') => async (urlPath, { method = 'GET', body } = {}) => {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${base}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return {
    status: res.status,
    headers: res.headers,
    body: json,
    cookie: (res.headers.get('set-cookie') || '').split(';')[0]
  };
};

const run = async () => {
  if (!env.jwtSecret) env.jwtSecret = crypto.randomBytes(32).toString('hex');
  await connectDB();
  await seedData({ quiet: true });

  const app = createApp();
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = makeClient(base);

  const signIn = async (identifier, password) => {
    const res = await call('/api/auth/login', { method: 'POST', body: { identifier, password } });
    return { ...res, api: makeClient(base, res.cookie) };
  };

  const adminLogin = await signIn('admin', 'Admin@12345');
  const hodLogin = await signIn('hod.cse', 'Hod@12345');
  const studentLogin = await signIn('sairaj', 'Student@123');
  const adminApi = adminLogin.api;
  const adminId = adminLogin.body.user.id;

  // 1. Malformed ObjectIds -> 400
  const badUserPatch = await adminApi('/api/admin/users/not-a-valid-id', { method: 'PATCH', body: { isActive: false } });
  const badDocTypePatch = await adminApi('/api/admin/document-types/not-a-valid-id', { method: 'PATCH', body: { name: 'X' } });
  const badDocTypeDel = await adminApi('/api/admin/document-types/not-a-valid-id', { method: 'DELETE' });
  const badStaffApprove = await hodLogin.api('/api/staff/applications/not-a-valid-id/approve', { method: 'POST', body: {} });
  const badStudentDl = await studentLogin.api('/api/student/documents/not-a-valid-id/download');
  const badAiSummary = await hodLogin.api('/api/ai/summary/not-a-valid-id');
  check(
    'malformed ObjectIds return 400 across admin/staff/student/ai routes',
    [badUserPatch, badDocTypePatch, badDocTypeDel, badStaffApprove, badStudentDl, badAiSummary].every((r) => r.status === 400)
  );

  // 2. Invalid audit date filters -> 400
  const badFrom = await adminApi('/api/admin/audit?from=not-a-date');
  const badTo = await adminApi('/api/admin/audit?to=invalid-date');
  const invertedDates = await adminApi('/api/admin/audit?from=2026-12-10&to=2026-12-01');
  check(
    'invalid audit date filters return 400',
    badFrom.status === 400 && badTo.status === 400 && invertedDates.status === 400
  );

  // 3. Department validation -> 422
  const emptyDept = await adminApi('/api/admin/users', {
    method: 'POST',
    body: { username: 'baddept1', email: 'baddept1@gpmiraj.ac.in', password: 'Password@123', role: 'HOD', department: '   ' }
  });
  const invalidDept = await adminApi('/api/admin/users', {
    method: 'POST',
    body: { username: 'baddept2', email: 'baddept2@gpmiraj.ac.in', password: 'Password@123', role: 'HOD', department: 'Hogwarts' }
  });
  const studentAdminDept = await adminApi('/api/admin/users', {
    method: 'POST',
    body: { username: 'badstud1', email: 'badstud1@gpmiraj.ac.in', password: 'Password@123', role: 'STUDENT', department: 'Administration' }
  });
  const patchBadDept = await adminApi(`/api/admin/users/${studentLogin.body.user.id}`, {
    method: 'PATCH',
    body: { department: '' }
  });
  check(
    'department validation rejects empty/invalid/mismatch departments with 422',
    emptyDept.status === 422 && invalidDept.status === 422 && studentAdminDept.status === 422 && patchBadDept.status === 422
  );

  // 4. Admin self-deactivation & self-demotion -> 400
  const selfDeactivate = await adminApi(`/api/admin/users/${adminId}`, { method: 'PATCH', body: { isActive: false } });
  const selfDemote = await adminApi(`/api/admin/users/${adminId}`, { method: 'PATCH', body: { role: 'HOD' } });
  check('admin cannot deactivate or demote themselves', selfDeactivate.status === 400 && selfDemote.status === 400);

  // 5. Simple last-active-admin protection (sequential)
  await User.deleteMany({ username: /^admin2$|^sec_admin_/i });
  await User.updateOne({ _id: adminId }, { role: 'ADMIN', isActive: true, status: 'ACTIVE' });
  const admin2Name = `sec_admin_${crypto.randomBytes(3).toString('hex')}`;
  const admin2Res = await adminApi('/api/admin/users', {
    method: 'POST',
    body: { username: admin2Name, email: `${admin2Name}@gpmiraj.ac.in`, password: 'Password@123', role: 'ADMIN', department: 'Administration' }
  });
  const admin2Id = admin2Res.body?.user?.id;
  const admin2Login = await signIn(admin2Name, 'Password@123');

  // Admin2 can deactivate primary admin while 2 active admins exist; then admin2 is the last admin
  const firstDemote = await admin2Login.api(`/api/admin/users/${adminId}`, { method: 'PATCH', body: { role: 'HOD' } });
  const blockLast = await admin2Login.api(`/api/admin/users/${admin2Id}`, { method: 'PATCH', body: { isActive: false } });
  check('last remaining admin cannot be deactivated', firstDemote.status === 200 && blockLast.status === 400);

  // Restore primary admin and remove temporary test admin
  await User.updateOne({ _id: adminId }, { role: 'ADMIN', isActive: true, status: 'ACTIVE' });
  await User.deleteOne({ _id: admin2Id });

  server.close();

  // 6. Rate-limiter checks on a fresh Express app instance
  const rlServer = createApp().listen(0);
  const rlBase = `http://127.0.0.1:${rlServer.address().port}`;
  const rlCall = makeClient(rlBase);

  // Exact route mounts count each auth/OTP/status request once against authLimiter (25/15m)
  const authStatuses = [];
  for (let i = 0; i < 8; i += 1) {
    authStatuses.push((await rlCall('/api/auth/register/verify-otp', { method: 'POST', body: {} })).status);
    authStatuses.push((await rlCall('/api/auth/register/resend-otp', { method: 'POST', body: {} })).status);
    authStatuses.push((await rlCall('/api/auth/register/status/REG-2026-00000000')).status);
  }
  authStatuses.push((await rlCall('/api/auth/login', { method: 'POST', body: {} })).status); // 25th
  const auth26 = await rlCall('/api/auth/login', { method: 'POST', body: {} });           // 26th -> 429
  check(
    'authLimiter allows 25 requests without prefix overlap and returns 429 on 26th',
    authStatuses.every((s) => s !== 429) && auth26.status === 429
  );

  // publicLimiter (90/15m) covers verification and public AI endpoints
  const publicStatuses = [];
  for (let i = 0; i < 90; i += 1) {
    publicStatuses.push((await rlCall('/api/public/verify-file', { method: 'POST' })).status);
  }
  const public91 = await rlCall('/api/ai/assistant', { method: 'POST', body: { question: 'hi' } });
  check(
    'publicLimiter allows 90 verification/assistant requests and returns 429 on 91st',
    publicStatuses.every((s) => s === 400) && public91.status === 429
  );

  rlServer.close();
  await stopDB();

  // 7. CSV formula injection sanitization checks
  const csvPayloads = [
    ['=CMD()', "'=CMD()"],
    ['+1+1', "'+1+1"],
    ['-2+2', "'-2+2"],
    ['@SUM(1,2)', "'@SUM(1,2)"],
    ['  =1+1', "'  =1+1"],
    ['\t=1+1', "'\t=1+1"],
    ['\r=1+1', "'\r'=1+1"],
    ['\n=1+1', "'\n'=1+1"],
    ['safe\n=CMD()', "safe\n'=CMD()"],
    ['safe\r\n  +1+1', "safe\r\n'  +1+1"],
    ['safe\n\t@SUM(A1)', "safe\n'\t@SUM(A1)"],
    ['2026-12-08T11:00:00Z', '2026-12-08T11:00:00Z']
  ];
  const csvOk = csvPayloads.every(([input, expected]) => sanitizeCsvCell(input) === expected);
  const csvOutput = buildCsv([['Header', 'Payload'], ['safe', 'safe\n=CMD()']]);
  check(
    'CSV formula sanitizer neutralizes triggers, whitespace, tabs, CR/LF, and multiline lines',
    csvOk && csvOutput.includes('"safe\n\'=CMD()"')
  );

  // 8. Production bundle demo credential gating
  const assetsDir = path.join(env.webDist, 'assets');
  const jsFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js')) : [];
  const bundleText = jsFiles.map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8')).join('\n');
  const demoLeaked = /Student@123|Hod@12345|Admin@12345/.test(bundleText);
  check(
    'production Vite bundle excludes demo credentials when VITE_SHOW_DEMO is unset',
    jsFiles.length > 0 && !demoLeaked,
    jsFiles.length ? `${jsFiles.length} bundle(s) scanned` : 'web/dist/assets missing'
  );

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} security checks passed`);
  process.exit(failed.length ? 1 : 0);
};

run().catch((err) => {
  console.error('SECURITY TEST RUN FAILED', err);
  process.exit(1);
});
