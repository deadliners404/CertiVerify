import express from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import Application from '../models/Application.js';
import Attachment from '../models/Attachment.js';
import DocumentType from '../models/DocumentType.js';
import StudentProfile from '../models/StudentProfile.js';
import User from '../models/User.js';
import IssuedDocument from '../models/IssuedDocument.js';
import { nextSequence } from '../models/Counter.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import { uploadSingle, sniffFileType, withUpload, sendFile } from '../middleware/upload.js';
import { recordAudit, AUDIT } from '../services/audit.js';
import { sha256 } from '../services/crypto.js';
import { computePhash } from '../services/ai/phash.js';
import { analyzeApplication } from '../services/ai/risk.js';
import { generateDocumentPdf } from '../services/pdf.js';
import env from '../config/env.js';

const router = express.Router();
router.use(requireAuth, requireRole('STUDENT'));

const nextApplicationNo = async () => {
  const year = new Date().getFullYear();
  const seq = await nextSequence(`APP-${year}`, () =>
    Application.countDocuments({ applicationNo: new RegExp(`^APP-${year}-`) })
  );
  return `APP-${year}-${String(seq).padStart(4, '0')}`;
};

router.get('/profile', async (req, res, next) => {
  try {
    const profile = await StudentProfile.findOne({ user: req.user._id });
    res.json({ user: req.user.toSafeJSON(), profile });
  } catch (err) {
    next(err);
  }
});

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  contactNo: z.string().trim().max(20).optional(),
  address: z.string().trim().max(300).optional(),
  guardianName: z.string().trim().max(100).optional(),
  gender: z.enum(['', 'Male', 'Female', 'Other']).optional(),
  dateOfBirth: z
    .union([
      z.string().trim().refine((v) => !v || (!Number.isNaN(Date.parse(v)) && new Date(v).getTime() <= Date.now() + 86400000), {
        message: 'Enter a valid date of birth.'
      }),
      z.null()
    ])
    .optional()
});

router.put('/profile', validate(profileSchema), async (req, res, next) => {
  try {
    const data = req.validated.body;
    const update = { ...data };
    if (data.dateOfBirth !== undefined) {
      update.dateOfBirth = data.dateOfBirth ? new Date(data.dateOfBirth) : null;
    }
    const profile = await StudentProfile.findOneAndUpdate({ user: req.user._id }, update, { new: true });
    if (data.fullName !== undefined || data.contactNo !== undefined) {
      await User.findByIdAndUpdate(req.user._id, {
        ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
        ...(data.contactNo !== undefined ? { contactNo: data.contactNo } : {})
      });
    }
    await recordAudit({
      req,
      action: AUDIT.PROFILE_UPDATED,
      targetType: 'User',
      targetId: req.user._id,
      targetLabel: req.user.username
    });
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});

router.get('/applications', async (req, res, next) => {
  try {
    const items = await Application.find({ student: req.user._id })
      .sort({ createdAt: -1 })
      .select('-ai.ocr -ai.cloud')
      .lean();
    res.json(items);
  } catch (err) {
    next(err);
  }
});

const createSchema = z.object({
  documentTypeCode: z.string().min(2),
  formData: z.record(z.any()).optional().default({})
});

router.post('/applications', validate(createSchema), async (req, res, next) => {
  try {
    const { documentTypeCode, formData } = req.validated.body;
    const documentType = await DocumentType.findOne({ code: documentTypeCode.toLowerCase(), isActive: true });
    if (!documentType) return res.status(404).json({ message: 'That document type is not available.' });

    const profile = await StudentProfile.findOne({ user: req.user._id });
    if (!profile) return res.status(400).json({ message: 'Complete your student profile before applying.' });

    const application = await Application.create({
      applicationNo: await nextApplicationNo(),
      student: req.user._id,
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
      formData,
      status: 'DRAFT',
      timeline: [{ status: 'DRAFT', by: req.user.username, note: 'Application started' }]
    });

    await recordAudit({ req, action: AUDIT.APPLICATION_CREATED, targetType: 'Application', targetId: application._id, targetLabel: application.applicationNo });

    return res.status(201).json({ application, documentType });
  } catch (err) {
    return next(err);
  }
});

const loadOwned = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ message: 'Invalid application id.' });
    return null;
  }
  const application = await Application.findOne({ _id: req.params.id, student: req.user._id });
  if (!application) {
    res.status(404).json({ message: 'Application not found.' });
    return null;
  }
  return application;
};

router.get('/applications/:id', async (req, res, next) => {
  try {
    const application = await loadOwned(req, res);
    if (!application) return undefined;
    const [documentType, attachments, issued] = await Promise.all([
      DocumentType.findById(application.documentType),
      Attachment.find({ application: application._id }).select('-data'),
      IssuedDocument.findOne({ application: application._id })
    ]);
    return res.json({ application, documentType, attachments, issued });
  } catch (err) {
    return next(err);
  }
});

router.patch('/applications/:id', validate(z.object({ formData: z.record(z.any()) })), async (req, res, next) => {
  try {
    const application = await loadOwned(req, res);
    if (!application) return undefined;
    if (application.status !== 'DRAFT') {
      return res.status(400).json({ message: 'Only draft applications can be edited.' });
    }
    application.formData = { ...application.formData, ...req.validated.body.formData };
    await application.save();
    return res.json({ application });
  } catch (err) {
    return next(err);
  }
});

