import express from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import User from '../models/User.js';
import StudentProfile from '../models/StudentProfile.js';
import RegistrationRequest from '../models/RegistrationRequest.js';
import Otp from '../models/Otp.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, signToken, setSessionCookie, clearSessionCookie } from '../middleware/auth.js';
import { uploadPhoto, sniffImageType, withUpload } from '../middleware/upload.js';
import { recordAudit, AUDIT } from '../services/audit.js';
import { issueOtp, verifyOtp, otpChannel } from '../services/otp.js';
import { sendMail } from '../services/email.js';
import { registrationReceivedEmail } from '../services/emailTemplates.js';
import env from '../config/env.js';

const router = express.Router();

const DEPARTMENTS = [
  'Computer Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Electrical Engineering',
  'Electronics & Telecommunication',
  'Information Technology'
];

const newToken = () => `REG-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

// ---------------------------------------------------------------- registration
const registerSchema = z.object({
  username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/, 'Use letters, numbers, dot, dash or underscore.'),
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  fullName: z.string().min(3, 'Full name is required.'),
  enrollmentNo: z.string().min(4, 'Enrollment number is required.'),
  department: z.string().min(2),
  yearOfStudy: z.string().min(1),
  academicYear: z.string().min(4),
  phone: z.string().optional().default(''),
  contactNo: z.string().optional().default(''),
  gender: z.string().optional().default(''),
  dateOfBirth: z.string().optional().nullable()
});

// A registration does NOT create an account. It creates a request that an HOD
// must approve; only then does the student get a profile and the ability to sign in.
router.post('/register', withUpload(uploadPhoto, 2), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'A passport-style photo is required.', field: 'photo' });
    }

    const photo = sniffImageType(req.file.buffer);
    if (!photo) {
      return res.status(400).json({ message: 'Photo must be a JPG or PNG image (checked from the file itself).', field: 'photo' });
    }

    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        message: 'Please correct the highlighted fields.',
        issues: parsed.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))
      });
    }

    const data = parsed.data;
    const username = data.username.toLowerCase();
    const email = data.email.toLowerCase();
    const enrollmentNo = data.enrollmentNo.toUpperCase();

    const existingUser = await User.findOne({ $or: [{ username }, { email }] });
    if (existingUser) {
      return res.status(409).json({ message: 'That username or email already has an account. Try signing in.' });
    }

    const existingProfile = await StudentProfile.findOne({ enrollmentNo });
    if (existingProfile) {
      return res.status(409).json({ message: 'That enrollment number is already registered.' });
    }

    const pending = await RegistrationRequest.findOne({
      $or: [{ username }, { email }, { enrollmentNo }],
      status: { $in: ['PENDING_OTP', 'PENDING_APPROVAL'] }
    });
    if (pending) {
      return res.status(409).json({
        message: 'A registration for these details is already waiting. Check its status instead.',
        token: pending.token
      });
    }

    // Password is hashed with the same cost as the User model, stored on the
    // request, and copied across only when the HOD approves.
    const passwordHash = await bcrypt.hash(data.password, 10);
    const request = await RegistrationRequest.create({
      token: newToken(),
      username,
      email,
      phone: data.phone || data.contactNo || '',
      passwordHash,
      fullName: data.fullName,
      enrollmentNo,
      department: data.department,
      yearOfStudy: data.yearOfStudy,
      academicYear: data.academicYear,
      dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
      gender: data.gender,
      contactNo: data.contactNo || data.phone || '',
      photo: req.file.buffer,
      photoType: photo.contentType,
      photoSize: req.file.size,
      status: 'PENDING_OTP'
    });

    const otp = await issueOtp({ email, phone: request.phone, purpose: 'REGISTER', registrationId: request._id });

    await recordAudit({
      req,
      action: AUDIT.REGISTRATION_SUBMITTED,
      targetType: 'RegistrationRequest',
      targetId: request._id,
      targetLabel: request.token,
      metadata: { department: request.department, enrollmentNo: request.enrollmentNo, otpChannel: otp.channel }
    });

    return res.status(201).json({
      token: request.token,
      status: request.status,
      otp,
      message: 'Verify the code we sent, then your request goes to your department HOD.'
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/register/verify-otp', validate(z.object({ token: z.string().min(6), code: z.string().length(6) })), async (req, res, next) => {
  try {
    const { token, code } = req.validated.body;
    const request = await RegistrationRequest.findOne({ token });
    if (!request) return res.status(404).json({ message: 'That registration token does not exist.' });

    if (request.status === 'PENDING_APPROVAL' || request.status === 'APPROVED') {
      return res.json({ token: request.token, status: request.status, message: 'This registration is already verified.' });
    }
    if (request.status === 'REJECTED') {
      return res.status(400).json({ message: 'This registration was rejected. Please apply again.' });
    }

    const result = await verifyOtp({ email: request.email, code, purpose: 'REGISTER' });
    if (!result.ok) return res.status(400).json({ message: result.message });

    request.otpVerified = true;
    request.otpVerifiedAt = new Date();
    request.status = 'PENDING_APPROVAL';
    request.submittedAt = new Date();
    request.otpChannel = otpChannel() === 'SMS' && request.phone ? 'SMS' : 'EMAIL';
    await request.save();

    await recordAudit({
      req,
      action: AUDIT.REGISTRATION_OTP_VERIFIED,
      targetType: 'RegistrationRequest',
      targetId: request._id,
      targetLabel: request.token,
      metadata: { department: request.department }
    });

    const mail = registrationReceivedEmail({ fullName: request.fullName, token: request.token, department: request.department });
    await sendMail({ to: request.email, subject: mail.subject, html: mail.html, text: mail.text });

    return res.json({
      token: request.token,
      status: request.status,
      message: 'Verified. Your request is now with your department HOD.'
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/register/resend-otp', validate(z.object({ token: z.string().min(6) })), async (req, res, next) => {
  try {
    const request = await RegistrationRequest.findOne({ token: req.validated.body.token });
    if (!request) return res.status(404).json({ message: 'That registration token does not exist.' });
    if (request.status !== 'PENDING_OTP') {
      return res.status(400).json({ message: `This registration is ${request.status.toLowerCase().replace('_', ' ')}.` });
    }

    const last = await Otp.findOne({ email: request.email, purpose: 'REGISTER' }).sort({ createdAt: -1 });
    if (last && Date.now() - new Date(last.createdAt).getTime() < 60000) {
      return res.status(429).json({ message: 'Please wait a minute before asking for another code.' });
    }

    const otp = await issueOtp({ email: request.email, phone: request.phone, purpose: 'REGISTER', registrationId: request._id });
    return res.json({ otp, message: 'A new code is on its way.' });
  } catch (err) {
    return next(err);
  }
});

// Public: the student can follow their request without an account.
router.get('/register/status/:token', async (req, res, next) => {
  try {
    const request = await RegistrationRequest.findOne({ token: req.params.token })
      .select('token status fullName department enrollmentNo submittedAt decidedAt remarks decidedByName');
    if (!request) return res.status(404).json({ message: 'No registration matches this token.' });

    return res.json({
      token: request.token,
      status: request.status,
      fullName: request.fullName,
      department: request.department,
      enrollmentNo: request.enrollmentNo,
      submittedAt: request.submittedAt,
      decidedAt: request.decidedAt,
      decidedByName: request.decidedByName,
      remarks: request.remarks,
      canSignIn: request.status === 'APPROVED'
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/departments', (req, res) => res.json(DEPARTMENTS));

// ---------------------------------------------------------------------- login
const loginSchema = z.object({ identifier: z.string().min(3), password: z.string().min(1) });

router.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { identifier, password } = req.validated.body;
    const key = identifier.toLowerCase();

    const user = await User.findOne({ $or: [{ username: key }, { email: key }] });

    if (!user) {
      // Give a useful answer instead of a generic failure when a registration is waiting.
      const pending = await RegistrationRequest.findOne({
        $or: [{ username: key }, { email: key }],
        status: { $in: ['PENDING_OTP', 'PENDING_APPROVAL'] }
      });

      if (pending) {
        await recordAudit({ req, action: AUDIT.LOGIN_BLOCKED_PENDING, metadata: { identifier: key, registrationStatus: pending.status } });
        return res.status(403).json({
          message: pending.status === 'PENDING_OTP'
            ? 'Verify the code we emailed you before signing in.'
            : 'Your registration is waiting for approval from your department HOD.',
          registrationToken: pending.token,
          registrationStatus: pending.status
        });
      }

      await recordAudit({ req, action: AUDIT.LOGIN_FAILED, metadata: { identifier: key, reason: 'unknown user' } });
      return res.status(401).json({ message: 'Invalid username or password.' });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutes = Math.ceil((user.lockedUntil - Date.now()) / 60000);
      return res.status(423).json({ message: `Account locked. Try again in ${minutes} minute(s).` });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'This account has been deactivated. Contact the office.' });
    }

    if (user.status && user.status !== 'ACTIVE') {
      return res.status(403).json({ message: 'This account is not active yet. Wait for HOD approval.' });
    }

    const ok = await user.checkPassword(password);
    if (!ok) {
      user.failedAttempts += 1;
      if (user.failedAttempts >= 5) {
        user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
        user.failedAttempts = 0;
      }
      await user.save();
      await recordAudit({ req, action: AUDIT.LOGIN_FAILED, metadata: { identifier: key, reason: 'bad password' } });
      return res.status(401).json({ message: 'Invalid username or password.' });
    }

    user.failedAttempts = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date();
    await user.save();

    await recordAudit({ req: { ...req, user }, action: AUDIT.LOGIN_SUCCEEDED, targetType: 'User', targetId: user._id, targetLabel: user.username });

    setSessionCookie(res, signToken(user));
    return res.json({ user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req, res) => {
  let profile = null;
  if (req.user.role === 'STUDENT') {
    profile = await StudentProfile.findOne({ user: req.user._id });
  }
  res.json({ user: req.user.toSafeJSON(), profile });
});

// ------------------------------------------------------------- password reset
router.post('/forgot', validate(z.object({ email: z.string().email() })), async (req, res, next) => {
  try {
    const email = req.validated.body.email.toLowerCase();
    const user = await User.findOne({ email });
    let delivery = null;

    // The public answer is always the same so the endpoint cannot be used to
    // probe which addresses exist. In development the delivery outcome is
    // returned as well, otherwise "no email arrived" is impossible to debug.
    if (user) {
      const otp = await issueOtp({ email, phone: '', purpose: 'RESET' });
      delivery = {
        delivered: otp.delivered,
        channel: otp.channel,
        reason: otp.reason,
        devCode: otp.devCode
      };
      if (!otp.delivered) console.warn(`[auth] reset code for ${email} was NOT delivered: ${otp.reason || 'unknown reason'}`);
    }

    return res.json({
      message: 'If that email is registered, a reset code has been sent.',
      delivery: env.isProd ? undefined : delivery
    });
  } catch (err) {
    return next(err);
  }
});

const resetSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6),
  password: z.string().min(8)
});

router.post('/reset', validate(resetSchema), async (req, res, next) => {
  try {
    const { email, code, password } = req.validated.body;
    const result = await verifyOtp({ email: email.toLowerCase(), code, purpose: 'RESET' });
    if (!result.ok) return res.status(400).json({ message: result.message });

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(400).json({ message: 'Reset code expired. Request a new one.' });

    await user.setPassword(password);
    user.failedAttempts = 0;
    user.lockedUntil = null;
    await user.save();

    await recordAudit({ req: { ...req, user }, action: AUDIT.PASSWORD_RESET, targetType: 'User', targetId: user._id, targetLabel: user.username });
    return res.json({ message: 'Password updated. You can sign in now.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
