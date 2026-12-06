import express from 'express';
import { z } from 'zod';
import User from '../models/User.js';
import StudentProfile from '../models/StudentProfile.js';
import DocumentType from '../models/DocumentType.js';
import Application from '../models/Application.js';
import IssuedDocument from '../models/IssuedDocument.js';
import AuditLog from '../models/AuditLog.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { recordAudit, AUDIT } from '../services/audit.js';
import { keyFingerprint } from '../services/crypto.js';
import { generateDocumentPdf } from '../services/pdf.js';
import env from '../config/env.js';

const router = express.Router();
router.use(requireAuth, requireRole('ADMIN'));

// ---------------- users ----------------
router.get('/users', async (req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    res.json(users.map((u) => u.toSafeJSON()));
  } catch (err) {
    next(err);
  }
});

const createUserSchema = z.object({
  username: z.string().min(3),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['HOD', 'ADMIN', 'STUDENT']),
  department: z.string().min(2),
  fullName: z.string().optional(),
  enrollmentNo: z.string().optional(),
  yearOfStudy: z.string().optional()
});

router.post('/users', validate(createUserSchema), async (req, res, next) => {
  try {
    const data = req.validated.body;
    const user = new User({
      username: data.username.toLowerCase(),
      email: data.email.toLowerCase(),
      role: data.role,
      department: data.department
    });
    await user.setPassword(data.password);
    await user.save();

    if (data.role === 'STUDENT') {
      await StudentProfile.create({
        user: user._id,
        enrollmentNo: (data.enrollmentNo || `ENR${Date.now()}`).toUpperCase(),
        fullName: data.fullName || data.username,
        department: data.department,
        yearOfStudy: data.yearOfStudy || 'First Year',
        academicYear: '2026-2027'
      });
    }

    await recordAudit({ req, action: AUDIT.USER_CREATED, targetType: 'User', targetId: user._id, targetLabel: user.username, metadata: { role: data.role } });
    return res.status(201).json({ user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

router.patch('/users/:id', validate(z.object({ isActive: z.boolean().optional(), role: z.enum(['HOD', 'ADMIN', 'STUDENT']).optional(), department: z.string().optional() })), async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(req.params.id, req.validated.body, { new: true });
    if (!user) return res.status(404).json({ message: 'User not found.' });
    await recordAudit({ req, action: AUDIT.USER_UPDATED, targetType: 'User', targetId: user._id, targetLabel: user.username, metadata: req.validated.body });
    return res.json({ user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

// ---------------- document types ----------------
const formFieldSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(['text', 'textarea', 'date', 'select', 'number']).default('text'),
  required: z.boolean().default(false),
  placeholder: z.string().optional().default(''),
  help: z.string().optional().default(''),
  options: z.array(z.string()).optional().default([])
});

const requirementSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  required: z.boolean().default(true),
  accept: z.array(z.string()).default(['pdf', 'jpg', 'png']),
  maxSizeMB: z.number().default(4)
});

const documentTypeSchema = z.object({
  code: z.string().min(2).regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes.'),
  name: z.string().min(2),
  shortName: z.string().optional().default(''),
  category: z.enum(['ACADEMIC', 'TRANSFER', 'IDENTITY', 'OTHER']).default('ACADEMIC'),
  description: z.string().optional().default(''),
  icon: z.string().optional().default('FileText'),
  accent: z.string().optional().default('blue'),
  formFields: z.array(formFieldSchema).default([]),
  requirements: z.array(requirementSchema).default([]),
  template: z.object({
    title: z.string().default(''),
    subtitle: z.string().default(''),
    bodyParagraphs: z.array(z.string()).default([]),
    footerNote: z.string().default(''),
    signatoryRole: z.string().default('Principal'),
    sealText: z.string().default('OFFICE OF THE PRINCIPAL')
  }).default({}),
  processingDays: z.number().min(0).default(3),
  validityDays: z.number().min(0).default(0),
  includePhoto: z.boolean().default(false),
  requiresHodApproval: z.boolean().default(true),
  isActive: z.boolean().default(true),
  order: z.number().default(0)
});

router.get('/document-types', async (req, res, next) => {
  try {
    res.json(await DocumentType.find().sort({ order: 1, name: 1 }));
  } catch (err) {
    next(err);
  }
});

router.post('/document-types', validate(documentTypeSchema), async (req, res, next) => {
  try {
    const type = await DocumentType.create(req.validated.body);
    await recordAudit({ req, action: AUDIT.DOCUMENT_TYPE_CREATED, targetType: 'DocumentType', targetId: type._id, targetLabel: type.code });
    res.status(201).json(type);
  } catch (err) {
    next(err);
  }
});

router.patch('/document-types/:id', validate(documentTypeSchema.partial()), async (req, res, next) => {
  try {
    const type = await DocumentType.findByIdAndUpdate(req.params.id, req.validated.body, { new: true, runValidators: true });
    if (!type) return res.status(404).json({ message: 'Document type not found.' });
    await recordAudit({ req, action: AUDIT.DOCUMENT_TYPE_UPDATED, targetType: 'DocumentType', targetId: type._id, targetLabel: type.code });
    res.json(type);
  } catch (err) {
    next(err);
  }
});

router.post('/document-types/preview', validate(documentTypeSchema.partial()), async (req, res, next) => {
  try {
    const draft = req.validated.body;
    const formData = {};
    for (const field of draft.formFields || []) {
      if (field.type === 'select' && field.options?.length) formData[field.key] = field.options[0];
      else if (field.type === 'date') formData[field.key] = '2026-07-01';
      else if (field.type === 'number') formData[field.key] = '2026';
      else formData[field.key] = field.placeholder || `Sample ${field.label || field.key}`;
    }

    const code = (draft.code || 'DOC').toUpperCase().slice(0, 4);
    const pdf = await generateDocumentPdf({
      application: {
        profileSnapshot: {
          fullName: 'Sairaj Ghadage',
          enrollmentNo: '2103040',
          department: 'Computer Engineering',
          yearOfStudy: 'Third Year',
          academicYear: '2026-2027'
        },
        formData
      },
      issued: {
        documentNumber: `${code}/${new Date().getFullYear()}/0001`,
        verificationToken: 'sample-preview-token',
        issueDate: new Date(),
        expiresAt: draft.validityDays > 0 ? new Date(Date.now() + draft.validityDays * 86400000) : null,
        signatureAlgorithm: 'RSA-SHA256',
        signingKeyFingerprint: keyFingerprint()
      },
      documentType: {
        name: draft.name || 'Sample Certificate',
        includePhoto: Boolean(draft.includePhoto),
        template: draft.template || {}
      },
      qrPayload: `${env.publicBaseUrl}/verify/sample-preview-token`
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="sample-preview.pdf"');
    return res.send(pdf);
  } catch (err) {
    return next(err);
  }
});

router.delete('/document-types/:id', async (req, res, next) => {
  try {
    const used = await Application.countDocuments({ documentType: req.params.id });
    if (used > 0) {
      const type = await DocumentType.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
      return res.json({ type, message: `Used by ${used} application(s), so it was deactivated instead of deleted.` });
    }
    await DocumentType.findByIdAndDelete(req.params.id);
    return res.json({ ok: true, message: 'Document type deleted.' });
  } catch (err) {
    return next(err);
  }
});

// ---------------- audit ----------------
router.get('/audit', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const filter = {};
    if (req.query.action) filter.action = req.query.action;
    if (req.query.from || req.query.to) {
      filter.createdAt = {};
      if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
      if (req.query.to) filter.createdAt.$lte = new Date(req.query.to);
    }
    const [items, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      AuditLog.countDocuments(filter)
    ]);
    res.json({ page, limit, total, totalPages: Math.ceil(total / limit) || 1, items });
  } catch (err) {
    next(err);
  }
});

// ---------------- analytics ----------------
router.get('/analytics', async (req, res, next) => {
  try {
    const [users, applications, documents] = await Promise.all([
      User.find().select('role department isActive'),
      Application.find().select('status documentTypeCode documentTypeName profileSnapshot submittedAt decidedAt ai.level'),
      IssuedDocument.find().select('isValid documentTypeCode issueDate')
    ]);

    const byStatus = applications.reduce((acc, a) => {
      acc[a.status] = (acc[a.status] || 0) + 1;
      return acc;
    }, {});

    const byType = applications.reduce((acc, a) => {
      const key = a.documentTypeName || a.documentTypeCode;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    const byDepartment = applications.reduce((acc, a) => {
      const key = a.profileSnapshot?.department || 'Unknown';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    const byRisk = applications.reduce((acc, a) => {
      const key = a.ai?.level || 'NOT_ANALYSED';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    const decided = applications.filter((a) => a.submittedAt && a.decidedAt);
    const avgHours = decided.length
      ? decided.reduce((sum, a) => sum + (new Date(a.decidedAt) - new Date(a.submittedAt)) / 3600000, 0) / decided.length
      : 0;

    const monthly = {};
    for (const doc of documents) {
      const key = new Date(doc.issueDate).toISOString().slice(0, 7);
      monthly[key] = (monthly[key] || 0) + 1;
    }

    res.json({
      totals: {
        users: users.length,
        students: users.filter((u) => u.role === 'STUDENT').length,
        staff: users.filter((u) => u.role !== 'STUDENT').length,
        applications: applications.length,
        issued: documents.filter((d) => d.isValid).length,
        revoked: documents.filter((d) => !d.isValid).length,
        avgDecisionHours: Math.round(avgHours * 10) / 10,
        approvalRate: applications.length
          ? Math.round((applications.filter((a) => a.status === 'APPROVED').length / applications.length) * 1000) / 10
          : 0
      },
      byStatus,
      byType,
      byDepartment,
      byRisk,
      monthly,
      system: { keyFingerprint: keyFingerprint(), algorithm: 'RSA-SHA256', institution: env.institution.name }
    });
  } catch (err) {
    next(err);
  }
});

export default router;
