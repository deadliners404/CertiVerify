import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User from '../models/User.js';

const extractToken = (req) => {
  if (req.cookies?.[env.cookieName]) return req.cookies[env.cookieName];
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return null;
};

export const signToken = (user) =>
  jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

export const setSessionCookie = (res, token) => {
  res.cookie(env.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  });
};

export const clearSessionCookie = (res) => {
  res.clearCookie(env.cookieName, { path: '/' });
};

export const requireAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) return res.status(401).json({ message: 'Not signed in.' });
    if (!env.jwtSecret) return res.status(503).json({ message: 'JWT_SECRET is not configured.' });

    const payload = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ message: 'Session user no longer exists.' });
    if (!user.isActive) return res.status(403).json({ message: 'This account has been deactivated.' });
    if (user.status && user.status !== 'ACTIVE') {
      return res.status(403).json({ message: 'This account is not active yet. Finish registration approval first.' });
    }

    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ message: 'Session expired. Please sign in again.' });
  }
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Not signed in.' });
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: `Access denied. Requires role: ${roles.join(' or ')}.` });
  }
  return next();
};

// Used by public endpoints that behave differently when someone is signed in
// (the assistant, for example) but must still work for visitors.
export const optionalAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) return next();
    const payload = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(payload.sub);
    if (user && user.isActive && (!user.status || user.status === 'ACTIVE')) req.user = user;
    return next();
  } catch {
    return next();
  }
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const sameDepartment = (a, b) =>
  String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

// HODs see only their own department (case/whitespace-insensitive); admins see everything.
export const departmentScope = (user, field = 'profileSnapshot.department') =>
  user.role === 'HOD'
    ? { [field]: { $regex: `^${escapeRegex(String(user.department || '').trim())}$`, $options: 'i' } }
    : {};

export const canAccessDepartment = (user, department) =>
  user.role === 'ADMIN' || sameDepartment(department, user.department);
