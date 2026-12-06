import env from './config/env.js';
import { connectDB, isMemoryDb } from './config/db.js';
import { ensureSigningKeys } from './services/crypto.js';
import { createApp } from './app.js';
import User from './models/User.js';
import { seedData } from './seed.js';


// The OCR engine runs in a worker thread inside the API process. A blocked
// language-model download (or a corrupted one) makes that thread emit "error"
// with no listener, which Node turns into an uncaught exception and would take
// the whole API down. Swallow exactly that case; everything else still exits.
process.on('uncaughtException', (err) => {
  const text = `${err?.message || ''} ${err?.stack || ''}`;
  const looksLikeOcrWorker = /worker/i.test(text) && /tesseract|ocr|language|traineddata/i.test(text);

  console.error('[uncaught]', err);
  if (looksLikeOcrWorker) {
    console.warn('[ocr] the OCR worker crashed. The API stays up; uploads will report OCR as unavailable.');
    return;
  }
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});

const start = async () => {
  if (!env.jwtSecret) {
    if (env.isProd) {
      console.error('[fatal] JWT_SECRET is not set. Set it before running in production.');
      process.exit(1);
    }
    // Development convenience: a random secret per boot means `npm run dev`
    // works with no .env file. Sessions end when the server restarts.
    const { randomBytes } = await import('node:crypto');
    env.jwtSecret = randomBytes(32).toString('hex');
    console.warn('[warn] JWT_SECRET not set — using a random development secret. Set it in .env to keep sessions across restarts.');
  }

  await connectDB();
  await ensureSigningKeys();

  // With the in-memory database every restart starts empty, so seed demo data.
  if (isMemoryDb()) {
    const users = await User.estimatedDocumentCount();
    if (users === 0) {
      console.log('[seed] empty in-memory database, creating demo data');
      await seedData({ quiet: true });
    }
  }

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[api] listening on http://localhost:${env.port}`);
    if (isMemoryDb()) console.log('[api] using in-memory MongoDB — data resets on restart');
  });
};

start().catch((err) => {
  console.error('[fatal]', err);
  process.exit(1);
});
