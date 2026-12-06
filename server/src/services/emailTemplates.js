import env from '../config/env.js';

// Transactional email templates.
// Rules that keep these working in real inboxes: tables instead of flex/grid,
// inline styles only, no external CSS, no web fonts, 600px max width, and a
// plain-text alternative for clients that block HTML.

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const INK = '#0d1521';
const BRAND = '#5b52e0';
const VIOLET = '#8b5cf6';
const MUTED = '#6b7f9b';
const LINE = '#e6eaf2';
const PAGE = '#f4f6fb';

const button = (label, href) => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 6px;">
    <tr>
      <td align="center" bgcolor="${BRAND}" style="border-radius:10px;background-color:${BRAND};">
        <a href="${esc(href)}" target="_blank"
           style="display:inline-block;padding:13px 26px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">
          ${esc(label)}
        </a>
      </td>
    </tr>
  </table>`;

const detailsTable = (rows = []) => {
  if (!rows.length) return '';
  const body = rows
    .map(
      ([label, value], index) => `
      <tr>
        <td style="padding:9px 0;${index ? `border-top:1px solid ${LINE};` : ''}font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:13px;color:${MUTED};width:44%;vertical-align:top;">
          ${esc(label)}
        </td>
        <td style="padding:9px 0;${index ? `border-top:1px solid ${LINE};` : ''}font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:13px;color:${INK};font-weight:600;text-align:right;vertical-align:top;">
          ${esc(value)}
        </td>
      </tr>`
    )
    .join('');

  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
         style="margin:22px 0 6px;background:#fbfcfe;border:1px solid ${LINE};border-radius:12px;">
    <tr><td style="padding:6px 16px 10px;">${body}</td></tr>
  </table>`;
};

const badge = (label, tone = 'brand') => {
  const tones = {
    brand: { bg: '#eef0ff', fg: '#4338ca' },
    green: { bg: '#e8f8f0', fg: '#047857' },
    red: { bg: '#fdecef', fg: '#b42318' },
    amber: { bg: '#fef6e7', fg: '#92400e' }
  };
  const t = tones[tone] || tones.brand;
  return `<span style="display:inline-block;padding:5px 11px;border-radius:999px;background:${t.bg};color:${t.fg};font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;">${esc(label)}</span>`;
};

export const layout = ({ preheader = '', heading, intro, content = '', cta, footerNote = '', tone = 'brand' }) => `
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${esc(heading)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>

  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${PAGE};padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(13,21,33,0.08);">

          <!-- header -->
          <tr>
            <td style="background:${INK};padding:22px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td>
                    <span style="display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:9px;background:${BRAND};color:#ffffff;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;vertical-align:middle;">C</span>
                    <span style="margin-left:10px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;color:#ffffff;letter-spacing:-0.01em;vertical-align:middle;">CertiVerify</span>
                  </td>
                  <td align="right" style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:10.5px;color:#93a4bd;letter-spacing:.08em;text-transform:uppercase;">
                    ${esc(env.institution.shortName || 'Document office')}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr><td style="height:3px;background:${BRAND};background-image:linear-gradient(90deg,${BRAND},${VIOLET});font-size:0;line-height:0;">&nbsp;</td></tr>

          <!-- body -->
          <tr>
            <td style="padding:32px 28px 8px;">
              ${tone !== 'brand' ? badge(tone === 'green' ? 'Approved' : tone === 'red' ? 'Rejected' : 'Action needed', tone) : ''}
              <h1 style="margin:${tone !== 'brand' ? '14px' : '0'} 0 10px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:22px;line-height:1.3;font-weight:700;color:${INK};letter-spacing:-0.01em;">
                ${esc(heading)}
              </h1>
              <p style="margin:0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.65;color:${MUTED};">
                ${intro}
              </p>
              ${content}
              ${cta ? button(cta.label, cta.href) : ''}
            </td>
          </tr>

          <!-- footer -->
          <tr>
            <td style="padding:26px 28px 30px;">
              <div style="border-top:1px solid ${LINE};padding-top:16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;line-height:1.6;color:#93a4bd;">
                ${footerNote ? `<p style="margin:0 0 14px;">${footerNote}</p>` : ''}
                <p style="margin:0 0 4px;color:#8194b3;">${esc(env.institution.address)}</p>
                <p style="margin:0;">This is an automated message. Please do not reply to it.</p>
              </div>
            </td>
          </tr>
        </table>

        <p style="margin:14px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:10.5px;color:#a6b6cf;">
          Sent by CertiVerify · ${esc(env.institution.name)} · ${esc(env.institution.website)}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

const codeBlock = (code) => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:24px 0 4px;">
    <tr>
      <td align="center" style="background:#f6f8fd;border:1px solid ${LINE};border-radius:12px;padding:20px 12px;">
        <p style="margin:0 0 8px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:10.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#93a4bd;">
          Your code
        </p>
        <p style="margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:.34em;color:${INK};">
          ${esc(code)}
        </p>
      </td>
    </tr>
  </table>`;

