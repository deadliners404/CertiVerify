const express = require('/scratch/work/certiverify/server/node_modules/express');
const path = require('path');
const app = express();

const ROLE = (process.env.AS || 'hod').toUpperCase();
const user = {
  STUDENT: { id: 'u2', username: 'sairaj', email: 's@gpm.in', role: 'STUDENT', department: 'Computer Engineering', isActive: true },
  HOD: { id: 'u1', username: 'hod.cse', email: 'hod@gpm.in', role: 'HOD', department: 'Computer Engineering', isActive: true },
  ADMIN: { id: 'u3', username: 'admin', email: 'a@gpm.in', role: 'ADMIN', department: 'Administration', isActive: true }
}[ROLE] || { id: 'u1', username: 'hod.cse', role: 'HOD', department: 'Computer Engineering', isActive: true };

const application = {
  _id: '64b000000000000000000002', applicationNo: 'APP-2026-0001', student: 'u2',
  documentType: 'dt1', documentTypeCode: 'bonafide', documentTypeName: 'Bonafide Certificate',
  profileSnapshot: { fullName: 'Sairaj Ghadage', enrollmentNo: '2103040', department: 'Computer Engineering', yearOfStudy: 'Third Year', academicYear: '2026-2027', contactNo: '9000000000' },
  formData: { purpose: 'MahaDBT Scholarship' }, status: 'PENDING', submittedAt: '2026-12-03T10:00:00.000Z', remarks: '',
  timeline: [
    { status: 'DRAFT', at: '2026-12-03T09:50:00.000Z', by: 'sairaj', note: 'Application started' },
    { status: 'PENDING', at: '2026-12-03T10:00:00.000Z', by: 'sairaj', note: 'Submitted for review' }
  ],
  ai: {
    score: 25, level: 'MEDIUM',
    reasons: [{ code: 'OCR_MISMATCH', label: 'Text read from the document does not match the declared details', weight: 25, detail: 'Mismatched fields: name.' }],
    ocr: { available: true, confidence: 88, extracted: { name: 'Sairaj Ghadage', enrollmentNo: '2103040' }, matches: { name: false, enrollmentNo: true }, mismatches: 1 },
    duplicates: { checked: 1, crossStudent: [], sameStudent: [] },
    tamper: { available: true, score: 0, cues: ['No obvious manipulation cues found.'] },
    cloud: { used: false, reason: 'Cloud AI disabled.' }
  }
};

const documentType = {
  _id: 'dt1', code: 'bonafide', name: 'Bonafide Certificate', category: 'ACADEMIC', description: 'Proof of enrolment.',
  processingDays: 2, validityDays: 180, isActive: true, order: 1,
  formFields: [{ key: 'purpose', label: 'Purpose', type: 'select', required: true, options: ['MahaDBT Scholarship', 'Bus pass'] }],
  requirements: [{ key: 'id-proof', label: 'Student ID card', required: true, accept: ['pdf', 'jpg', 'png'] }],
  template: { title: 'Bonafide Certificate', bodyParagraphs: ['Certifies {{fullName}}.'], signatoryRole: 'Principal' }
};

const issued = {
  _id: 'doc1', documentNumber: 'BONA/2026/0001', verificationToken: 'tok123', issueDate: '2026-12-03T10:05:00.000Z',
  isValid: true, signatureAlgorithm: 'RSA-SHA256', signingKeyFingerprint: 'a'.repeat(32), documentHash: 'b'.repeat(64),
  application: { applicationNo: 'APP-2026-0001', profileSnapshot: application.profileSnapshot, student: 'u2' }
};

app.use(express.json());

// 1x1 png for registration photos
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const registration = {
  _id: 'reg1', token: 'REG-2026-A1B2C3D4', username: 'newstudent', email: 'new@gpm.in', phone: '9876543210',
  fullName: 'Ananya Patil', enrollmentNo: '2205012', department: 'Computer Engineering',
  yearOfStudy: 'Second Year', academicYear: '2026-2027', status: 'PENDING_APPROVAL',
  submittedAt: '2026-12-03T11:00:00.000Z', createdAt: '2026-12-03T10:55:00.000Z', remarks: ''
};
const json = (v) => (req, res) => res.json(v);

app.get('/api/auth/me', (req, res) => {
  if ((process.env.AS || '').toLowerCase() === 'guest') return res.status(401).json({ message: 'Not signed in.' });
  return res.json({ user, profile: ROLE === 'STUDENT' ? { ...application.profileSnapshot, academicYear: '2026-2027', createdAt: '2026-07-01' } : null });
});

