import crypto from 'node:crypto';
import sharp from 'sharp';

const escapePdfLiteral = (text) =>
  String(text || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

const escapeXml = (str) =>
  String(str || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const CARD_PALETTES = ['#0f766e', '#1d4ed8', '#7c3aed', '#b45309', '#be185d'];

/**
 * Deterministic RGB paper grain buffer so synthetic document scans carry natural
 * scanner texture across all blocks (preventing artificial solid-white CV skew)
 * and distinct photographic detail.
 */
const buildPaperGrainLayer = (width, height, seedStr) => {
  const raw = Buffer.alloc(width * height * 3);
  const hash = crypto.createHash('sha256').update(String(seedStr || 'grain')).digest();
  let state = hash.readUInt32LE(0) || 1337;

  for (let i = 0; i < raw.length; i += 3) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const delta = ((state >>> 24) & 0x0f) - 7; // subtle +/- 7 intensity paper noise
    raw[i] = 242 + delta;
    raw[i + 1] = 244 + delta;
    raw[i + 2] = 247 + delta;
  }

  return sharp(raw, { raw: { width, height, channels: 3 } });
};

/**
 * Generate a unique geometric visual crest / badge pattern per student seed so
 * unrelated students' genuine ID card scans produce well-separated pHashes.
 */
const buildStudentVisualMarks = (seedStr, width, height, accentHex) => {
  const hash = crypto.createHash('sha256').update(String(seedStr || 'student')).digest();
  const bx = width - 160;
  const by = 104;
  const rects = [];

  for (let r = 0; r < 5; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      const bit = hash[(r * 5 + c) % hash.length] & 1;
      if (bit) {
        rects.push(
          `<rect x="${bx + 12 + c * 20}" y="${by + 12 + r * 20}" width="16" height="16" rx="3" fill="${accentHex}" fill-opacity="${0.22 + ((r + c) % 3) * 0.22}"/>`
        );
      }
    }
  }

  const waveY = height - 66 + (hash[0] % 14);
  return `
    <rect x="${bx}" y="${by}" width="122" height="122" rx="10" fill="#f1f5f9" stroke="${accentHex}" stroke-width="2"/>
    ${rects.join('')}
    <rect x="36" y="${waveY}" width="${120 + (hash[1] % 160)}" height="10" rx="5" fill="${accentHex}" fill-opacity="0.35"/>
  `;
};

/**
 * Build a minimal, valid PDF 1.4 document with clean BT/ET text streams
 * (readable directly by both Python pdf-stream-parser OCR and PDF viewers).
 * Can optionally embed incremental %%EOF revisions and editor tool metadata
 * to simulate tampered / post-processed PDFs.
 */
