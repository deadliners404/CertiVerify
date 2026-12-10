import mongoose from 'mongoose';
import { z } from 'zod';
import Application from '../models/Application.js';
import Attachment from '../models/Attachment.js';
import DocumentType from '../models/DocumentType.js';
import IssuedDocument from '../models/IssuedDocument.js';
import StudentProfile from '../models/StudentProfile.js';
import User from '../models/User.js';
import RegistrationRequest from '../models/RegistrationRequest.js';
import { nextSequence } from '../models/Counter.js';
import { departmentScope, canAccessDepartment } from '../middleware/auth.js';
import { sendFile } from '../middleware/upload.js';
import { recordAudit, AUDIT } from '../services/audit.js';
import { buildSnapshot, hashPayload, signHash, randomToken, keyFingerprint, sha256 } from '../services/crypto.js';
import { generateDocumentPdf } from '../services/pdf.js';
import { signPdf } from '../services/pdfSignature.js';
import { sendMail } from '../services/email.js';
import {
  documentIssuedEmail,
  documentRejectedEmail,
  registrationApprovedEmail,
  registrationRejectedEmail
} from '../services/emailTemplates.js';
import { recordMlFeedbackSample } from '../services/ai/pythonClient.js';
import env from '../config/env.js';

export const approveRemarksSchema = z.object({ remarks: z.string().max(500).optional() });
export const rejectRemarksSchema = z.object({
  remarks: z.string().min(5, 'Give a reason of at least 5 characters.').max(500),
  mlLabel: z.union([z.literal(0), z.literal(1)]).optional()
});
export const revokeSchema = z.object({ reason: z.string().min(10, 'Give a reason of at least 10 characters.').max(500) });
export const registrationRejectSchema = z.object({ remarks: z.string().min(10, 'Give a reason of at least 10 characters.').max(500) });

const denyDepartment = (res, user, department) =>
  res.status(403).json({
    message: `You are signed in as ${user.username} (${user.department}). This application is for ${department}. Sign in as the HOD of that department, or as an admin.`
  });

const nextDocumentNumber = async (code) => {
  const year = new Date().getFullYear();
  const prefix = code.toUpperCase().slice(0, 4);
  const seq = await nextSequence(`DOC-${prefix}-${year}`, () =>
    IssuedDocument.countDocuments({ documentNumber: new RegExp(`^${prefix}/${year}/`) })
  );
  return `${prefix}/${year}/${String(seq).padStart(4, '0')}`;
};

const syncDecisionToMl = async (task) => {
  await Promise.race([
    task.catch(() => null),
    new Promise((resolve) => setTimeout(resolve, 3500))
  ]);
};

export const listQueue = async (req, res, next) => {
  try {
    const status = ['PENDING', 'APPROVED', 'REJECTED'].includes(req.query.status) ? req.query.status : 'PENDING';
    const items = await Application.find({ ...departmentScope(req.user), status })
      .sort({ submittedAt: 1 })
      .select('applicationNo documentTypeName documentTypeCode profileSnapshot status submittedAt ai.score ai.level')
      .limit(200)
      .lean();
    res.json(items);
  } catch (err) {
    next(err);
  }
};

export const getApplicationDetail = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid application id.' });
    const application = await Application.findById(req.params.id);
    if (!application) return res.status(404).json({ message: 'Application not found.' });
    if (!canAccessDepartment(req.user, application.profileSnapshot?.department)) {
      return denyDepartment(res, req.user, application.profileSnapshot?.department);
    }

    const [documentType, attachments, issued, profile] = await Promise.all([
      DocumentType.findById(application.documentType).lean(),
      Attachment.find({ application: application._id }).select('-data').lean(),
      IssuedDocument.findOne({ application: application._id }).lean(),
      StudentProfile.findOne({ user: application.student }).lean()
    ]);

    return res.json({ application, documentType, attachments, issued, profile });
  } catch (err) {
    return next(err);
  }
};

