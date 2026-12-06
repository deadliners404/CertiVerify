import crypto from 'node:crypto';
import Otp from '../models/Otp.js';
import env from '../config/env.js';
import { sendMail } from './email.js';
import { otpEmail } from './emailTemplates.js';

const hashCode = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');

// SMS costs money per message (about Rs 0.13-0.25 in India) and needs a DLT
// registration, so email is the default channel: it is effectively free with
// any SMTP account. Set OTP_CHANNEL=SMS plus provider credentials to switch.
export const otpChannel = () => {
  const configured = (process.env.OTP_CHANNEL || 'EMAIL').toUpperCase();
  if (configured === 'SMS' && process.env.SMS_PROVIDER && process.env.SMS_API_KEY) return 'SMS';
  return 'EMAIL';
};

const sendSms = async ({ to, code }) => {
  const provider = (process.env.SMS_PROVIDER || '').toLowerCase();
  try {
    if (provider === 'twilio') {
      const sid = process.env.SMS_ACCOUNT_SID;
      const body = new URLSearchParams({
        To: to,
        From: process.env.SMS_FROM || '',
        Body: `Your CertiVerify code is ${code}. It expires in 10 minutes.`
      });
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${process.env.SMS_API_KEY}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body
      });
      return { delivered: res.ok, reason: res.ok ? null : `Twilio ${res.status}` };
    }

    if (provider === 'msg91') {
      const res = await fetch('https://control.msg91.com/api/v5/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authkey: process.env.SMS_API_KEY },
        body: JSON.stringify({
          template_id: process.env.SMS_TEMPLATE_ID,
          mobile: to.replace(/\D/g, ''),
          otp: code
        })
      });
      return { delivered: res.ok, reason: res.ok ? null : `MSG91 ${res.status}` };
    }

    return { delivered: false, reason: 'No SMS provider configured.' };
  } catch (err) {
    return { delivered: false, reason: err.message };
  }
};

// Creates a fresh 6-digit code and sends it. Older unused codes are dropped so
// only the newest one works.
export const issueOtp = async ({ email, phone, purpose, registrationId = null }) => {
  const channel = otpChannel();
  const code = String(crypto.randomInt(100000, 999999));

  await Otp.deleteMany({ email, purpose, consumedAt: null });

  await Otp.create({
    email,
    purpose,
    channel,
    registrationId,
    codeHash: hashCode(code),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000)
  });

  let delivery;
  if (channel === 'SMS' && phone) {
    delivery = await sendSms({ to: phone, code });
  } else {
    const mail = otpEmail({ code, purpose });
    delivery = await sendMail({ to: email, subject: mail.subject, html: mail.html, text: mail.text });
  }

  // Without SMTP configured nothing is actually sent, so print it in development
  // to keep the flow usable offline. Never printed in production.
  if (!delivery.delivered && !env.isProd) {
    console.log(`[otp:dev] ${purpose} code for ${email}: ${code}`);
  }

  return {
    channel: channel === 'SMS' && phone ? 'SMS' : delivery.delivered ? 'EMAIL' : 'CONSOLE',
    delivered: Boolean(delivery.delivered),
    reason: delivery.reason || null,
    // Only exposed when nothing was delivered and we are not in production.
    devCode: !delivery.delivered && !env.isProd ? code : undefined
  };
};

export const verifyOtp = async ({ email, code, purpose }) => {
  const otp = await Otp.findOne({ email, purpose, consumedAt: null }).sort({ createdAt: -1 });
  if (!otp) return { ok: false, message: 'No active code. Request a new one.' };
  if (otp.expiresAt < new Date()) return { ok: false, message: 'That code expired. Request a new one.' };
  if (otp.attempts >= 5) return { ok: false, message: 'Too many attempts. Request a new code.' };

  if (hashCode(code) !== otp.codeHash) {
    otp.attempts += 1;
    await otp.save();
    const left = Math.max(0, 5 - otp.attempts);
    return { ok: false, message: `Incorrect code. ${left} attempt(s) left.` };
  }

  otp.consumedAt = new Date();
  await otp.save();
  return { ok: true };
};
