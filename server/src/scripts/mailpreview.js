// Writes every transactional email to one HTML file so you can look at them in
// a browser before sending anything. Run from the server folder:
//   npm run mailpreview
import fs from 'node:fs';
import path from 'node:path';
import env from '../config/env.js';
import {
  otpEmail, registrationReceivedEmail, registrationApprovedEmail,
  registrationRejectedEmail, documentIssuedEmail, documentRejectedEmail, welcomeEmail
} from '../services/emailTemplates.js';

const samples = [
  otpEmail({ code: '482913', purpose: 'REGISTER' }),
  otpEmail({ code: '771204', purpose: 'RESET' }),
  registrationReceivedEmail({ fullName: 'Sairaj Ghadage', token: 'REG-2026-A1B2C3D4', department: 'Computer Engineering' }),
  registrationApprovedEmail({ fullName: 'Sairaj Ghadage', username: 'sairaj', token: 'REG-2026-A1B2C3D4', department: 'Computer Engineering' }),
  registrationRejectedEmail({ fullName: 'Sairaj Ghadage', token: 'REG-2026-A1B2C3D4', department: 'Computer Engineering', remarks: 'The uploaded photo is unclear. Please apply again with a recent passport photo.' }),
  documentIssuedEmail({ fullName: 'Sairaj Ghadage', documentTypeName: 'Bonafide Certificate', documentNumber: 'BONA/2026/0001', department: 'Computer Engineering', verifyUrl: `${env.publicBaseUrl}/verify/demo-token` }),
  documentRejectedEmail({ fullName: 'Sairaj Ghadage', documentTypeName: 'Character Certificate', remarks: 'The uploaded ID card does not match the declared name.' }),
  welcomeEmail({ fullName: 'Sairaj Ghadage', username: 'sairaj' })
];

const sections = samples
  .map(
    (mail) => `
    <section style="margin:0 0 40px;">
      <p style="font:600 12px/1.4 system-ui;color:#6b7f9b;letter-spacing:.08em;text-transform:uppercase;margin:0 0 10px;">
        Subject: ${mail.subject}
      </p>
      <iframe srcdoc="${mail.html.replace(/"/g, '&quot;')}"
              style="width:100%;height:900px;border:1px solid #e6eaf2;border-radius:12px;background:#f4f6fb;"></iframe>
    </section>`
  )
  .join('');

const page = `<!doctype html><html><head><meta charset="utf-8"><title>CertiVerify email previews</title></head>
<body style="margin:0;padding:32px;background:#fff;font-family:system-ui,-apple-system,Segoe UI,sans-serif;">
  <h1 style="font-size:20px;margin:0 0 6px;">CertiVerify — email previews</h1>
  <p style="margin:0 0 28px;color:#6b7f9b;font-size:13px;">${samples.length} templates, rendered from the same code the app sends.</p>
  ${sections}
</body></html>`;

const out = path.join(process.cwd(), 'mail-preview.html');
fs.writeFileSync(out, page);
console.log(`Wrote ${samples.length} previews to ${out}`);
console.log('Open it in a browser.');
