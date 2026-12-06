import fs from 'node:fs';
import path from 'node:path';
import forge from 'node-forge';
import { SignPdf } from '@signpdf/signpdf';
import { P12Signer } from '@signpdf/signer-p12';
import { plainAddPlaceholder } from '@signpdf/placeholder-plain';
import env from '../config/env.js';
import { getSigningKeys, keyFingerprint } from './crypto.js';

// Embeds a real PAdES signature inside the PDF, so the file itself proves its
// origin instead of relying on the database record alone. Adobe Reader and
// `pdfsig` both show the signature panel; changing one byte breaks it.
//
// The certificate is self-signed from the institution's own RSA key. That makes
// the signature cryptographically valid but NOT a CCA-licensed DSC — which is
// why the UI and the report must never call it "e-Sign compliant".

const P12_FILE = () => path.join(env.keysDir, 'signing-cert.p12');
const PASSPHRASE = process.env.PDF_SIGN_PASSPHRASE || 'certiverify-local-signing';

let cachedP12 = null;
let cachedP12Fingerprint = null;

const buildCertificate = () => {
  const { privateKey: privatePem, publicKey: publicPem } = getSigningKeys();
  const privateKey = forge.pki.privateKeyFromPem(privatePem);
  const publicKey = forge.pki.publicKeyFromPem(publicPem);

  const cert = forge.pki.createCertificate();
  cert.publicKey = publicKey;
  cert.serialNumber = `0${Date.now().toString(16).slice(-14)}`;
  cert.validity.notBefore = new Date(Date.now() - 24 * 60 * 60 * 1000);
  cert.validity.notAfter = new Date(Date.now() + 3 * 365 * 24 * 60 * 60 * 1000);

  const attributes = [
    { name: 'commonName', value: env.institution.name },
    { name: 'organizationName', value: env.institution.name },
    { name: 'organizationalUnitName', value: 'CertiVerify document signing' },
    { name: 'countryName', value: 'IN' },
    { name: 'stateOrProvinceName', value: 'Maharashtra' }
  ];

  cert.setSubject(attributes);
  cert.setIssuer(attributes);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, nonRepudiation: true, keyEncipherment: false },
    { name: 'extKeyUsage', emailProtection: true }
  ]);
  cert.sign(privateKey, forge.md.sha256.create());

  const p12Asn1 = forge.pkcs12.toPkcs12Asn1(privateKey, [cert], PASSPHRASE, { algorithm: '3des' });
  return Buffer.from(forge.asn1.toDer(p12Asn1).getBytes(), 'binary');
};

export const getSigningCertificate = () => {
  const fp = keyFingerprint();
  if (cachedP12 && cachedP12Fingerprint === fp) return cachedP12;

  const file = P12_FILE();
  if (!cachedP12Fingerprint && fs.existsSync(file)) {
    cachedP12 = fs.readFileSync(file);
    cachedP12Fingerprint = fp;
    return cachedP12;
  }

  fs.mkdirSync(env.keysDir, { recursive: true });
  cachedP12 = buildCertificate();
  cachedP12Fingerprint = fp;
  fs.writeFileSync(file, cachedP12, { mode: 0o600 });
  console.log('[pdf] created a self-signed signing certificate (signing-cert.p12)');
  return cachedP12;
};

export const certificateInfo = () => {
  try {
    const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(getSigningCertificate().toString('binary')), PASSPHRASE);
    const bags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || [];
    const cert = bags[0]?.cert;
    if (!cert) return null;
    return {
      subject: cert.subject.getField('CN')?.value || null,
      validFrom: cert.validity.notBefore,
      validTo: cert.validity.notAfter,
      serialNumber: cert.serialNumber,
      selfSigned: true
    };
  } catch {
    return null;
  }
};

export const signPdf = async (pdfBuffer, { name, reason, location } = {}) => {
  try {
    const withPlaceholder = plainAddPlaceholder({
      pdfBuffer,
      reason: reason || 'Official document approval',
      contactInfo: env.institution.website,
      name: name || env.institution.name,
      location: location || env.institution.address,
      signatureLength: 16384
    });

    const signer = new P12Signer(getSigningCertificate(), { passphrase: PASSPHRASE });
    const signed = await new SignPdf().sign(withPlaceholder, signer);
    return { signed: true, buffer: Buffer.from(signed) };
  } catch (err) {
    // Never block issuance because signing failed: the database signature and
    // the chain still protect the record.
    console.error('[pdf] signing failed:', err.message);
    return { signed: false, buffer: pdfBuffer, error: err.message };
  }
};