app.get('/api/public/document-types', json([documentType, { ...documentType, _id: 'dt2', code: 'character', name: 'Character Certificate' }]));
app.get('/api/public/stats', json({ issued: 12, pending: 3, types: 4 }));
app.get('/api/public/verify/:id', json({ valid: true, status: 'VALID', message: 'This document is authentic.', documentNumber: 'BONA/2026/0001', documentTypeName: 'Bonafide Certificate', issueDate: '2026-12-03T10:05:00.000Z', expiresAt: null, integrityVerified: true, signatureVerified: true, pdfSigned: true, pdfSha256: 'c'.repeat(64), chainIndex: 7, chainVerified: true, documentHash: 'b'.repeat(64), signingKeyFingerprint: 'a'.repeat(32), student: application.profileSnapshot }));
app.post('/api/public/verify-file', (req, res) => res.json({ matched: false, fileSha256: 'x'.repeat(64), message: 'This exact file is not in the register.' }));
app.get('/api/ai/explain/:id', json({ headline: 'This document is genuine', paragraphs: ['The record is intact and the signature matches.'], advice: 'You can accept this document.', source: 'local', checks: [{ label: 'Record found', ok: true, detail: 'BONA/2026/0001' }, { label: 'Integrity digest', ok: true, detail: 'bbbb…' }] }));
app.get('/api/ai/summary/:id', json({ summary: 'Sairaj Ghadage applied for a Bonafide Certificate for a scholarship. One file uploaded; the name read from the document does not match the record.', source: 'local', recommendation: { action: 'REVIEW', label: 'Needs a closer look', why: 'A hard signal fired.' }, suggestedRemarks: 'The uploaded document does not match the declared name.', checklist: [{ label: 'Student record complete', ok: true }, { label: 'Required files present', ok: true }, { label: 'No duplicate', ok: true }, { label: 'Text matches', ok: false }, { label: 'No manipulation cues', ok: true }] }));
app.post('/api/ai/assistant', json({ answer: 'For **Bonafide Certificate** you need:\n• Student ID card (required)\n\nFiles must be PDF, JPG or PNG under 4 MB.', source: 'local', topic: 'requirements', suggestions: ['How do I apply?', 'How long does it take?'] }));
app.get('/api/ai/status', json({ local: { riskScoring: true }, cloud: { enabled: false } }));
app.get('/api/staff/queue', json([application]));
app.get('/api/staff/applications/:id', json({ application, documentType, attachments: [], issued: null, profile: null }));
app.get('/api/staff/documents', json([issued]));
app.get('/api/staff/registrations', json({ items: [registration], pending: 1 }));
app.get('/api/staff/registrations/:id/photo', (req, res) => { res.setHeader('Content-Type', 'image/png'); res.send(PNG); });
app.get('/api/auth/register/status/:token', json({ ...registration, canSignIn: false, decidedAt: null, decidedByName: null, remarks: '' }));
app.get('/api/staff/students', json([{ _id: 's1', fullName: 'Sairaj Ghadage', enrollmentNo: '2103040', department: 'Computer Engineering', yearOfStudy: 'Third Year', user: { isActive: true } }]));
app.get('/api/student/applications', json([application]));
app.get('/api/student/applications/:id', json({ application, documentType, attachments: [], issued: null }));
app.get('/api/admin/users', json([{ id: 'u1', username: 'hod.cse', email: 'h@gpm.in', role: 'HOD', department: 'Computer Engineering', isActive: true }]));
app.get('/api/admin/document-types', json([documentType]));
app.get('/api/admin/audit', json({ page: 1, limit: 20, total: 1, totalPages: 1, items: [{ _id: 'a1', action: 'APPLICATION_APPROVED', actorLabel: 'hod.cse (HOD)', targetLabel: 'BONA/2026/0001', targetType: 'IssuedDocument', ip: '127.0.0.1', createdAt: '2026-12-03T10:05:00.000Z' }] }));
app.get('/api/admin/analytics', json({ totals: { users: 5, students: 3, staff: 2, applications: 6, issued: 4, revoked: 1, avgDecisionHours: 3.2, approvalRate: 66.7 }, byStatus: { PENDING: 2, APPROVED: 4 }, byType: { 'Bonafide Certificate': 4, 'Character Certificate': 2 }, byDepartment: { 'Computer Engineering': 5 }, byRisk: { LOW: 4, MEDIUM: 2 }, monthly: { '2026-11': 2, '2026-12': 4 }, system: { keyFingerprint: 'a'.repeat(32), algorithm: 'RSA-SHA256', institution: 'GPM' } }));

app.use(express.static(path.join(__dirname, 'dist')));
app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(__dirname, 'dist', 'index.html')));
app.listen(4000, () => console.log('mock on 4000 as ' + ROLE));
