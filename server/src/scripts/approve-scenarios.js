// Scenario checks for the approve endpoint: department mismatch, retry, rejected app.
process.env.NODE_ENV = 'test';
const { default: env } = await import('../config/env.js');
const { default: User } = await import('../models/User.js');
const { default: Application } = await import('../models/Application.js');
const { default: DocumentType } = await import('../models/DocumentType.js');
const { default: IssuedDocument } = await import('../models/IssuedDocument.js');
const { default: AuditLog } = await import('../models/AuditLog.js');
const { default: Attachment } = await import('../models/Attachment.js');
const { default: StudentProfile } = await import('../models/StudentProfile.js');
const jwt = (await import('jsonwebtoken')).default;
const { createApp } = await import('../app.js');

let currentUser;
const query = (value) => ({ then: (res) => Promise.resolve(value).then(res), select: async () => value });
User.findById = () => query(currentUser);
AuditLog.create = async () => ({});
Attachment.find = () => ({ select: async () => [] });
StudentProfile.findOne = async () => ({ fullName: 'Sairaj' });
IssuedDocument.countDocuments = async () => 0;
IssuedDocument.prototype.save = async function () { this._id = 'doc1'; return this; };

const baseApp = {
  _id: '64b000000000000000000002', applicationNo: 'APP-2026-0001', student: '64b000000000000000000003',
  documentType: '64b000000000000000000004', documentTypeCode: 'bonafide', documentTypeName: 'Bonafide Certificate',
  profileSnapshot: { fullName: 'Sairaj Ghadage', enrollmentNo: '2103040', department: 'Computer Engineering', yearOfStudy: 'Third Year', academicYear: '2026-2027' },
  formData: { purpose: 'MahaDBT' }, status: 'PENDING', timeline: [], remarks: '', async save() { return this; }
};
const docType = {
  _id: '64b000000000000000000004', code: 'bonafide', name: 'Bonafide Certificate', validityDays: 180,
  formFields: [], template: { title: 'Bonafide', bodyParagraphs: ['Certifies {{fullName}}.'], signatoryRole: 'Principal' }
};
DocumentType.findById = async () => docType;

let appState = { ...baseApp };
let existingDoc = null;
Application.findById = async () => appState;
IssuedDocument.findOne = async () => existingDoc;

const app = createApp();
const server = app.listen(0);
const port = server.address().port;

const approve = async (user) => {
  currentUser = user;
  const token = jwt.sign({ sub: user._id, role: user.role }, env.jwtSecret, { expiresIn: '1h' });
  const res = await fetch(`http://127.0.0.1:${port}/api/staff/applications/${appState._id}/approve`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ remarks: 'Verified' })
  });
  return { status: res.status, body: await res.json() };
};

const cse = { _id: '64b000000000000000000001', username: 'hod.cse', role: 'HOD', department: 'Computer Engineering', isActive: true };
const mech = { _id: '64b000000000000000000005', username: 'hod.mech', role: 'HOD', department: 'Mechanical Engineering', isActive: true };

// 1. wrong department
let r = await approve(mech);
console.log(`1) wrong-department HOD      -> ${r.status}  ${r.status === 403 ? 'BLOCKED' : 'UNEXPECTED'}`);
console.log(`   message: ${r.body.message}`);

// 2. right department, casing/spacing differences
currentUser = { ...cse, department: '  computer engineering ' };
r = await approve(currentUser);
console.log(`2) same department, odd case -> ${r.status}  ${r.status === 200 ? 'APPROVED' : 'FAILED: ' + r.body.message}`);

// 3. retry after the document already exists
appState = { ...baseApp, status: 'PENDING', timeline: [] };
existingDoc = { _id: 'doc1', issueDate: new Date(), documentNumber: 'BONA/2026/0001', verificationToken: 'tok' };
r = await approve(cse);
console.log(`3) retry with document issued-> ${r.status}  ${r.status === 200 ? 'RECOVERED' : 'FAILED: ' + r.body.message}  note="${r.body.note || ''}"`);

// 4. rejected application
appState = { ...baseApp, status: 'REJECTED', timeline: [] };
existingDoc = null;
r = await approve(cse);
console.log(`4) rejected application      -> ${r.status}  ${r.status === 400 ? 'BLOCKED' : 'UNEXPECTED'}`);

server.close();
process.exit(0);
