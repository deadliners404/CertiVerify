import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import env from '../config/env.js';

// Certificate layout: navy double border, institution header, reference row,
// maroon title, justified body with bold values, then a footer strip with the
// QR code, the seal and the signature panel.

const NAVY = '#1b2e4b';
const MAROON = '#b91c1c';
const GREEN = '#0f7a4a';
const GREY = '#5b6b82';
const LIGHT = '#e6eaf2';

const formatDate = (value) =>
  new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });

const fill = (text, context) =>
  String(text || '').replace(/\{\{\s*([\w:.]+)\s*\}\}/g, (match, key) => {
    if (key.startsWith('field:')) {
      const value = context.formData?.[key.slice(6)];
      return value === undefined || value === null || value === '' ? '—' : String(value);
    }
    const value = context[key];
    return value === undefined || value === null || value === '' ? match : String(value);
  });

// Draws a paragraph where every substituted value is bold, like the printed
// certificates the office already uses.
const drawRichParagraph = (doc, paragraph, context, { width, x }) => {
  const parts = String(paragraph).split(/(\{\{[^}]+\}\})/g).filter((part) => part !== '');
  doc.font('Helvetica').fontSize(10.5).fillColor('#111827');

  parts.forEach((part, index) => {
    const isPlaceholder = /^\{\{[^}]+\}\}$/.test(part);
    const text = isPlaceholder ? fill(part, context) : part;
    if (!text) return;

    doc.font(isPlaceholder ? 'Helvetica-Bold' : 'Helvetica');
    doc.text(text, {
      width,
      x,
      continued: index < parts.length - 1,
      align: 'left',
      lineGap: 3
    });
  });
};

const drawFrame = (doc) => {
  const { width, height } = doc.page;
  doc.lineWidth(1.6).strokeColor(NAVY).rect(24, 24, width - 48, height - 48).stroke();
  doc.lineWidth(0.6).strokeColor(NAVY).rect(32, 32, width - 64, height - 64).stroke();
};

const drawHeader = (doc, documentType) => {
  const { width } = doc.page;

  doc.font('Helvetica-Bold').fontSize(17).fillColor(NAVY)
    .text(env.institution.name.toUpperCase(), 48, 56, { width: width - 96, align: 'center' });

  doc.font('Helvetica').fontSize(8.4).fillColor(GREY)
    .text(env.institution.address, 48, 78, { width: width - 96, align: 'center' });

  doc.moveTo(48, 94).lineTo(width - 48, 94).lineWidth(1).strokeColor(NAVY).stroke();
};

