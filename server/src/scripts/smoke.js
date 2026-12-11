// End-to-end smoke test: boots the API on an ephemeral port against an
// in-memory database and walks the full lifecycle with real HTTP calls.
// Run: node src/scripts/smoke.js
import crypto from 'node:crypto';
import env from '../config/env.js';
import { connectDB, stopDB } from '../config/db.js';
import { createApp } from '../app.js';
import { seedData } from '../seed.js';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

const minimalPdf = () => Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');

const run = async () => {
  if (!env.jwtSecret) env.jwtSecret = crypto.randomBytes(32).toString('hex');
  await connectDB();
  await seedData({ quiet: true });
  const app = createApp();
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;

  const client = (cookie = '') => async (path, { method = 'GET', body, form } = {}) => {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: form || (body ? JSON.stringify(body) : undefined)
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, body: json, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };

  const call = client();
  const signIn = async (identifier, password) => {
    const res = await call('/api/auth/login', { method: 'POST', body: { identifier, password } });
    return { ...res, api: client(res.cookie) };
  };

  // health
  const health = await call('/api/health');
  check('health endpoint', health.status === 200 && health.body.status === 'UP');

  // login as seeded mixed-year CSV student
  const studentLogin = await signIn('gauri.dilip.sutar.0031', 'Student@123');
  check('student login', studentLogin.status === 200 && studentLogin.body.user?.role === 'STUDENT', `status ${studentLogin.status}`);
  const callAs = studentLogin.api;

  // bad login
  const bad = await call('/api/auth/login', { method: 'POST', body: { identifier: 'gauri.dilip.sutar.0031', password: 'wrong' } });
  check('wrong password rejected', bad.status === 401);

  // public document types, official departments & seeded demo certificate
  const types = await call('/api/public/document-types');
  check('four document types seeded', types.status === 200 && types.body.length === 4, `${types.body?.length} types`);

  const depts = await call('/api/auth/departments');
  const expectedDepts = ['Civil Engineering', 'Mechanical Engineering', 'Computer Engineering', 'Medical Electronics', 'Polymer Technology'];
  check(
    'five official GP Miraj departments configured',
    depts.status === 200 && Array.isArray(depts.body) && depts.body.length === 5 && expectedDepts.every((d) => depts.body.includes(d)),
    Array.isArray(depts.body) ? depts.body.join(', ') : `status ${depts.status}`
  );

  const demoNo = `CHAR/${new Date().getFullYear()}/0001`;
  const seededVerify = await call(`/api/public/verify/${encodeURIComponent(demoNo)}`);
  check('seeded demo certificate verifies as VALID', seededVerify.status === 200 && seededVerify.body.status === 'VALID' && seededVerify.body.chainVerified === true, demoNo);

  // student creates an application
  const created = await callAs('/api/student/applications', { method: 'POST', body: { documentTypeCode: 'character', formData: { periodFrom: '2024-07-01', conduct: 'Good' } } });
  check('application created as draft', created.status === 201 && created.body.application?.status === 'DRAFT', created.body?.message || '');
  const appId = created.body?.application?._id;

  // edit saved draft before submitting
  const edited = await callAs(`/api/student/applications/${appId}`, {
    method: 'PATCH',
    body: { formData: { periodFrom: '2024-06-15', conduct: 'Excellent' } }
  });
  const loadedDraft = await callAs(`/api/student/applications/${appId}`);
  check(
    'draft application can be edited and reloaded before submit',
    edited.status === 200 &&
      loadedDraft.status === 200 &&
      loadedDraft.body.application?.status === 'DRAFT' &&
      loadedDraft.body.application?.formData?.conduct === 'Excellent'
  );

  // upload attachment
  const form = new FormData();
  form.append('requirementKey', 'id-proof');
  form.append('file', new Blob([minimalPdf()], { type: 'application/pdf' }), 'id-card.pdf');
  const upload = await callAs(`/api/student/applications/${appId}/attachments`, { method: 'POST', form });
  check('attachment uploaded and hashed', upload.status === 201 && Boolean(upload.body.attachment?.sha256), upload.body.message || '');

  // reject a fake file type
  const badForm = new FormData();
  badForm.append('requirementKey', 'id-proof');
  badForm.append('file', new Blob([Buffer.from('MZ fake exe')], { type: 'application/pdf' }), 'virus.pdf');
  const badUpload = await callAs(`/api/student/applications/${appId}/attachments`, { method: 'POST', form: badForm });
  check('renamed non-PDF rejected by magic bytes', badUpload.status === 400);

  // submit
  const submit = await callAs(`/api/student/applications/${appId}/submit`, { method: 'POST' });
  check('application submitted', submit.status === 200 && submit.body.application?.status === 'PENDING', submit.body?.message || '');
  check('AI risk score attached on submit', typeof submit.body?.application?.ai?.score === 'number', `score ${submit.body?.application?.ai?.score}, level ${submit.body?.application?.ai?.level}`);

  // HOD queue
  const { api: callHod } = await signIn('hod_comp', 'Hod@12345');
  const queue = await callHod('/api/staff/queue');
  check('HOD sees the queue', queue.status === 200 && Array.isArray(queue.body) && queue.body.length >= 1, `${queue.body.length} pending`);

  // approve
  const approve = await callHod(`/api/staff/applications/${appId}/approve`, { method: 'POST', body: { remarks: 'Verified against records' } });
  check('HOD approves and document is issued', approve.status === 200 && Boolean(approve.body.issued?.documentNumber), approve.body.message || '');
  const token = approve.body.issued?.verificationToken;
  check('document has hash and signature', Boolean(approve.body.issued?.documentHash) && Boolean(approve.body.issued?.digitalSignature));

  // public verify
  const verify = await call(`/api/public/verify/${token}`);
  check('public verify returns VALID', verify.status === 200 && verify.body.status === 'VALID' && verify.body.valid === true, `status ${verify.body?.status}`);
  check('public verify confirms integrity and signature', verify.body.integrityVerified === true && verify.body.signatureVerified === true);

  // verify by printed number
  const byNumber = await call(`/api/public/verify/${encodeURIComponent(approve.body.issued.documentNumber)}`);
  check('verify by document number works', byNumber.status === 200 && byNumber.body.status === 'VALID');

  // tamper with the stored snapshot
  const { default: IssuedDocument } = await import('../models/IssuedDocument.js');
  const doc = await IssuedDocument.findById(approve.body.issued._id);
  doc.snapshot.student.fullName = 'Someone Else';
  doc.markModified('snapshot');
  await doc.save();
  const tampered = await call(`/api/public/verify/${token}`);
  check('edited record fails integrity check', tampered.body.status === 'TAMPERED' && tampered.body.valid === false, `status ${tampered.body?.status}`);

  // restore, then revoke
  const { hashPayload } = await import('../services/crypto.js');
  doc.snapshot.student.fullName = approve.body.issued.snapshot.student.fullName;
  doc.markModified('snapshot');
  doc.documentHash = hashPayload(doc.snapshot);
  await doc.save();

  const shortRevoke = await callHod(`/api/staff/documents/${doc._id}/revoke`, { method: 'POST', body: { reason: 'short' } });
  check('short revocation reason rejected', shortRevoke.status === 422 || shortRevoke.status === 400);

  const revoke = await callHod(`/api/staff/documents/${doc._id}/revoke`, { method: 'POST', body: { reason: 'Issued against the wrong academic year' } });
  check('HOD revokes the document', revoke.status === 200);

  const afterRevoke = await call(`/api/public/verify/${token}`);
  check('public verify reports REVOKED', afterRevoke.body.status === 'REVOKED' && Boolean(afterRevoke.body.revocationReason), `status ${afterRevoke.body?.status}`);

  // PDF download
  const pdf = await fetch(`${base}/api/student/documents/${doc._id}/download`, { headers: { Cookie: studentLogin.cookie } });
  const pdfBytes = Buffer.from(await pdf.arrayBuffer());
  check('issued PDF downloads', pdf.status === 200 && pdfBytes.subarray(0, 4).toString() === '%PDF', `${pdfBytes.length} bytes`);

  // RBAC
  const studentOnAdmin = await callAs('/api/admin/users');
  check('student blocked from admin routes', studentOnAdmin.status === 403);

  const adminLogin = await signIn('admin', 'Admin@12345');
  const callAdmin = adminLogin.api;
  const audit = await callAdmin('/api/admin/audit?limit=5');
  check('audit trail records actions', audit.status === 200 && audit.body.total >= 3, `${audit.body.total} entries`);

  const analytics = await callAdmin('/api/admin/analytics');
  check('analytics endpoint returns totals', analytics.status === 200 && typeof analytics.body.totals?.issued === 'number');

  const transparency = await call('/api/public/transparency');
  check('transparency ledger includes hashes', transparency.status === 200 && transparency.body.entries?.length >= 1 && Boolean(transparency.body.entries[0]?.documentHash));

  const samplePdfRes = await fetch(`${base}/api/admin/document-types/preview`, {
    method: 'POST',
    headers: { Cookie: adminLogin.cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'test', name: 'Sample Doc', includePhoto: true })
  });
  const sampleBytes = Buffer.from(await samplePdfRes.arrayBuffer());
  check('admin sample PDF preview renders', samplePdfRes.status === 200 && sampleBytes.subarray(0, 4).toString() === '%PDF');

  const aiStatus = await call('/api/ai/status');
  check('AI status endpoint', aiStatus.status === 200 && aiStatus.body.local?.riskScoring === true);

  const hodAccounts = [
    ['hod_civil', 'Civil Engineering'],
    ['hod_mech', 'Mechanical Engineering'],
    ['hod_comp', 'Computer Engineering'],
    ['hod_med', 'Medical Electronics'],
    ['hod_poly', 'Polymer Technology']
  ];
  const hodChecks = await Promise.all(
    hodAccounts.map(async ([username, dept]) => {
      const res = await signIn(username, 'Hod@12345');
      if (res.status !== 200 || res.body.user?.department !== dept) return false;
      const [regs, students] = await Promise.all([
        res.api('/api/staff/registrations?status=APPROVED'),
        res.api('/api/staff/students')
      ]);
      const regsOk =
        regs.status === 200 &&
        Array.isArray(regs.body?.items) &&
        regs.body.items.length >= 10 &&
        regs.body.items.every((item) => item.department === dept && item.status === 'APPROVED');
      const list = Array.isArray(students.body) ? students.body : [];
      const deptStudents = list.filter((s) => s.department === dept && s.user?.isActive);
      const y1 = deptStudents.filter((s) => s.yearOfStudy === 'First Year' && s.enrollmentNo.startsWith('26')).length;
      const y2 = deptStudents.filter((s) => s.yearOfStudy === 'Second Year' && s.enrollmentNo.startsWith('25')).length;
      const y3 = deptStudents.filter((s) => s.yearOfStudy === 'Third Year' && s.enrollmentNo.startsWith('24')).length;
      return regsOk && students.status === 200 && list.length === deptStudents.length && y1 >= 3 && y2 >= 3 && y3 >= 4;
    })
  );
  check('all five department HODs sign in and see mixed Y1/Y2/Y3 approved CSV students', hodChecks.every(Boolean));

  server.close();
  await stopDB();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
};

run().catch((err) => {
  console.error('SMOKE RUN FAILED', err);
  process.exit(1);
});
