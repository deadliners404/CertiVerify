import { getSigningKeys, keyFingerprint } from '../services/crypto.js';

getSigningKeys();
console.log('Signing keys ready. Public key fingerprint:', keyFingerprint());