export const downloadAttachment = async (req, res, next) => {
  try {
    const application = await Application.findById(req.params.id);
    if (!application) return res.status(404).json({ message: 'Application not found.' });
    if (!canAccessDepartment(req.user, application.profileSnapshot?.department)) {
      return denyDepartment(res, req.user, application.profileSnapshot?.department);
    }

    const attachment = await Attachment.findOne({ _id: req.params.attachmentId, application: application._id }).select('+data');
    if (!attachment) return res.status(404).json({ message: 'Attachment not found.' });

    return sendFile(res, { contentType: attachment.contentType, filename: attachment.originalName, data: attachment.data });
  } catch (err) {
    return next(err);
  }
};

export const approveApplication = async (req, res, next) => {
  try {
    const application = await Application.findById(req.params.id);
    if (!application) return res.status(404).json({ message: 'Application not found.' });
    if (!canAccessDepartment(req.user, application.profileSnapshot?.department)) {
      return denyDepartment(res, req.user, application.profileSnapshot?.department);
    }
    if (application.status === 'REJECTED') {
      return res.status(400).json({ message: 'This application was rejected and cannot be approved. Ask the student to apply again.' });
    }

    const existing = await IssuedDocument.findOne({ application: application._id });
    if (existing) {
      if (application.status !== 'APPROVED') {
        application.status = 'APPROVED';
        application.decidedAt = existing.issueDate || new Date();
        application.decidedBy = req.user._id;
        application.decidedByName = `${req.user.username} (${req.user.role})`;
        application.timeline.push({ status: 'APPROVED', by: req.user.username, note: 'Recovered: document already issued' });
        await application.save();
      }
      return res.json({
        application,
        issued: existing,
        note: 'This document had already been issued; the record was repaired.'
      });
    }

    if (application.status !== 'PENDING') {
      return res.status(400).json({ message: `Application is ${application.status}, so it cannot be approved.` });
    }

    const documentType = await DocumentType.findById(application.documentType);
    if (!documentType) return res.status(400).json({ message: 'The document type no longer exists.' });

    const issueDate = new Date();
    const documentNumber = await nextDocumentNumber(documentType.code);
    const issued = new IssuedDocument({
      application: application._id,
      documentNumber,
      verificationToken: randomToken(),
      documentTypeCode: documentType.code,
      documentTypeName: documentType.name,
      issueDate,
      expiresAt: documentType.validityDays > 0 ? new Date(issueDate.getTime() + documentType.validityDays * 86400000) : null,
      isValid: true
    });

    issued.snapshot = buildSnapshot({ application, issued, documentType, approver: req.user });
    issued.documentHash = hashPayload(issued.snapshot);

    let pdfBuffer = null;
    try {
      const profile = documentType.includePhoto
        ? await StudentProfile.findOne({ user: application.student }).select('+photo')
        : null;
      const raw = await generateDocumentPdf({
        application,
        issued,
        documentType,
        photo: profile?.photo || null,
        qrPayload: `${env.publicBaseUrl}/verify/${issued.verificationToken}`
      });
      const result = await signPdf(raw, {
        name: env.institution.name,
        reason: `${documentType.name} approval`,
        location: env.institution.address
      });
      pdfBuffer = result.buffer;
      issued.pdfSigned = result.signed;
      issued.pdfSignedAt = result.signed ? new Date() : null;
      issued.pdfSignError = result.error || null;
    } catch (pdfErr) {
      issued.pdfSignError = pdfErr.message;
      console.error('[approve] pdf generation failed:', pdfErr.message);
    }

    issued.pdfBytes = pdfBuffer;
    issued.pdfSha256 = pdfBuffer ? sha256(pdfBuffer) : null;

    const last = await IssuedDocument.findOne({ chainIndex: { $ne: null } }).sort({ chainIndex: -1 }).select('chainIndex chainHash');
    issued.chainIndex = last ? last.chainIndex + 1 : 1;
    issued.previousChainHash = last?.chainHash || 'GENESIS';
    issued.chainHash = sha256(
      Buffer.from(`${issued.previousChainHash}:${issued.documentHash}:${issued.pdfSha256 || 'no-pdf'}`, 'utf8')
    );
    const signed = signHash(issued.documentHash);
    issued.digitalSignature = signed.signature;
    issued.signatureAlgorithm = signed.algorithm;
    issued.signingKeyFingerprint = signed.keyFingerprint;
    await issued.save();

    application.status = 'APPROVED';
    application.decidedAt = issueDate;
    application.decidedBy = req.user._id;
    application.decidedByName = `${req.user.username} (${req.user.role})`;
    application.remarks = req.body?.remarks || 'Approved';
    application.timeline.push({ status: 'APPROVED', by: req.user.username, note: application.remarks });
    await application.save();

    await recordAudit({
      req,
      action: AUDIT.APPLICATION_APPROVED,
      targetType: 'IssuedDocument',
      targetId: issued._id,
      targetLabel: documentNumber,
      metadata: {
        applicationNo: application.applicationNo,
        student: application.profileSnapshot.fullName,
        department: application.profileSnapshot.department,
        documentHash: issued.documentHash,
        keyFingerprint: issued.signingKeyFingerprint,
        chainIndex: issued.chainIndex,
        chainHash: issued.chainHash
      }
    });

    if (application.ai?.ml?.features) {
      await syncDecisionToMl(
        recordMlFeedbackSample({
          application,
          label: 0,
          source: 'reviewer_approval',
          recordedBy: req.user._id,
          note: application.remarks
        })
      );
    }

    try {
      const pdf = pdfBuffer;
      const owner = await User.findById(application.student).select('email');
      const mail = documentIssuedEmail({
        fullName: application.profileSnapshot.fullName,
        documentTypeName: documentType.name,
        documentNumber,
        department: application.profileSnapshot.department,
        verifyUrl: `${env.publicBaseUrl}/verify/${issued.verificationToken}`
      });
      await sendMail({
        to: owner?.email || '',
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        attachments: pdf ? [{ filename: `${documentNumber.replace(/\//g, '-')}.pdf`, content: pdf }] : []
      });
    } catch (mailErr) {
      console.error('[approve] pdf/mail step failed:', mailErr.message);
    }

    return res.json({ application, issued });
  } catch (err) {
    return next(err);
  }
};