export const generateDocumentPdf = async ({ application, issued, documentType, qrPayload, photo = null }) => {
  const context = {
    fullName: application.profileSnapshot.fullName,
    enrollmentNo: application.profileSnapshot.enrollmentNo,
    department: application.profileSnapshot.department,
    yearOfStudy: application.profileSnapshot.yearOfStudy,
    academicYear: application.profileSnapshot.academicYear,
    documentNumber: issued.documentNumber,
    documentTypeName: documentType.name,
    issueDate: formatDate(issued.issueDate),
    expiresAt: issued.expiresAt ? formatDate(issued.expiresAt) : null,
    institutionName: env.institution.name,
    institutionAddress: env.institution.address,
    formData: application.formData || {}
  };

  const qrDataUrl = await QRCode.toDataURL(qrPayload, { margin: 0, width: 360, errorCorrectionLevel: 'M' });
  const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');

  const doc = new PDFDocument({
    size: 'A4',
    margin: 48,
    info: {
      Title: `${documentType.name} — ${context.fullName}`,
      Author: env.institution.name,
      Subject: `${documentType.name} ${issued.documentNumber}`,
      Keywords: `certiverify;${issued.documentNumber};${issued.verificationToken}`,
      // Proof travels with the file, so a printed copy can be checked without
      // trusting the database that produced it.
      Creator: `CertiVerify | token=${issued.verificationToken} | sha256=${issued.documentHash || 'n/a'} | sig=${issued.signatureAlgorithm || 'n/a'}`
    }
  });

  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const { width } = doc.page;
  drawFrame(doc);
  drawHeader(doc, documentType);

  // reference row
  let y = 108;
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#111827')
    .text(`Ref No: ${issued.documentNumber}`, 48, y, { width: 260, align: 'left' });
  doc.font('Helvetica-Bold').fontSize(9.5)
    .text(`Date: ${formatDate(issued.issueDate)}`, width - 308, y, { width: 260, align: 'right' });

  // title
  const showPhoto = Boolean(documentType?.includePhoto && photo);
  const titleWidthMax = showPhoto ? width - 176 : width - 96;
  y = 146;
  const title = (documentType.template?.title || documentType.name).toUpperCase();
  doc.font('Helvetica-Bold').fontSize(16).fillColor(MAROON)
    .text(title, 48, y, { width: titleWidthMax, align: 'center' });

  const titleWidth = Math.min(titleWidthMax, doc.widthOfString(title));
  const titleCenter = 48 + titleWidthMax / 2;
  doc.moveTo(titleCenter - titleWidth / 2, y + 21).lineTo(titleCenter + titleWidth / 2, y + 21)
    .lineWidth(0.8).strokeColor(MAROON).stroke();

  if (documentType.template?.subtitle) {
    doc.font('Helvetica-Oblique').fontSize(8.6).fillColor(GREY)
      .text(documentType.template.subtitle, 48, y + 28, { width: titleWidthMax, align: 'center' });
    y += 14;
  }

  if (showPhoto) {
    const px = width - 48 - 66;
    const py = 132;
    try {
      doc.rect(px - 2, py - 2, 70, 84).lineWidth(0.8).strokeColor('#c3cfdf').stroke();
      doc.image(photo, px, py, { fit: [66, 80], align: 'center', valign: 'center' });
    } catch {
      /* ignore invalid photo buffer */
    }
  }

  // body
  y = showPhoto ? 226 : 196;
  const paragraphs = documentType.template?.bodyParagraphs?.length
    ? documentType.template.bodyParagraphs
    : ['This is to certify that {{fullName}}, bearing Enrollment No. {{enrollmentNo}}, is a genuine and bonafide student of this institution studying in {{yearOfStudy}} ({{department}}) during the Academic Year {{academicYear}}.'];

  for (const paragraph of paragraphs) {
    doc.y = y;
    drawRichParagraph(doc, paragraph, context, { width: width - 96, x: 48 });
    y = doc.y + 16;
    if (y > 600) break;
  }

  // ---- footer strip -------------------------------------------------------
  const stripTop = 632;
  doc.moveTo(48, stripTop).lineTo(width - 48, stripTop).lineWidth(0.6).strokeColor(LIGHT).stroke();

  // QR
  const qrSize = 86;
  doc.image(qrBuffer, 48, stripTop + 18, { width: qrSize, height: qrSize });
  doc.font('Helvetica').fontSize(7).fillColor(GREY)
    .text('Scan to Verify Authenticity', 48, stripTop + 18 + qrSize + 5, { width: qrSize + 20, align: 'center' });

  // seal
  const sealCx = 226;
  const sealCy = stripTop + 60;
  doc.circle(sealCx, sealCy, 42).lineWidth(0.8).strokeColor('#c3cfdf').stroke();
  doc.circle(sealCx, sealCy, 36).lineWidth(0.5).strokeColor('#dfe6f0').stroke();
  doc.font('Helvetica').fontSize(6).fillColor('#93a4bd')
    .text('OFFICIAL', sealCx - 34, sealCy - 20, { width: 68, align: 'center' });
  doc.font('Helvetica').fontSize(6).fillColor('#93a4bd')
    .text('EMBLEM', sealCx - 34, sealCy - 11, { width: 68, align: 'center' });
  doc.font('Helvetica').fontSize(6).fillColor('#93a4bd')
    .text('SEAL', sealCx - 34, sealCy - 2, { width: 68, align: 'center' });
  doc.font('Helvetica-Bold').fontSize(7).fillColor(GREY)
    .text(env.institution.shortName || 'INSTITUTION', sealCx - 34, sealCy + 12, { width: 68, align: 'center' });

  // signature panel
  const panelX = 330;
  const panelW = width - 48 - panelX;
  const panelY = stripTop + 16;
  const panelH = 108;

  doc.roundedRect(panelX, panelY, panelW, panelH, 4).lineWidth(0.9).strokeColor(GREEN).stroke();
  doc.roundedRect(panelX, panelY, panelW, 17, 4).fill(GREEN);

  doc.font('Helvetica-Bold').fontSize(7.6).fillColor('#ffffff')
    .text('DIGITALLY SIGNED', panelX + 8, panelY + 5, { width: panelW - 16 });

  const signedAt = new Date(issued.issueDate).toLocaleString('en-IN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  const rows = [
    ['Signed by', documentType.template?.signatoryRole || 'Principal'],
    ['Issuer', env.institution.name],
    ['Date', signedAt],
    ['Algorithm', issued.signatureAlgorithm || 'RSA-SHA256'],
    ['Key', `${(issued.signingKeyFingerprint || 'n/a').slice(0, 16)}…`],
    ['Ref', issued.documentNumber]
  ];

  let rowY = panelY + 22;
  for (const [label, value] of rows) {
    doc.font('Helvetica').fontSize(6.6).fillColor(GREY).text(`${label}:`, panelX + 8, rowY, { width: 46 });
    doc.font('Helvetica-Bold').fontSize(6.8).fillColor('#111827')
      .text(String(value), panelX + 56, rowY, { width: panelW - 64, lineBreak: false, ellipsis: true });
    rowY += 12;
  }

  // note
  doc.font('Helvetica-Oblique').fontSize(6.8).fillColor('#8a97ab')
    .text(
      documentType.template?.footerNote ||
        `Note: This document is system-generated and digitally signed with the institution's ${issued.signatureAlgorithm || 'RSA-SHA256'} key. Verify at ${qrPayload}`,
      48,
      766,
      { width: width - 96, align: 'center', height: 22, ellipsis: true }
    );

  doc.end();
  return finished;
};
