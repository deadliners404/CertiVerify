import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import mongoose from 'mongoose';
import fs from 'node:fs';
import env from './config/env.js';

import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import studentRoutes from './routes/student.js';
import staffRoutes from './routes/staff.js';
import adminRoutes from './routes/admin.js';
import aiRoutes from './routes/ai.js';
import { notFound, errorHandler } from './middleware/error.js';

export const createApp = () => {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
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

  const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 600, standardHeaders: true, legacyHeaders: false });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please wait a few minutes and try again.' }
  });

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
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);
  app.use('/api/auth/forgot', authLimiter);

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
