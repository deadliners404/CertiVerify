import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import env from '../config/env.js';
import SigningKey from '../models/SigningKey.js';

const PRIVATE_KEY_FILE = path.join(env.keysDir, 'signing-private.pem');
const PUBLIC_KEY_FILE = path.join(env.keysDir, 'signing-public.pem');

let cachedKeys = null;
let keysSynced = false;

const generateKeyPair = () => {
  fs.mkdirSync(env.keysDir, { recursive: true });
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  fs.writeFileSync(PRIVATE_KEY_FILE, privateKey, { mode: 0o600 });
  fs.writeFileSync(PUBLIC_KEY_FILE, publicKey, { mode: 0o644 });
  console.log('[crypto] generated a new RSA-2048 signing key pair');
  return { privateKey, publicKey };
};

// Keys are generated on first boot so a fresh clone runs with no manual setup.
export const getSigningKeys = () => {
  if (cachedKeys) return cachedKeys;

  if (process.env.CERT_PRIVATE_KEY && process.env.CERT_PUBLIC_KEY) {
    cachedKeys = {
      privateKey: process.env.CERT_PRIVATE_KEY.replace(/\\n/g, '\n'),
      publicKey: process.env.CERT_PUBLIC_KEY.replace(/\\n/g, '\n')
    };
    return cachedKeys;
  }

  if (fs.existsSync(PRIVATE_KEY_FILE) && fs.existsSync(PUBLIC_KEY_FILE)) {
    cachedKeys = {
      privateKey: fs.readFileSync(PRIVATE_KEY_FILE, 'utf8'),
      publicKey: fs.readFileSync(PUBLIC_KEY_FILE, 'utf8')
    };
    return cachedKeys;
  }

  cachedKeys = generateKeyPair();
  return cachedKeys;
};

export const keyFingerprint = () => {
  const { publicKey } = getSigningKeys();
  return crypto.createHash('sha256').update(publicKey).digest('hex').slice(0, 32);
};

// Serverless functions start with an empty /tmp directory on every cold start.
// Persisting the RSA-2048 key pair in MongoDB ensures every instance signs and
// verifies certificates with the exact same institutional key.
export const ensureSigningKeys = async () => {
  if (keysSynced && cachedKeys) return cachedKeys;

  if (process.env.CERT_PRIVATE_KEY && process.env.CERT_PUBLIC_KEY) {
    keysSynced = true;
    return getSigningKeys();
  }

  const keyId = 'institution-rsa-2048';
  const existing = await SigningKey.findById(keyId).select('+privateKey').lean();
  if (existing?.privateKey && existing?.publicKey) {
    cachedKeys = { privateKey: existing.privateKey, publicKey: existing.publicKey };
    keysSynced = true;
    return cachedKeys;
  }

  const keys = getSigningKeys();
  const fingerprint = crypto.createHash('sha256').update(keys.publicKey).digest('hex').slice(0, 32);
  try {
    await SigningKey.create({ _id: keyId, ...keys, fingerprint });
    keysSynced = true;
    return keys;
  } catch (err) {
    if (err?.code === 11000) {
      const winner = await SigningKey.findById(keyId).select('+privateKey').lean();
      if (winner?.privateKey && winner?.publicKey) {
        cachedKeys = { privateKey: winner.privateKey, publicKey: winner.publicKey };
        keysSynced = true;
        return cachedKeys;
      }
    }
    throw err;
  }
};

const canonicalize = (value) => {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        acc[key] = canonicalize(value[key]);
        return acc;
      }, {});
  }
  return value;
};

// Deterministic SHA-256 over a key-sorted payload: the same snapshot always
// produces the same digest, on any machine, in any order of insertion.
export const hashPayload = (payload) =>
  crypto.createHash('sha256').update(JSON.stringify(canonicalize(payload))).digest('hex');

export const signHash = (hash) => {
  const { privateKey } = getSigningKeys();
  const signature = crypto.sign('sha256', Buffer.from(hash, 'utf8'), privateKey).toString('base64');
  return {
    signature,
    algorithm: 'RSA-SHA256',
    keyFingerprint: keyFingerprint()
  };
};

export const verifySignature = ({ hash, signature }) => {
  try {
    const { publicKey } = getSigningKeys();
    return crypto.verify('sha256', Buffer.from(hash, 'utf8'), publicKey, Buffer.from(signature, 'base64'));
  } catch {
    return false;
  }
};

export const randomToken = () => crypto.randomBytes(24).toString('hex');

export const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

export const buildSnapshot = ({ application, issued, documentType, approver }) => ({
  documentNumber: issued.documentNumber,
  verificationToken: issued.verificationToken,
  documentTypeCode: documentType.code,
  documentTypeName: documentType.name,
  issueDate: new Date(issued.issueDate).toISOString(),
  expiresAt: issued.expiresAt ? new Date(issued.expiresAt).toISOString() : null,
  student: {
    fullName: application.profileSnapshot.fullName,
    enrollmentNo: application.profileSnapshot.enrollmentNo,
    department: application.profileSnapshot.department,
    yearOfStudy: application.profileSnapshot.yearOfStudy,
    academicYear: application.profileSnapshot.academicYear
  },
  formData: application.formData || {},
  approvedBy: approver ? `${approver.username} (${approver.role})` : null,
  institution: env.institution.name
});