export const buildTextPdfBuffer = ({
  lines = [],
  title = 'Academic Supporting Document',
  author = 'Government Polytechnic, Miraj',
  creator = 'GP Miraj Student Portal',
  producer = 'Academic ERP PDF Generator',
  revisions = 1
} = {}) => {
  const ops = ['BT', '/F1 11 Tf', '48 760 Td', '16 TL'];
  lines.forEach((line, idx) => {
    const escaped = escapePdfLiteral(line);
    ops.push(idx === 0 ? `(${escaped}) Tj` : `T* (${escaped}) Tj`);
  });
  ops.push('ET');
  const stream = ops.join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    `6 0 obj\n<< /Title (${escapePdfLiteral(title)}) /Author (${escapePdfLiteral(author)}) /Creator (${escapePdfLiteral(creator)}) /Producer (${escapePdfLiteral(producer)}) >>\nendobj\n`
  ];

  const header = '%PDF-1.4\n';
  const offsets = [];
  let cursor = Buffer.byteLength(header, 'latin1');
  const parts = [header];

  for (const obj of objects) {
    offsets.push(cursor);
    parts.push(obj);
    cursor += Buffer.byteLength(obj, 'latin1');
  }

  const xrefPos = cursor;
  const xrefLines = ['xref', `0 ${objects.length + 1}`, '0000000000 65535 f '];
  for (const offset of offsets) {
    xrefLines.push(`${String(offset).padStart(10, '0')} 00000 n `);
  }
  xrefLines.push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>`,
    `startxref\n${xrefPos}`,
    '%%EOF\n'
  );
  parts.push(xrefLines.join('\n'));

  const extraRevisions = Math.max(0, Number(revisions) - 1);
  for (let i = 0; i < extraRevisions; i += 1) {
    parts.push(
      `% Incremental document edit ${i + 2}\n` +
        `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\n` +
        `startxref\n${xrefPos}\n%%EOF\n`
    );
  }

  return Buffer.from(parts.join(''), 'latin1');
};

/**
 * Build a synthetic JPEG scan of a student ID / verification slip.
 * When `tampered: true`, splices a re-compressed block and embeds
 * Photoshop EXIF software tags to trigger ELA and metadata forensics.
 */
export const buildCardImageBuffer = async ({
  lines = [],
  seed = 'card',
  paletteIdx = 0,
  tampered = false,
  lowResolution = false,
  editorSoftware = 'Adobe Photoshop CC 2025'
} = {}) => {
  const width = lowResolution ? 420 : 680;
  const height = lowResolution ? 260 : 440;
  const pad = lowResolution ? 14 : 22;
  const headerSize = lowResolution ? 15 : 21;
  const bodySize = lowResolution ? 11 : 16;
  const lineGap = lowResolution ? 22 : 32;
  const startY = lowResolution ? 64 : 108;
  const accent = CARD_PALETTES[Math.abs(paletteIdx) % CARD_PALETTES.length];

  const textNodes = lines
    .slice(0, 8)
    .map((line, idx) => {
      const isHeading = idx === 0;
      const y = isHeading ? (lowResolution ? 40 : 60) : startY + (idx - 1) * lineGap;
      const size = isHeading ? headerSize : bodySize;
      const weight = isHeading || idx === 1 ? 'bold' : 'normal';
      const fill = isHeading ? '#ffffff' : idx === 1 ? accent : '#0f172a';
      return `<text x="${pad + 14}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${escapeXml(line)}</text>`;
    })
    .join('\n');

  const visualBadge = lowResolution ? '' : buildStudentVisualMarks(seed, width, height, accent);

  const overlaySvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect x="${pad}" y="${pad}" width="${width - pad * 2}" height="${height - pad * 2}" rx="10" fill="none" stroke="${accent}" stroke-width="2.5"/>
      <rect x="${pad}" y="${pad}" width="${width - pad * 2}" height="${lowResolution ? 34 : 52}" rx="8" fill="${accent}"/>
      ${visualBadge}
      ${textNodes}
    </svg>
  `.trim();

  const overlayPng = await sharp(Buffer.from(overlaySvg)).png().toBuffer();

  // For tampered images keep the background smoother and splice a jagged high-frequency
  // re-compressed patch so block-level ELA and spatial Laplacian noise CV spike naturally.
  const composed = buildPaperGrainLayer(width, height, seed).composite([
    { input: overlayPng, top: 0, left: 0 }
  ]);

  if (lowResolution) {
    return composed.blur(1.1).jpeg({ quality: 68 }).toBuffer();
  }

  if (!tampered) {
    // Quality 82 vs Python's quality-90 ELA baseline keeps natural ela_mean (~2-4) with low regional CV.
    return composed.jpeg({ quality: 82 }).toBuffer();
  }

  // Smooth genuine base saved cleanly at high quality so unedited blocks have minimal ELA.
  const smoothBg = await sharp({
    create: { width, height, channels: 3, background: { r: 248, g: 250, b: 252 } }
  })
    .composite([{ input: overlayPng, top: 0, left: 0 }])
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    .toBuffer();

  // High-frequency chroma/luma splice block (1px RGB interference + sharp stamp)
  // so 4:2:0 JPEG recompression & 3x3 Laplacian variance diverge sharply from genuine blocks.
  const patchW = 220;
  const patchH = 110;
  const patchRaw = Buffer.alloc(patchW * patchH * 3);
  for (let py = 0; py < patchH; py += 1) {
    for (let px = 0; px < patchW; px += 1) {
      const idx = (py * patchW + px) * 3;
      const alt = ((px ^ py) & 1) === 1;
      patchRaw[idx] = alt ? 255 : 0;
      patchRaw[idx + 1] = alt ? 0 : 255;
      patchRaw[idx + 2] = alt ? 255 : 15;
    }
  }
  const patchSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${patchW}" height="${patchH}">
      <rect x="4" y="4" width="${patchW - 8}" height="${patchH - 8}" fill="rgba(255,255,255,0.45)" stroke="#e11d48" stroke-width="3"/>
      <text x="12" y="44" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="bold" fill="#881337">ALTERED RECORD STAMP</text>
      <text x="12" y="76" font-family="Arial, Helvetica, sans-serif" font-size="12" font-weight="bold" fill="#9f1239">OVERWRITTEN REGISTRY</text>
    </svg>
  `.trim();
  const patchOverlay = await sharp(Buffer.from(patchSvg)).png().toBuffer();
  const patchBuffer = await sharp(patchRaw, { raw: { width: patchW, height: patchH, channels: 3 } })
    .composite([{ input: patchOverlay, top: 0, left: 0 }])
    .png()
    .toBuffer();

  return sharp(smoothBg)
    .composite([{ input: patchBuffer, top: 295, left: 420 }])
    .withExif({ IFD0: { Software: editorSoftware } })
    .jpeg({ quality: 99, chromaSubsampling: '4:4:4' })
    .toBuffer();
};