router.post('/applications/:id/attachments', withUpload(uploadSingle, 4), async (req, res, next) => {
  try {
    const application = await loadOwned(req, res);
    if (!application) return undefined;
    if (!req.file) return res.status(400).json({ message: 'No file received.' });
    if (application.status !== 'DRAFT') return res.status(400).json({ message: 'Documents can only be added to a draft.' });

    const requirementKey = String(req.body.requirementKey || 'supporting');
    const documentType = await DocumentType.findById(application.documentType);
    const requirement = documentType?.requirements?.find((r) => r.key === requirementKey);

    const sniffed = sniffFileType(req.file.buffer);
    if (!sniffed) {
      return res.status(400).json({ message: 'Only PDF, JPG or PNG files are accepted (checked by content, not by name).' });
    }
    if (requirement && !requirement.accept.includes(sniffed.extension === 'jpeg' ? 'jpg' : sniffed.extension)) {
      return res.status(400).json({ message: `${requirement.label} accepts: ${requirement.accept.join(', ')}.` });
    }

    // One file per requirement: replace on re-upload.
    await Attachment.deleteMany({ application: application._id, requirementKey });

    const attachment = await Attachment.create({
      application: application._id,
      uploadedBy: req.user._id,
      requirementKey,
      requirementLabel: requirement?.label || 'Supporting document',
      originalName: req.file.originalname.slice(0, 200),
      extension: sniffed.extension,
      contentType: sniffed.contentType,
      size: req.file.size,
      sha256: sha256(req.file.buffer),
      phash: sniffed.contentType.startsWith('image/') ? await computePhash(req.file.buffer) : null,
      data: req.file.buffer
    });

    const { data, ...safe } = attachment.toObject();
    return res.status(201).json({ attachment: safe });
  } catch (error) {
    return next(error);
  }
});

router.delete('/applications/:id/attachments/:attachmentId', validateObjectId('id', 'attachmentId'), async (req, res, next) => {
  try {
    const application = await loadOwned(req, res);
    if (!application) return undefined;
    if (application.status !== 'DRAFT') return res.status(400).json({ message: 'Documents can only be removed from a draft.' });
    await Attachment.deleteOne({ _id: req.params.attachmentId, application: application._id });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.get('/applications/:id/attachments/:attachmentId', validateObjectId('id', 'attachmentId'), async (req, res, next) => {
  try {
    const application = await loadOwned(req, res);
    if (!application) return undefined;
    const attachment = await Attachment.findOne({
      _id: req.params.attachmentId,
      application: application._id
    }).select('+data');
    if (!attachment) return res.status(404).json({ message: 'Attachment not found.' });
    return sendFile(res, { contentType: attachment.contentType, filename: attachment.originalName, data: attachment.data });
  } catch (err) {
    return next(err);
  }
});

router.post('/applications/:id/submit', async (req, res, next) => {
  try {
    const application = await loadOwned(req, res);
    if (!application) return undefined;
    if (application.status !== 'DRAFT') return res.status(400).json({ message: 'This application is already submitted.' });

    const documentType = await DocumentType.findById(application.documentType);
    const attachments = await Attachment.find({ application: application._id }).select('requirementKey');

    const missingFields = (documentType.formFields || [])
      .filter((field) => field.required)
      .filter((field) => {
        const value = application.formData?.[field.key];
        return value === undefined || value === null || String(value).trim() === '';
      })
      .map((field) => field.label);

    if (missingFields.length) {
      return res.status(400).json({ message: `Please fill: ${missingFields.join(', ')}.`, missingFields });
    }

    const uploaded = new Set(attachments.map((a) => a.requirementKey));
    const missingDocs = (documentType.requirements || [])
      .filter((req2) => req2.required && !uploaded.has(req2.key))
      .map((req2) => req2.label);

    if (missingDocs.length) {
      return res.status(400).json({ message: `Please upload: ${missingDocs.join(', ')}.`, missingDocuments: missingDocs });
    }

    // AI review runs on submit so the office sees a risk score before reading anything.
    application.ai = await analyzeApplication(application);
    application.status = 'PENDING';
    application.submittedAt = new Date();
    application.timeline.push({ status: 'PENDING', by: req.user.username, note: 'Submitted for review' });
    await application.save();

    await recordAudit({
      req,
      action: AUDIT.APPLICATION_SUBMITTED,
      targetType: 'Application',
      targetId: application._id,
      targetLabel: application.applicationNo,
      metadata: { documentType: application.documentTypeCode, aiScore: application.ai?.score, aiLevel: application.ai?.level }
    });

    return res.json({ application });
  } catch (err) {
    return next(err);
  }
});

router.post('/applications/:id/cancel', async (req, res, next) => {
  try {
    const application = await loadOwned(req, res);
    if (!application) return undefined;
    if (!['DRAFT', 'PENDING'].includes(application.status)) {
      return res.status(400).json({ message: 'Only draft or pending applications can be cancelled.' });
    }
    application.status = 'CANCELLED';
    application.timeline.push({ status: 'CANCELLED', by: req.user.username, note: 'Cancelled by student' });
    await application.save();
    await recordAudit({ req, action: AUDIT.APPLICATION_CANCELLED, targetType: 'Application', targetId: application._id, targetLabel: application.applicationNo });
    return res.json({ application });
  } catch (err) {
    return next(err);
  }
});

router.get('/documents/:id/download', validateObjectId('id'), async (req, res, next) => {
  try {
    const issued = await IssuedDocument.findById(req.params.id).select('+pdfBytes');
    if (!issued) return res.status(404).json({ message: 'Document not found.' });

    const application = await Application.findOne({ _id: issued.application, student: req.user._id });
    if (!application) return res.status(403).json({ message: 'This document belongs to another student.' });

    let pdf = issued.pdfBytes;
    if (!pdf) {
      const [documentType, profile] = await Promise.all([
        DocumentType.findById(application.documentType),
        StudentProfile.findOne({ user: req.user._id }).select('+photo')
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
});

export default router;