export const rejectApplication = async (req, res, next) => {
  try {
    const application = await Application.findById(req.params.id);
    if (!application) return res.status(404).json({ message: 'Application not found.' });
    if (!canAccessDepartment(req.user, application.profileSnapshot?.department)) {
      return denyDepartment(res, req.user, application.profileSnapshot?.department);
    }
    if (application.status !== 'PENDING') return res.status(400).json({ message: `Application is ${application.status}.` });

    application.status = 'REJECTED';
    application.decidedAt = new Date();
    application.decidedBy = req.user._id;
    application.decidedByName = `${req.user.username} (${req.user.role})`;
    application.remarks = req.validated.body.remarks;
    application.timeline.push({ status: 'REJECTED', by: req.user.username, note: application.remarks });
    await application.save();

    if (application.ai?.ml?.features) {
      const explicitLabel = req.validated.body.mlLabel;
      const fraudCue = /tamper|fake|forged|forge|edited|photoshop|mismatch|duplicate|fraud|invalid/i.test(application.remarks);
      if (explicitLabel === 0 || explicitLabel === 1 || fraudCue) {
        await syncDecisionToMl(
          recordMlFeedbackSample({
            application,
            label: explicitLabel !== undefined ? explicitLabel : 1,
            source: 'reviewer_rejection',
            recordedBy: req.user._id,
            note: application.remarks
          })
        );
      }
    }

    try {
      const owner = await User.findById(application.student).select('email');
      const mail = documentRejectedEmail({
        fullName: application.profileSnapshot.fullName,
        documentTypeName: application.documentTypeName,
        remarks: application.remarks
      });
      await sendMail({ to: owner?.email || '', subject: mail.subject, html: mail.html, text: mail.text });
    } catch (mailErr) {
      console.error('[reject] mail step failed:', mailErr.message);
    }

    await recordAudit({
      req,
      action: AUDIT.APPLICATION_REJECTED,
      targetType: 'Application',
      targetId: application._id,
      targetLabel: application.applicationNo,
      metadata: { remarks: application.remarks, documentType: application.documentTypeCode }
    });

    return res.json({ application });
  } catch (err) {
    return next(err);
  }
};

