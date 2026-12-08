import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '../..');          // .../certiverify/server
export const PROJECT_ROOT = path.resolve(ROOT, '..');      // .../certiverify

// Look in server/.env first, then the project root. Many people put the file one
// level up, and a silent miss here is very hard to diagnose from the UI.
const candidates = [path.join(ROOT, '.env'), path.join(PROJECT_ROOT, '.env')];
const found = candidates.find((file) => fs.existsSync(file));

if (found) {
  dotenv.config({ path: found });
} else {
  dotenv.config();
}

export const envFile = found || null;
export const envFileCandidates = candidates;
export const envFileExists = Boolean(found);

const clean = (v = '') => String(v || '').trim().replace(/^['"]|['"]$/g, '');
const bool = (v, d = false) => (v === undefined ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  mongoUri: String(process.env.MONGODB_URI || '').trim().replace(/^['"]|['"]$/g, ''),
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.COOKIE_NAME || 'cv_session',
  cookieSecure: bool(process.env.COOKIE_SECURE, process.env.NODE_ENV === 'production'),
  keysDir: process.env.KEYS_DIR || (process.env.VERCEL ? '/tmp/certiverify-keys' : path.join(ROOT, 'keys')),
  webDist: process.env.WEB_DIST || path.join(ROOT, '../web/dist'),
  institution: {
    name: process.env.INSTITUTION_NAME || 'Government Polytechnic, Miraj',
    shortName: process.env.INSTITUTION_SHORT || 'GPM',
    address: process.env.INSTITUTION_ADDRESS || 'Miraj, Sangli, Maharashtra 416410',
    affiliation: process.env.INSTITUTION_AFFILIATION || 'Affiliated to MSBTE, Mumbai',
    website: process.env.INSTITUTION_WEBSITE || 'gpmiraj.ac.in',
    registrar: process.env.INSTITUTION_REGISTRAR || 'Registrar'
  },
  publicBaseUrl:
    process.env.PUBLIC_BASE_URL ||
    (process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : 'http://localhost:5173'),
  smtp: {
    host: clean(process.env.SMTP_HOST),
    port: Number(clean(process.env.SMTP_PORT) || 587),
    user: clean(process.env.SMTP_USER),
    pass: clean(process.env.SMTP_PASS),
    from: clean(process.env.MAIL_FROM) || 'CertiVerify <no-reply@certiverify.local>'
  },
  ai: {
    ocrEnabled: bool(process.env.AI_OCR_ENABLED, true),
    cloudEnabled: bool(process.env.AI_CLOUD_ENABLED, false),
    cloudProvider: clean(process.env.AI_CLOUD_PROVIDER).toLowerCase() || 'gemini',
    cloudKey: clean(process.env.AI_CLOUD_KEY) || clean(process.env.GEMINI_API_KEY),
    cloudModel: clean(process.env.AI_CLOUD_MODEL)
  },
  isProd: (process.env.NODE_ENV || 'development') === 'production'
};

if (process.argv[1] && !process.argv[1].includes('check-env')) {
  if (found) {
    console.log(`[env] loaded ${found}`);
    if (env.ai.cloudEnabled && !env.ai.cloudKey) console.warn('[env] AI_CLOUD_ENABLED=true but AI_CLOUD_KEY is empty');
  } else {
    console.warn('[env] no .env file found. Looked at:');
    for (const file of candidates) console.warn(`        ${file}`);
    console.warn('[env] copy server/.env.example to server/.env and fill it in.');
  }
}

export default env;
