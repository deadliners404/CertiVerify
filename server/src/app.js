import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import mongoose from 'mongoose';
import fs from 'node:fs';
import env from './config/env.js';

import authRoutes from './routes/authRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import { notFound, errorHandler } from './middleware/error.js';

export const createApp = () => {
  const app = express();

  app.set('trust proxy', 1);
  // Keep CSP in report-only mode so Google Fonts, inline theme initialization,
  // and PDF blob previews work reliably without risking browser lockouts.
  app.use(
    helmet({
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: {
        reportOnly: true,
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          styleSrc: ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          frameSrc: ["'self'", 'blob:'],
          objectSrc: ["'self'", 'blob:'],
          connectSrc: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'self'"],
          upgradeInsecureRequests: env.isProd ? [] : null
        }
      }
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  const allowed = new Set(
    [
      env.publicBaseUrl,
      process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`,
      process.env.VERCEL_BRANCH_URL && `https://${process.env.VERCEL_BRANCH_URL}`,
      process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      `http://localhost:${env.port}`
    ].filter(Boolean)
  );

  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowed.has(origin)) return callback(null, true);
      return callback(new Error('Origin not allowed by CORS.'));
    },
    credentials: true
  }));

  // Three simple rate limiters: general API, auth/OTP flows, and public verification.
  const makeLimiter = (max, message) =>
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max,
      standardHeaders: true,
      legacyHeaders: false,
      ...(message ? { message: { message } } : {})
    });

  const apiLimiter = makeLimiter(600);
  const authLimiter = makeLimiter(25, 'Too many attempts. Please wait a few minutes and try again.');
  const publicLimiter = makeLimiter(90, 'Too many requests. Please slow down and try again shortly.');

  // Reports the database state too, so a half-started API is obvious.
  app.get('/api/health', (req, res) => {
    const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    const database = states[mongoose.connection.readyState] || 'unknown';
    res.json({
      status: database === 'connected' ? 'UP' : 'DEGRADED',
      service: 'certiverify',
      database,
      time: new Date().toISOString()
    });
  });

  app.use('/api', apiLimiter);
  app.post('/api/auth/login', authLimiter);
  app.post('/api/auth/register', authLimiter);
  app.post('/api/auth/register/verify-otp', authLimiter);
  app.post('/api/auth/register/resend-otp', authLimiter);
  app.get('/api/auth/register/status/:token', authLimiter);
  app.post('/api/auth/forgot', authLimiter);
  app.post('/api/auth/reset', authLimiter);
  app.use('/api/public/verify', publicLimiter);
  app.post('/api/public/verify-file', publicLimiter);
  app.use('/api/ai/explain', publicLimiter);
  app.post('/api/ai/assistant', publicLimiter);

  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/student', studentRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/ai', aiRoutes);

  // Serve the built frontend from the same origin in production, so cookies
  // and CORS behave exactly as they do behind the Vite dev proxy.
  if (!process.env.VERCEL && fs.existsSync(env.webDist)) {
    app.use(express.static(env.webDist));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(env.webDist, 'index.html')));
  }

  app.use('/api', notFound);
  app.use(errorHandler);

  return app;
};

export default createApp;
