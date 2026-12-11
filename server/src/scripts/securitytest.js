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
import StudentProfile from '../models/StudentProfile.js';
import Application from '../models/Application.js';
import DocumentType from '../models/DocumentType.js';
import IssuedDocument from '../models/IssuedDocument.js';
import AuditLog from '../models/AuditLog.js';
import { sanitizeCsvCell, buildCsv } from '../../../web/src/utils/csv.js';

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
  const hodLogin = await signIn('hod_comp', 'Hod@12345');
  const studentLogin = await signIn('gauri.dilip.sutar.0031', 'Student@123');
  const adminApi = adminLogin.api;
  const adminId = adminLogin.body.user.id;

  // 1. Malformed ObjectIds -> 400
  const badUserPatch = await adminApi('/api/admin/users/not-a-valid-id', { method: 'PATCH', body: { isActive: false } });
  const badUserDel = await adminApi('/api/admin/users/not-a-valid-id', { method: 'DELETE' });
  const badDocTypePatch = await adminApi('/api/admin/document-types/not-a-valid-id', { method: 'PATCH', body: { name: 'X' } });
  const badDocTypeDel = await adminApi('/api/admin/document-types/not-a-valid-id', { method: 'DELETE' });
  const badStaffApprove = await hodLogin.api('/api/staff/applications/not-a-valid-id/approve', { method: 'POST', body: {} });
  const badStudentDl = await studentLogin.api('/api/student/documents/not-a-valid-id/download');
  const badAiSummary = await hodLogin.api('/api/ai/summary/not-a-valid-id');
  check(
    'malformed ObjectIds return 400 across admin/staff/student/ai routes',
    [badUserPatch, badUserDel, badDocTypePatch, badDocTypeDel, badStaffApprove, badStudentDl, badAiSummary].every((r) => r.status === 400)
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
  const removedDept = await adminApi('/api/admin/users', {
    method: 'POST',
    body: { username: 'baddept3', email: 'baddept3@gpmiraj.ac.in', password: 'Password@123', role: 'HOD', department: 'Electrical Engineering' }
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
    emptyDept.status === 422 && invalidDept.status === 422 && removedDept.status === 422 && studentAdminDept.status === 422 && patchBadDept.status === 422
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

  // Permanent user delete safeguards, cascade cleanup & AI-automated revocation
  const selfDelete = await adminApi(`/api/admin/users/${adminId}`, { method: 'DELETE' });
  const tempUserName = `sec_del_${crypto.randomBytes(3).toString('hex')}`;
  const tempRes = await adminApi('/api/admin/users', {
    method: 'POST',
    body: {
      username: tempUserName,
      email: `${tempUserName}@gpmiraj.ac.in`,
      password: 'Password@123',
      role: 'STUDENT',
      department: 'Computer Engineering',
      enrollmentNo: `SECDEL${crypto.randomBytes(2).toString('hex').toUpperCase()}`
    }
  });
  const tempId = tempRes.body?.user?.id;
  const docType = await DocumentType.findOne();
  let tempApp = null;
  if (tempId && docType) {
    tempApp = await Application.create({
      applicationNo: `APP-SECDEL-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      student: tempId,
      documentType: docType._id,
      documentTypeCode: docType.code,
      documentTypeName: docType.name,
      status: 'DRAFT'
    });
  }
  const nonAdminDel = tempId ? await hodLogin.api(`/api/admin/users/${tempId}`, { method: 'DELETE' }) : { status: 0 };
  const deactivateTemp = tempId
    ? await adminApi(`/api/admin/users/${tempId}`, { method: 'PATCH', body: { isActive: false } })
    : { status: 0 };
  const delEligible = tempId ? await adminApi(`/api/admin/users/${tempId}`, { method: 'DELETE' }) : { status: 0 };
  const goneUser = tempId ? await User.findById(tempId) : null;
  const goneProfile = tempId ? await StudentProfile.findOne({ user: tempId }) : null;
  const goneApp = tempApp ? await Application.findById(tempApp._id) : null;
  const deleteAudit = tempId ? await AuditLog.findOne({ action: 'USER_DELETED', targetId: tempId }) : null;

  // Create a disposable student, issue a real certificate, then delete the user -> must auto-revoke, not delete cert
  const revUserName = `sec_rev_${crypto.randomBytes(3).toString('hex')}`;
  const revUserRes = await adminApi('/api/admin/users', {
    method: 'POST',
    body: {
      username: revUserName,
      email: `${revUserName}@gpmiraj.ac.in`,
      password: 'Password@123',
      role: 'STUDENT',
      department: 'Computer Engineering',
      fullName: 'Automated Revoke Test',
      enrollmentNo: `SECREV${crypto.randomBytes(2).toString('hex').toUpperCase()}`
    }
  });
  const revUserId = revUserRes.body?.user?.id;
  const revLogin = revUserId ? await signIn(revUserName, 'Password@123') : null;
  const revDraft = revLogin && docType
    ? await revLogin.api('/api/student/applications', {
        method: 'POST',
        body: { documentTypeCode: docType.code, formData: { periodFrom: '2025-07-01', conduct: 'Good', purpose: 'Scholarship' } }
      })
    : null;
  const revAppId = revDraft?.body?.application?._id;
  if (revLogin && revAppId) {
    await Application.updateOne({ _id: revAppId }, { status: 'PENDING', submittedAt: new Date() });
  }
  const approvedRev = revAppId
    ? await hodLogin.api(`/api/staff/applications/${revAppId}/approve`, { method: 'POST', body: { remarks: 'Issued for test' } })
    : null;
  const issuedDocNo = approvedRev?.body?.issued?.documentNumber;
  const impactRes = revUserId ? await adminApi(`/api/admin/users/${revUserId}/deletion-impact`) : { status: 0 };
  const delWithCert = revUserId ? await adminApi(`/api/admin/users/${revUserId}`, { method: 'DELETE' }) : { status: 0 };
  const preservedDoc = issuedDocNo ? await IssuedDocument.findOne({ documentNumber: issuedDocNo }) : null;
  const verifyRevoked = issuedDocNo
    ? await call(`/api/public/verify/${encodeURIComponent(issuedDocNo)}`)
    : { status: 0 };
  const goneRevUser = revUserId ? await User.findById(revUserId) : null;
  const revokeAudit = preservedDoc
    ? await AuditLog.findOne({ action: 'DOCUMENT_REVOKED', targetId: preservedDoc._id })
    : null;

  check(
    'permanent user deletion enforces guards, cleans up unissued data, and auto-revokes issued certificates',
    Boolean(tempId && tempApp && revUserId && issuedDocNo) &&
      selfDelete.status === 400 &&
      nonAdminDel.status === 403 &&
      deactivateTemp.status === 200 &&
      delEligible.status === 200 &&
      !goneUser &&
      !goneProfile &&
      !goneApp &&
      Boolean(deleteAudit) &&
      impactRes.status === 200 &&
      impactRes.body?.activeIssuedCount === 1 &&
      delWithCert.status === 200 &&
      delWithCert.body?.autoRevokedCount === 1 &&
      !goneRevUser &&
      Boolean(preservedDoc && preservedDoc.isValid === false && preservedDoc.revocationReason) &&
      verifyRevoked.status === 200 &&
      verifyRevoked.body?.status === 'REVOKED' &&
      verifyRevoked.body?.chainVerified !== false &&
      Boolean(revokeAudit)
  );

  // Profile edit & photo upload/serve/delete checks
  const unauthPhoto = await call('/api/auth/profile/photo');
  const fakePngForm = new FormData();
  fakePngForm.append('photo', new Blob(['not-an-image'], { type: 'image/png' }), 'fake.png');
  const fakePhotoRes = await fetch(`${base}/api/auth/profile/photo`, {
    method: 'POST',
    headers: { Cookie: studentLogin.cookie },
    body: fakePngForm
  });
  const validPngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const goodPngForm = new FormData();
  goodPngForm.append('photo', new Blob([validPngBytes], { type: 'image/png' }), 'avatar.png');
  const goodPhotoRes = await fetch(`${base}/api/auth/profile/photo`, {
    method: 'POST',
    headers: { Cookie: studentLogin.cookie },
    body: goodPngForm
  });
  const goodPhotoJson = await goodPhotoRes.json();
  const servedPhoto = await fetch(`${base}/api/auth/profile/photo`, { headers: { Cookie: studentLogin.cookie } });
  const editProfileRes = await studentLogin.api('/api/auth/profile', {
    method: 'PUT',
    body: {
      fullName: 'Gauri Updated',
      contactNo: '9876543210',
      role: 'ADMIN',
      department: 'Administration'
    }
  });
  const delPhotoRes = await studentLogin.api('/api/auth/profile/photo', { method: 'DELETE' });
  const missingPhotoAfterDel = await studentLogin.api('/api/auth/profile/photo');
  // Restore seeded student details so downstream E2E smoke test stays unchanged.
  await studentLogin.api('/api/auth/profile', {
    method: 'PUT',
    body: { fullName: 'Gauri Dilip Sutar', contactNo: '9000000381' }
  });
  check(
    'profile editing and photo upload validate magic bytes, block role tampering, and serve/remove cleanly',
    unauthPhoto.status === 401 &&
      fakePhotoRes.status === 400 &&
      goodPhotoRes.status === 200 &&
      goodPhotoJson.user?.hasPhoto === true &&
      servedPhoto.status === 200 &&
      servedPhoto.headers.get('content-type') === 'image/png' &&
      editProfileRes.status === 200 &&
      editProfileRes.body?.user?.role === 'STUDENT' &&
      editProfileRes.body?.user?.department === 'Computer Engineering' &&
      editProfileRes.body?.user?.fullName === 'Gauri Updated' &&
      delPhotoRes.status === 200 &&
      delPhotoRes.body?.user?.hasPhoto === false &&
      missingPhotoAfterDel.status === 404
  );

  // ML learning endpoint RBAC checks
  const unauthMlStatus = await call('/api/ai/ml/status');
  const studentMlStatus = await studentLogin.api('/api/ai/ml/status');
  const hodMlStatus = await hodLogin.api('/api/ai/ml/status');
  const hodMlRetrain = await hodLogin.api('/api/ai/ml/retrain', { method: 'POST' });
  const badMlFeedback = await hodLogin.api('/api/ai/ml/feedback', {
    method: 'POST',
    body: { applicationId: 'not-an-id', label: 1 }
  });
  check(
    'ML learning endpoints enforce role-based access and validate feedback ObjectIds',
    unauthMlStatus.status === 401 &&
      studentMlStatus.status === 403 &&
      hodMlStatus.status === 200 &&
      hodMlRetrain.status === 403 &&
      badMlFeedback.status === 400
  );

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
