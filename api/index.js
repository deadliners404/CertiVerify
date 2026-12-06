import env from '../server/src/config/env.js';
import { connectDB } from '../server/src/config/db.js';
import { getSigningKeys } from '../server/src/services/crypto.js';
import { createApp } from '../server/src/app.js';
import User from '../server/src/models/User.js';
import { seedData } from '../server/src/seed.js';

let appPromise = null;

const initApp = async () => {
  if (!env.jwtSecret) {
    const { randomBytes } = await import('node:crypto');
    env.jwtSecret = randomBytes(32).toString('hex');
  }

  if (env.mongoUri) {
    await connectDB();
    getSigningKeys();
    const users = await User.estimatedDocumentCount();
    if (users === 0) {
      await seedData({ quiet: true });
    }
  } else {
    getSigningKeys();
  }

  return createApp();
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

  if (!env.mongoUri && !String(req.url || '').startsWith('/api/health')) {
    return res.status(503).json({
      message: 'MONGODB_URI is not configured in Vercel environment variables yet.'
    });
  }

  if (!appPromise) {
    appPromise = initApp().catch((err) => {
      appPromise = null;
      throw err;
    });
  }

  const app = await appPromise;
  return app(req, res);
}