export const listIssuedDocuments = async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === 'HOD') {
      const appIds = await Application.find(departmentScope(req.user)).distinct('_id');
      filter.application = { $in: appIds };
    }

    const documents = await IssuedDocument.find(filter)
      .sort({ issueDate: -1 })
      .limit(200)
      .populate({ path: 'application', select: 'applicationNo profileSnapshot student' })
      .lean();

    res.json(documents);
  } catch (err) {
    next(err);
  }
};

export const downloadIssuedDocument = async (req, res, next) => {
  try {
    const issued = await IssuedDocument.findById(req.params.id).select('+pdfBytes');
    if (!issued) return res.status(404).json({ message: 'Document not found.' });
    const application = await Application.findById(issued.application);
    if (!application) return res.status(404).json({ message: 'Application not found.' });
    if (!canAccessDepartment(req.user, application.profileSnapshot?.department)) {
      return res.status(403).json({ message: 'This document belongs to another department.' });
    }

    let pdf = issued.pdfBytes;
    if (!pdf) {
      const [documentType, profile] = await Promise.all([
        DocumentType.findById(application.documentType),
        StudentProfile.findOne({ user: application.student }).select('+photo')
      ]);
      pdf = await generateDocumentPdf({
        application,
        issued,
        documentType,
        photo: profile?.photo || null,
        qrPayload: `${env.publicBaseUrl}/verify/${issued.verificationToken}`
      });
    }

    return sendFile(res, {
      contentType: 'application/pdf',
      filename: `${issued.documentNumber.replace(/\//g, '-')}.pdf`,
      data: pdf
    });
  } catch (err) {
    return next(err);
  }
};

export const revokeIssuedDocument = async (req, res, next) => {
  try {
    const issued = await IssuedDocument.findById(req.params.id);
    if (!issued) return res.status(404).json({ message: 'Document not found.' });
    if (!issued.isValid) return res.status(400).json({ message: `Already revoked: ${issued.revocationReason || 'no reason recorded'}.` });

    const application = await Application.findById(issued.application);
    if (application && !canAccessDepartment(req.user, application.profileSnapshot?.department)) {
      return res.status(403).json({ message: 'This document belongs to another department.' });
    }

    issued.isValid = false;
    issued.revokedAt = new Date();
    issued.revokedBy = req.user._id;
    issued.revokedByName = `${req.user.username} (${req.user.role})`;
    issued.revocationReason = req.validated.body.reason;
    await issued.save();

    await recordAudit({
      req,
      action: AUDIT.DOCUMENT_REVOKED,
      targetType: 'IssuedDocument',
      targetId: issued._id,
      targetLabel: issued.documentNumber,
      metadata: { reason: issued.revocationReason, student: issued.snapshot?.student?.fullName || null }
    });

    return res.json({ issued });
  } catch (err) {
    return next(err);
  }
};

export const listStudents = async (req, res, next) => {
  try {
    const students = await StudentProfile.find(departmentScope(req.user, 'department'))
      .populate('user', 'username email isActive role')
      .sort({ enrollmentNo: 1 })
      .lean();
    res.json(students);
  } catch (err) {
    next(err);
  }
};

export const getKeyInfo = (req, res) => {
  res.json({ keyFingerprint: keyFingerprint(), algorithm: 'RSA-SHA256' });
};

export const listRegistrations = async (req, res, next) => {
  try {
    const status = ['PENDING_APPROVAL', 'APPROVED', 'REJECTED'].includes(req.query.status)
      ? req.query.status
      : 'PENDING_APPROVAL';
    const scope = departmentScope(req.user, 'department');

    const [items, pending] = await Promise.all([
      RegistrationRequest.find({ status, ...scope })
        .sort({ submittedAt: 1, createdAt: 1 })
        .select('-passwordHash -photo')
        .lean(),
      RegistrationRequest.countDocuments({ status: 'PENDING_APPROVAL', ...scope })
    ]);

    res.json({ items, pending });
  } catch (err) {
    next(err);
  }
};

