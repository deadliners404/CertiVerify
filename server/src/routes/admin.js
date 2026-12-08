import express from 'express';
import { z } from 'zod';
import User from '../models/User.js';
import StudentProfile from '../models/StudentProfile.js';
import DocumentType from '../models/DocumentType.js';
import Application from '../models/Application.js';
import IssuedDocument from '../models/IssuedDocument.js';
import Attachment from '../models/Attachment.js';
import Otp from '../models/Otp.js';
import RegistrationRequest from '../models/RegistrationRequest.js';
import AuditLog from '../models/AuditLog.js';
import { ACADEMIC_DEPARTMENTS, STAFF_DEPARTMENTS } from '../config/departments.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validateObjectId } from '../middleware/validate.js';
import { recordAudit, AUDIT } from '../services/audit.js';
import { keyFingerprint } from '../services/crypto.js';
import { generateDocumentPdf } from '../services/pdf.js';
import { cloudAvailable, cloudDiagnostics } from '../services/ai/cloud.js';
import { draftDeletionRevocation } from '../services/ai/revocation.js';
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

const validDepartment = z.string().trim().refine((v) => STAFF_DEPARTMENTS.includes(v), {
  message: 'Select a valid department.'
});

const createUserSchema = z
  .object({
    username: z.string().min(3),
    email: z.string().email(),
    password: z.string().min(8),
    role: z.enum(['HOD', 'ADMIN', 'STUDENT']),
    department: validDepartment,
    fullName: z.string().optional(),
    enrollmentNo: z.string().optional(),
    yearOfStudy: z.string().optional()
  })
  .superRefine((data, ctx) => {
    if (data.role === 'STUDENT' && !ACADEMIC_DEPARTMENTS.includes(data.department)) {
      ctx.addIssue({ code: 'custom', path: ['department'], message: 'Students must belong to an academic department.' });
    }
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

const patchUserSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(['HOD', 'ADMIN', 'STUDENT']).optional(),
  department: validDepartment.optional()
});

