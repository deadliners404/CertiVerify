import sharp from 'sharp';

const EDITOR_SIGNATURES = ['photoshop', 'gimp', 'pixlr', 'canva', 'lightroom', 'affinity', 'paint.net'];

const blockDiffs = (before, after, width, height, blockSize = 8) => {
  const blocksX = Math.max(1, Math.floor(width / blockSize));
  const blocksY = Math.max(1, Math.floor(height / blockSize));
  const means = [];
  let globalSum = 0;

  for (let by = 0; by < blocksY; by += 1) {
    for (let bx = 0; bx < blocksX; bx += 1) {
      let sum = 0;
      for (let y = 0; y < blockSize; y += 1) {
        const rowOffset = (by * blockSize + y) * width + bx * blockSize;
        for (let x = 0; x < blockSize; x += 1) {
          sum += Math.abs(before[rowOffset + x] - after[rowOffset + x]);
        }
      }
      globalSum += sum;
      means.push(sum / (blockSize * blockSize));
    }
  }

  return { means, globalMean: means.length ? globalSum / (means.length * blockSize * blockSize) : 0 };
};

// Advisory forensics only. Two cheap signals:
//  1. editor software left in the image metadata
//  2. block-level re-compression inconsistency (an edited region carries a
//     different compression history than the rest of the image)
// This can never prove tampering and must not be treated as proof.
export const analyzeTamper = async (buffer, contentType) => {
  if (!contentType?.startsWith('image/')) {
    return { available: false, score: 0, cues: ['Only images can be analysed. PDFs are not supported.'] };
  }

  const cues = [];
  let score = 0;

  try {
    const meta = await sharp(buffer).metadata();
    const blob = JSON.stringify(meta).toLowerCase();
    const editor = EDITOR_SIGNATURES.find((sig) => blob.includes(sig));
    if (editor) {
      score += 35;
      cues.push(`Image metadata names an editing tool (${editor}).`);
    }
    if (!meta.exif) {
      cues.push('No camera metadata present (common for scans, so weighted low).');
    }

    const base = await sharp(buffer).greyscale().resize({ width: 320, withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
    const recompressed = await sharp(base.data, {
      raw: { width: base.info.width, height: base.info.height, channels: 1 }
    }).jpeg({ quality: 55 }).toBuffer();
    const after = await sharp(recompressed).greyscale().raw().toBuffer({ resolveWithObject: true });

    const { means, globalMean } = blockDiffs(base.data, after.data, base.info.width, base.info.height);
    const sorted = [...means].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] || 0;
    const maxBlock = sorted[sorted.length - 1] || 0;
    const ratio = (maxBlock + 1) / (median + 1);

    if (ratio > 6 && maxBlock > 12) {
      score += Math.min(40, Math.round(ratio * 3));
      cues.push(`One region re-compresses very differently from the rest (ratio ${ratio.toFixed(1)}x).`);
    }
    if (globalMean > 22) {
      score += 15;
      cues.push('Overall re-compression difference is high for a scanned document.');
    }
    if (cues.length === 0) cues.push('No obvious manipulation cues found.');
  } catch (err) {
    return { available: false, score: 0, cues: [`Image analysis failed: ${err.message}`] };
  }

  return { available: true, score: Math.max(0, Math.min(100, score)), cues };
};