export const getRegistrationPhoto = async (req, res, next) => {
  try {
    const request = await RegistrationRequest.findById(req.params.id).select('+photo');
    if (!request || !request.photo) return res.status(404).json({ message: 'No photo on this request.' });
    if (!canAccessDepartment(req.user, request.department)) {
      return res.status(403).json({ message: 'This registration belongs to another department.' });
    }

    res.setHeader('Content-Type', request.photoType || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.send(request.photo);
  } catch (err) {
    return next(err);
  }
};

export const approveRegistration = async (req, res, next) => {
  try {
    const request = await RegistrationRequest.findById(req.params.id).select('+photo');
    if (!request) return res.status(404).json({ message: 'Registration request not found.' });
    if (!canAccessDepartment(req.user, request.department)) {
      return res.status(403).json({
        message: `You are signed in as ${req.user.username} (${req.user.department}). This registration is for ${request.department}.`
      });
    }
    if (request.status === 'APPROVED') return res.json({ request, note: 'Already approved.' });
    if (request.status !== 'PENDING_APPROVAL') {
      return res.status(400).json({ message: `This registration is ${request.status.toLowerCase().replace('_', ' ')} and cannot be approved.` });
    }

    const clash = await User.findOne({ $or: [{ username: request.username }, { email: request.email }] });
    if (clash) return res.status(409).json({ message: 'An account with this username or email already exists.' });

    const user = await User.create({
      username: request.username,
      email: request.email,
      passwordHash: request.passwordHash,
      role: 'STUDENT',
      department: request.department,
      isActive: true,
      status: 'ACTIVE'
    });

    await StudentProfile.create({
      user: user._id,
      enrollmentNo: request.enrollmentNo,
      fullName: request.fullName,
      department: request.department,
      yearOfStudy: request.yearOfStudy,
      academicYear: request.academicYear,
      dateOfBirth: request.dateOfBirth,
      gender: request.gender,
      contactNo: request.contactNo,
      photo: request.photo || null,
      photoType: request.photoType || null,
      approvedBy: req.user._id,
      approvedAt: new Date()
    });

    request.status = 'APPROVED';
    request.decidedBy = req.user._id;
    request.decidedByName = `${req.user.username} (${req.user.role})`;
    request.decidedAt = new Date();
    request.remarks = req.validated.body.remarks || 'Approved by the department HOD';
    request.userId = user._id;
    await request.save();

    await recordAudit({
      req,
      action: AUDIT.REGISTRATION_APPROVED,
      targetType: 'RegistrationRequest',
      targetId: request._id,
      targetLabel: request.token,
      metadata: { student: request.fullName, enrollmentNo: request.enrollmentNo, department: request.department, userId: String(user._id) }
    });

    const approvedMail = registrationApprovedEmail({
      fullName: request.fullName,
      username: request.username,
      token: request.token,
      department: request.department
    });
    await sendMail({ to: request.email, subject: approvedMail.subject, html: approvedMail.html, text: approvedMail.text });

    const { photo: _omitPhoto, ...safeRequest } = request.toObject();
    return res.json({ request: safeRequest, user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
};

export const rejectRegistration = async (req, res, next) => {
  try {
    const request = await RegistrationRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ message: 'Registration request not found.' });
    if (!canAccessDepartment(req.user, request.department)) {
      return res.status(403).json({ message: 'This registration belongs to another department.' });
    }
    if (request.status === 'APPROVED') return res.status(400).json({ message: 'This registration is already approved.' });

    request.status = 'REJECTED';
    request.decidedBy = req.user._id;
    request.decidedByName = `${req.user.username} (${req.user.role})`;
    request.decidedAt = new Date();
    request.remarks = req.validated.body.remarks;
    await request.save();

    await recordAudit({
      req,
      action: AUDIT.REGISTRATION_REJECTED,
      targetType: 'RegistrationRequest',
      targetId: request._id,
      targetLabel: request.token,
      metadata: { student: request.fullName, department: request.department, remarks: request.remarks }
    });

    const rejectedMail = registrationRejectedEmail({
      fullName: request.fullName,
      token: request.token,
      department: request.department,
      remarks: request.remarks
    });
    await sendMail({ to: request.email, subject: rejectedMail.subject, html: rejectedMail.html, text: rejectedMail.text });

    return res.json({ request });
  } catch (err) {
    return next(err);
  }
};