router.patch('/users/:id', validateObjectId('id'), validate(patchUserSchema), async (req, res, next) => {
  try {
    const patch = req.validated.body;
    const isSelf = String(req.params.id) === String(req.user._id);
    if (isSelf && patch.isActive === false) {
      return res.status(400).json({ message: 'You cannot deactivate your own admin account.' });
    }
    if (isSelf && patch.role && patch.role !== 'ADMIN') {
      return res.status(400).json({ message: 'You cannot demote your own admin role.' });
    }

    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: 'User not found.' });

    const nextRole = patch.role ?? target.role;
    const nextActive = patch.isActive ?? target.isActive;
    const nextDepartment = patch.department ?? target.department;

    if (nextRole === 'STUDENT' && !ACADEMIC_DEPARTMENTS.includes(nextDepartment)) {
      return res.status(422).json({ message: 'Students must belong to an academic department.' });
    }

    // Simple safeguard against accidentally deactivating or demoting the last active admin.
    // Note: without database transactions, simultaneous concurrent requests are a known limitation.
    const targetIsActiveAdmin = target.role === 'ADMIN' && target.isActive;
    if (targetIsActiveAdmin && (nextRole !== 'ADMIN' || nextActive === false)) {
      const otherAdmins = await User.countDocuments({
        _id: { $ne: target._id },
        role: 'ADMIN',
        isActive: true
      });
      if (otherAdmins === 0) {
        return res.status(400).json({ message: 'Cannot deactivate or demote the last active admin account.' });
      }
    }

    const user = await User.findByIdAndUpdate(req.params.id, patch, { new: true });
    await recordAudit({ req, action: AUDIT.USER_UPDATED, targetType: 'User', targetId: user._id, targetLabel: user.username, metadata: patch });
    return res.json({ user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

router.get('/users/:id/deletion-impact', validateObjectId('id'), async (req, res, next) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: 'User not found.' });

    const studentApps = await Application.find({ student: target._id }).select('_id');
    const appIds = studentApps.map((a) => a._id);
    const issuedDocs = appIds.length
      ? await IssuedDocument.find({ application: { $in: appIds } }).select('documentNumber isValid')
      : [];

    const activeDocs = issuedDocs.filter((d) => d.isValid);
    const issuedAppIds = new Set(issuedDocs.map((d) => String(d.application)));
    const unissuedCount = appIds.filter((id) => !issuedAppIds.has(String(id))).length;

    return res.json({
      totalIssuedCount: issuedDocs.length,
      activeIssuedCount: activeDocs.length,
      alreadyRevokedCount: issuedDocs.length - activeDocs.length,
      unissuedCount,
      activeDocumentNumbers: activeDocs.map((d) => d.documentNumber).slice(0, 5)
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/users/:id', validateObjectId('id'), async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot delete your own admin account.' });
    }

    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: 'User not found.' });

    // Simple safeguard against deleting the last active admin account.
    // Note: without database transactions, simultaneous concurrent requests are a known limitation.
    if (target.role === 'ADMIN' && target.isActive) {
      const otherAdmins = await User.countDocuments({
        _id: { $ne: target._id },
        role: 'ADMIN',
        isActive: true
      });
      if (otherAdmins === 0) {
        return res.status(400).json({ message: 'Cannot delete the last active admin account.' });
      }
    }

    const studentApps = await Application.find({ student: target._id }).select('_id');
    const appIds = studentApps.map((a) => a._id);
    const issuedDocs = appIds.length
      ? await IssuedDocument.find({ application: { $in: appIds } })
      : [];

    const issuedAppIds = new Set(issuedDocs.map((d) => String(d.application)));
    const unissuedAppIds = appIds.filter((id) => !issuedAppIds.has(String(id)));
    const activeDocs = issuedDocs.filter((d) => d.isValid);
    const profileBeforeDelete = target.role === 'STUDENT' ? await StudentProfile.findOne({ user: target._id }) : null;

    // Draft the revocation reason with AI automation before mutating any records so
    // any active issued certificates are automatically revoked instead of deleted.
    const automation = activeDocs.length > 0
      ? await draftDeletionRevocation({
          targetUser: target,
          studentProfile: profileBeforeDelete,
          actorUser: req.user,
          activeDocs
        })
      : null;

    // Delete the User first so the account is immediately unusable before cleaning up related records.
    const deleted = await User.findByIdAndDelete(target._id);
    if (!deleted) return res.status(404).json({ message: 'User not found.' });

    // Automatically revoke all active issued certificates while keeping IssuedDocument records
    // and their parent Applications intact so the append-only verification hash chain stays valid.
    if (activeDocs.length > 0 && automation) {
      const revokedAt = new Date();
      const revokedByName = `${req.user.username} (${req.user.role})`;
      const activeIds = activeDocs.map((d) => d._id);
      await IssuedDocument.updateMany(
        { _id: { $in: activeIds } },
        {
          $set: {
            isValid: false,
            revokedAt,
            revokedBy: req.user._id,
            revokedByName,
            revocationReason: automation.reason
          }
        }
      );

      for (const doc of activeDocs) {
        await recordAudit({
          req,
          action: AUDIT.DOCUMENT_REVOKED,
          targetType: 'IssuedDocument',
          targetId: doc._id,
          targetLabel: doc.documentNumber,
          metadata: {
            reason: automation.reason,
            automated: true,
            automationSource: automation.source,
            deletedUser: target.username,
            student: doc.snapshot?.student?.fullName || null
          }
        });
      }
    }

    const regRequests = await RegistrationRequest.find({
      $or: [{ userId: target._id }, { email: target.email }]
    }).select('_id');
    const regIds = regRequests.map((r) => r._id);

    await Otp.deleteMany({
      $or: [{ email: target.email }, ...(regIds.length ? [{ registrationId: { $in: regIds } }] : [])]
    });
    if (regIds.length > 0) {
      await RegistrationRequest.deleteMany({ _id: { $in: regIds } });
    }

    if (issuedAppIds.size === 0) {
      await Attachment.deleteMany({
        $or: [{ uploadedBy: target._id }, ...(unissuedAppIds.length ? [{ application: { $in: unissuedAppIds } }] : [])]
      });
    } else if (unissuedAppIds.length > 0) {
      await Attachment.deleteMany({ application: { $in: unissuedAppIds } });
    }

    if (unissuedAppIds.length > 0) {
      await Application.deleteMany({ _id: { $in: unissuedAppIds } });
    }

    await StudentProfile.deleteOne({ user: target._id });

    await recordAudit({
      req,
      action: AUDIT.USER_DELETED,
      targetType: 'User',
      targetId: target._id,
      targetLabel: target.username,
      metadata: {
        role: target.role,
        department: target.department,
        removedApplications: unissuedAppIds.length,
        preservedIssuedCount: issuedDocs.length,
        autoRevokedCount: activeDocs.length,
        automationSource: automation?.source || null
      }
    });

    return res.json({
      message: automation ? automation.summary : 'User permanently deleted.',
      deletedId: String(target._id),
      autoRevokedCount: activeDocs.length,
      preservedCount: issuedDocs.length,
      revokedDocuments: activeDocs.map((d) => d.documentNumber),
      revocationReason: automation?.reason || null,
      automationSource: automation?.source || null
    });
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
    res.json(await DocumentType.find().sort({ order: 1, name: 1 }).lean());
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

