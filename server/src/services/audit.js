import AuditLog from '../models/AuditLog.js';

export const AUDIT = {
  LOGIN_SUCCEEDED: 'LOGIN_SUCCEEDED',
  LOGIN_FAILED: 'LOGIN_FAILED',
  USER_REGISTERED: 'USER_REGISTERED',
  REGISTRATION_SUBMITTED: 'REGISTRATION_SUBMITTED',
  REGISTRATION_OTP_VERIFIED: 'REGISTRATION_OTP_VERIFIED',
  REGISTRATION_APPROVED: 'REGISTRATION_APPROVED',
  REGISTRATION_REJECTED: 'REGISTRATION_REJECTED',
  LOGIN_BLOCKED_PENDING: 'LOGIN_BLOCKED_PENDING',
  USER_CREATED: 'USER_CREATED',
  USER_UPDATED: 'USER_UPDATED',
  USER_DELETED: 'USER_DELETED',
  PROFILE_UPDATED: 'PROFILE_UPDATED',
  APPLICATION_CREATED: 'APPLICATION_CREATED',
  APPLICATION_SUBMITTED: 'APPLICATION_SUBMITTED',
  APPLICATION_APPROVED: 'APPLICATION_APPROVED',
  APPLICATION_REJECTED: 'APPLICATION_REJECTED',
  APPLICATION_CANCELLED: 'APPLICATION_CANCELLED',
  DOCUMENT_REVOKED: 'DOCUMENT_REVOKED',
  DOCUMENT_TYPE_CREATED: 'DOCUMENT_TYPE_CREATED',
  DOCUMENT_TYPE_UPDATED: 'DOCUMENT_TYPE_UPDATED',
  DOCUMENT_TYPE_DELETED: 'DOCUMENT_TYPE_DELETED',
  AI_ANALYZED: 'AI_ANALYZED',
  PASSWORD_RESET: 'PASSWORD_RESET'
};

const ip = (req) => {
  const fwd = req?.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  return req?.ip || null;
};

// Audit failures must never break the operation they describe.
export const recordAudit = async ({ req, action, targetType = null, targetId = null, targetLabel = null, metadata = {} }) => {
  try {
    const actor = req?.user;
    await AuditLog.create({
      actor: actor?._id || null,
      actorRole: actor?.role || null,
      actorLabel: actor ? `${actor.username} (${actor.role})` : 'system',
      action,
      targetType,
      targetId,
      targetLabel,
      metadata,
      ip: ip(req),
      userAgent: req?.headers?.['user-agent'] || null
    });
  } catch (err) {
    console.error('[audit] write failed:', err.message);
  }
};
