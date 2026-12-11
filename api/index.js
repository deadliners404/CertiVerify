import env from '../server/src/config/env.js';
import { connectDB, isDbConnected } from '../server/src/config/db.js';
import { ensureSigningKeys } from '../server/src/services/crypto.js';
import { createApp } from '../server/src/app.js';
import Counter from '../server/src/models/Counter.js';
import { ensureGpMirajSeed, GP_MIRAJ_SEED_KEY } from '../server/src/seed.js';
import { ensureMlTrainingSeed, ML_TRAINING_SEED_KEY } from '../server/src/services/seedMlTraining.js';

let app = null;
let dbPromise = null;
let initialized = false;

const getApp = async () => {
  if (!app) {
    if (!env.jwtSecret && !env.isProd) {
      const { randomBytes } = await import('node:crypto');
      env.jwtSecret = randomBytes(32).toString('hex');
    }
    app = createApp();
  }
  return app;
};

const ensureDb = async () => {
  if (!env.mongoUri) return { ok: false, error: 'MONGODB_URI is not configured in Vercel environment variables yet.' };
  if (initialized && isDbConnected()) {
    return { ok: true, error: null };
  }
  if (!dbPromise) {
    dbPromise = (async () => {
      await connectDB();
      await ensureSigningKeys();
      if (!initialized) {
        const seeded = Boolean(await Counter.exists({ _id: GP_MIRAJ_SEED_KEY }));
        if (!seeded) {
          await ensureGpMirajSeed({ quiet: true });
        }
        const mlSeeded = Boolean(await Counter.exists({ _id: ML_TRAINING_SEED_KEY }));
        if (!mlSeeded) {
          await ensureMlTrainingSeed({
            quiet: true,
            fastServerlessOcr: true,
            deferPdfBytes: false,
            maxPreSignedPdfs: 5
          }).catch((err) => {
            console.warn('[init] ML training seed skipped:', err.message);
          });
        }
        initialized = true;
      }
    })().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  try {
    await dbPromise;
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: err?.message || 'Database connection failed.' };
  }
};

const normalizeUrl = (req) => {
  const url = new URL(req.url || '/api', 'http://localhost');
  const sub = url.searchParams.get('__path');
  if (sub !== null) {
    url.searchParams.delete('__path');
    const qs = url.searchParams.toString();
    req.url = `/api/${sub}${qs ? `?${qs}` : ''}`;
  }
};

export default async function handler(req, res) {
  normalizeUrl(req);
  const isHealth = String(req.url || '').startsWith('/api/health');

  if (!env.mongoUri && !isHealth) {
    return res.status(503).json({
      message: 'MONGODB_URI is not configured in Vercel environment variables yet.'
    });
  }
  if (env.isProd && !env.jwtSecret && !isHealth) {
    return res.status(503).json({
      message: 'JWT_SECRET is not configured in Vercel environment variables yet.'
    });
  }

  const expressApp = await getApp();
  const dbStatus = await ensureDb();

  if (!dbStatus.ok && isHealth) {
    return res.status(503).json({
      status: 'DEGRADED',
      service: 'certiverify',
      database: 'disconnected',
      error: dbStatus.error,
      time: new Date().toISOString()
    });
  }

  if (!dbStatus.ok) {
    return res.status(503).json({
      message: `Database connection failed: ${dbStatus.error}`
    });
  }

  return expressApp(req, res);
}