router.patch('/document-types/:id', validateObjectId('id'), validate(documentTypeSchema.partial()), async (req, res, next) => {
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

router.delete('/document-types/:id', validateObjectId('id'), async (req, res, next) => {
  try {
    const used = await Application.countDocuments({ documentType: req.params.id });
    if (used > 0) {
      const type = await DocumentType.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
      if (!type) return res.status(404).json({ message: 'Document type not found.' });
      await recordAudit({ req, action: AUDIT.DOCUMENT_TYPE_UPDATED, targetType: 'DocumentType', targetId: type._id, targetLabel: type.code, metadata: { isActive: false, reason: 'deactivated instead of deleted' } });
      return res.json({ type, message: `Used by ${used} application(s), so it was deactivated instead of deleted.` });
    }
    const deleted = await DocumentType.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Document type not found.' });
    await recordAudit({ req, action: AUDIT.DOCUMENT_TYPE_DELETED, targetType: 'DocumentType', targetId: deleted._id, targetLabel: deleted.code });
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
    if (req.query.action) filter.action = String(req.query.action);
    if (req.query.from || req.query.to) {
      filter.createdAt = {};
      if (req.query.from) {
        const fromDate = new Date(String(req.query.from));
        if (Number.isNaN(fromDate.getTime())) {
          return res.status(400).json({ message: 'Invalid "from" date parameter.' });
        }
        filter.createdAt.$gte = fromDate;
      }
      if (req.query.to) {
        const toDate = new Date(String(req.query.to));
        if (Number.isNaN(toDate.getTime())) {
          return res.status(400).json({ message: 'Invalid "to" date parameter.' });
        }
        filter.createdAt.$lte = toDate;
      }
      if (filter.createdAt.$gte && filter.createdAt.$lte && filter.createdAt.$gte > filter.createdAt.$lte) {
        return res.status(400).json({ message: '"from" date must be before "to" date.' });
      }
    }
    const [items, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      AuditLog.countDocuments(filter)
    ]);
    return res.json({ page, limit, total, totalPages: Math.ceil(total / limit) || 1, items });
  } catch (err) {
    return next(err);
  }
});

// ---------------- analytics ----------------
router.get('/analytics', async (req, res, next) => {
  try {
    const range = ['7d', '30d', '90d', '1y'].includes(req.query.range) ? req.query.range : '30d';
    const daysMap = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };
    const rangeDays = daysMap[range];
    const rangeStart = new Date(Date.now() - rangeDays * 86400000);

    const [users, applications, documents, recentActivity] = await Promise.all([
      User.find().select('role department isActive').lean(),
      Application.find().select('status documentTypeCode documentTypeName profileSnapshot submittedAt decidedAt createdAt ai.level').lean(),
      IssuedDocument.find().select('isValid documentTypeCode issueDate').lean(),
      AuditLog.find().sort({ createdAt: -1 }).limit(5).select('action actorLabel targetLabel createdAt').lean()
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

    const byDepartment = {};
    const deptBuckets = {};
    for (const a of applications) {
      const key = a.profileSnapshot?.department || 'Unknown';
      byDepartment[key] = (byDepartment[key] || 0) + 1;
      if (!deptBuckets[key]) {
        deptBuckets[key] = { department: key, total: 0, approved: 0, pending: 0, rejected: 0 };
      }
      deptBuckets[key].total += 1;
      if (a.status === 'APPROVED') deptBuckets[key].approved += 1;
      else if (a.status === 'PENDING') deptBuckets[key].pending += 1;
      else if (a.status === 'REJECTED') deptBuckets[key].rejected += 1;
    }
    const departmentStats = Object.values(deptBuckets).sort((a, b) => b.total - a.total);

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
    const monthlyMap = {};
    const ensureMonth = (key) => {
      if (!monthlyMap[key]) monthlyMap[key] = { month: key, applications: 0, issued: 0, approved: 0, rejected: 0 };
      return monthlyMap[key];
    };

    for (const a of applications) {
      const dt = a.submittedAt || a.createdAt;
      const d = dt ? new Date(dt) : null;
      if (!d || Number.isNaN(d.getTime())) continue;
      const key = d.toISOString().slice(0, 7);
      const bucket = ensureMonth(key);
      bucket.applications += 1;
      if (a.status === 'APPROVED') bucket.approved += 1;
      if (a.status === 'REJECTED') bucket.rejected += 1;
    }

    for (const doc of documents) {
      const d = doc.issueDate ? new Date(doc.issueDate) : null;
      if (!d || Number.isNaN(d.getTime())) continue;
      const key = d.toISOString().slice(0, 7);
      monthly[key] = (monthly[key] || 0) + 1;
      ensureMonth(key).issued += 1;
    }

    const monthlyTrend = Object.values(monthlyMap).sort((a, b) => a.month.localeCompare(b.month));

    // Build time-range series for the Application Trends area chart
    const trendBuckets = {};
    for (const a of applications) {
      const dt = a.submittedAt || a.createdAt;
      const d = dt ? new Date(dt) : null;
      if (!d || Number.isNaN(d.getTime()) || d < rangeStart) continue;
      const key = range === '1y' ? d.toISOString().slice(0, 7) : d.toISOString().slice(0, 10);
      trendBuckets[key] = (trendBuckets[key] || 0) + 1;
    }
    const applicationTrend = Object.entries(trendBuckets)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([label, count]) => ({ label, count }));

    const cloudDiag = cloudDiagnostics();

    res.json({
      range,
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
      departmentStats,
      byRisk,
      monthly,
      monthlyTrend,
      applicationTrend,
      recentActivity,
      cloudAi: {
        enabled: env.ai.cloudEnabled,
        configured: cloudAvailable(),
        provider: env.ai.cloudProvider,
        model: cloudDiag.resolvedModel || env.ai.cloudModel || 'auto-detect',
        modelSource: cloudDiag.modelSource,
        lastError: cloudDiag.lastError,
        lastSuccessAt: cloudDiag.lastSuccessAt,
        calls: cloudDiag.calls
      },
      system: { keyFingerprint: keyFingerprint(), algorithm: 'RSA-SHA256', institution: env.institution.name }
    });
  } catch (err) {
    next(err);
  }
});

export default router;