// ---------------------------------------------------------------- templates
export const otpEmail = ({ code, purpose }) => {
  const isReset = purpose === 'RESET';
  const heading = isReset ? 'Reset your password' : 'Verify your email';
  const intro = isReset
    ? 'Enter this code on the reset page. It works once and expires in 10 minutes.'
    : 'Enter this code to finish your registration. It expires in 10 minutes.';

  return {
    subject: isReset ? `${code} is your CertiVerify reset code` : `${code} is your CertiVerify verification code`,
    html: layout({
      preheader: `Your code is ${code}. It expires in 10 minutes.`,
      heading,
      intro,
      content: codeBlock(code) + detailsTable([['Expires in', '10 minutes'], ['Valid for', 'one use']]),
      footerNote: 'If you did not ask for this, you can ignore this email — nobody can use the code without access to your inbox.'
    }),
    text: `${heading}\n\nYour code is ${code}. It expires in 10 minutes.\n\nIf you did not ask for this, ignore this email.\n\n${env.institution.name}`
  };
};

export const registrationReceivedEmail = ({ fullName, token, department }) => ({
  subject: 'Your registration is with your department HOD',
  html: layout({
    preheader: `Token ${token} — waiting for HOD approval`,
    heading: `Thanks, ${fullName.split(' ')[0]}`,
    intro: 'Your email is verified. Your registration is now waiting for approval from your department HOD. You will be able to sign in once it is approved.',
    content:
      detailsTable([
        ['Tracking token', token],
        ['Department', department],
        ['Status', 'Waiting for HOD approval']
      ]) +
      `<p style="margin:18px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:12.5px;line-height:1.6;color:${MUTED};">
         Keep the token — you can check the status any time without signing in.
       </p>`,
    cta: { label: 'Check registration status', href: `${env.publicBaseUrl}/register/status/${token}` }
  }),
  text: `Hello ${fullName},\n\nYour email is verified. Your registration (${token}) is now with the ${department} HOD.\n\nCheck status: ${env.publicBaseUrl}/register/status/${token}\n\n${env.institution.name}`
});

export const registrationApprovedEmail = ({ fullName, username, token, department }) => ({
  subject: 'Your CertiVerify account is approved',
  html: layout({
    preheader: 'You can sign in now',
    heading: 'Your account is ready',
    intro: `${fullName}, your registration was approved by the ${department} department. You can sign in with the username and password you chose.`,
    tone: 'green',
    content: detailsTable([
      ['Username', username],
      ['Department', department],
      ['Token', token]
    ]),
    cta: { label: 'Sign in', href: `${env.publicBaseUrl}/login` }
  }),
  text: `Hello ${fullName},\n\nYour registration (${token}) was approved by the ${department} department.\nUsername: ${username}\nSign in: ${env.publicBaseUrl}/login\n\n${env.institution.name}`
});

export const registrationRejectedEmail = ({ fullName, token, department, remarks }) => ({
  subject: 'Your CertiVerify registration was not approved',
  html: layout({
    preheader: 'The reason is inside',
    heading: 'Registration not approved',
    intro: `The ${department} department could not approve your registration. The reason is recorded below.`,
    tone: 'red',
    content: detailsTable([
      ['Token', token],
      ['Department', department],
      ['Reason', remarks]
    ]),
    footerNote: 'If you think this is a mistake, contact the department office with your token.'
  }),
  text: `Hello ${fullName},\n\nYour registration (${token}) was not approved.\nReason: ${remarks}\n\nContact the ${department} office if you think this is a mistake.\n\n${env.institution.name}`
});

export const documentIssuedEmail = ({ fullName, documentTypeName, documentNumber, department, verifyUrl }) => ({
  subject: `${documentTypeName} issued — ${documentNumber}`,
  html: layout({
    preheader: `${documentNumber} is attached and ready to verify`,
    heading: 'Your document is ready',
    intro: `${fullName}, your ${documentTypeName} has been approved and issued. The signed PDF is attached to this email.`,
    tone: 'green',
    content:
      detailsTable([
        ['Document', documentTypeName],
        ['Number', documentNumber],
        ['Department', department]
      ]) +
      `<p style="margin:18px 0 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:12.5px;line-height:1.6;color:${MUTED};">
         Anyone can check it with the document number or the QR code on the PDF — no account needed.
       </p>`,
    cta: { label: 'Verify this document', href: verifyUrl }
  }),
  text: `Hello ${fullName},\n\nYour ${documentTypeName} (${documentNumber}) has been issued. The PDF is attached.\nVerify: ${verifyUrl}\n\n${env.institution.name}`
});

export const documentRejectedEmail = ({ fullName, documentTypeName, remarks }) => ({
  subject: `${documentTypeName} application not approved`,
  html: layout({
    preheader: 'The reason is inside',
    heading: 'Application not approved',
    intro: `${fullName}, your application for a ${documentTypeName} was not approved.`,
    tone: 'red',
    content: detailsTable([
      ['Document', documentTypeName],
      ['Reason', remarks]
    ]),
    cta: { label: 'Open my applications', href: `${env.publicBaseUrl}/student/applications` },
    footerNote: 'You can correct the details and apply again at any time.'
  }),
  text: `Hello ${fullName},\n\nYour ${documentTypeName} application was not approved.\nReason: ${remarks}\n\n${env.institution.name}`
});

export const welcomeEmail = ({ fullName, username }) => ({
  subject: 'Welcome to CertiVerify',
  html: layout({
    preheader: 'Your account is active',
    heading: 'Welcome aboard',
    intro: `Hello ${fullName}, your account is active. You can apply for documents and download them the moment they are approved.`,
    content: detailsTable([['Username', username]]),
    cta: { label: 'Open the portal', href: `${env.publicBaseUrl}/login` }
  }),
  text: `Hello ${fullName},\n\nYour account is active. Username: ${username}\n\n${env.publicBaseUrl}/login`
});
