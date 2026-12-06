// Sends a real test email using the values in server/.env and prints the exact
// SMTP error if it fails. Run from the server folder:
//   npm run mailtest -- you@gmail.com
import nodemailer from 'nodemailer';
import env from '../config/env.js';

const to = process.argv[2];
const mask = (v) => (v ? `${v.slice(0, 3)}…${v.slice(-2)} (${v.length} chars)` : '(empty)');

console.log('\n  CertiVerify mail test\n');
console.log(`  SMTP_HOST   ${env.smtp.host || '(empty)'}`);
console.log(`  SMTP_PORT   ${env.smtp.port}`);
console.log(`  SMTP_USER   ${env.smtp.user || '(empty)'}`);
console.log(`  SMTP_PASS   ${mask(env.smtp.pass)}`);
console.log(`  MAIL_FROM   ${env.smtp.from}`);
console.log(`  secure      ${env.smtp.port === 465 ? 'yes (SSL)' : 'no (STARTTLS)'}`);
console.log('');

if (!env.smtp.host || !env.smtp.user || !env.smtp.pass) {
  console.log('  SMTP is not fully configured, so no mail can be sent.');
  console.log('  Fill SMTP_HOST, SMTP_USER and SMTP_PASS in server/.env, then restart.\n');
  process.exit(1);
}

if (!to) {
  console.log('  Give an address to send to:  npm run mailtest -- you@gmail.com\n');
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host: env.smtp.host,
  port: env.smtp.port,
  secure: env.smtp.port === 465,
  auth: { user: env.smtp.user, pass: env.smtp.pass },
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000
});

try {
  await transporter.verify();
  console.log('  Connection + login: OK');
} catch (err) {
  console.log('  Connection + login: FAILED');
  console.log(`  ${err.code || ''} ${err.response || err.message}\n`);
  console.log('  Common causes:');
  console.log('   - Gmail needs an App Password (not the normal password) and 2-Step Verification on');
  console.log('   - Brevo needs an SMTP key, not an API key');
  console.log('   - Port 465 uses SSL, port 587 uses STARTTLS — the app picks this automatically');
  console.log('   - A college network may block outbound SMTP; try a mobile hotspot\n');
  process.exit(1);
}

try {
  const info = await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject: 'CertiVerify SMTP test',
    text: 'If you can read this, outgoing mail from CertiVerify works.'
  });
  console.log(`  Message sent: ${info.messageId}`);
  console.log(`  Accepted: ${JSON.stringify(info.accepted)}`);
  console.log(`  Rejected: ${JSON.stringify(info.rejected)}`);
  console.log('\n  Check the inbox and the spam folder.\n');
  process.exit(0);
} catch (err) {
  console.log('  Sending failed:');
  console.log(`  ${err.code || ''} ${err.response || err.message}\n`);
  process.exit(1);
}
