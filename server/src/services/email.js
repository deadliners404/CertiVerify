import nodemailer from 'nodemailer';
import env from '../config/env.js';

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;
  if (!env.smtp.host) return null;
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined
  });
  return transporter;
};

// Mail is best-effort: without SMTP configured the app still works and the
// message is written to the console so nothing is silently lost.
export const sendMail = async ({ to, subject, text, html, attachments }) => {
  const tx = getTransporter();
  if (!tx) {
    console.log(`[mail:console] to=${to} subject="${subject}"`);
    return { delivered: false, reason: 'SMTP not configured' };
  }
  try {
    await tx.sendMail({ from: env.smtp.from, to, subject, text, html, attachments });
    return { delivered: true };
  } catch (err) {
    console.error('[mail] send failed:', err.message);
    return { delivered: false, reason: err.message };
  }
};
