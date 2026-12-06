import sharp from 'sharp';

// 256-bit difference hash over the trimmed content region.
//
// Trimming matters: a scanned A4 page is mostly white margin, and hashing the
// whole frame makes every page look identical. We crop to the ink first, then
// resize to 17x16 and record whether each pixel is brighter than its right-hand
// neighbour. That is stable across re-compression and mild resizing, while
// still separating documents that actually look different.
const WIDTH = 16;
const HEIGHT = 16;

export const PHASH_BITS = WIDTH * HEIGHT;
// Measured on test documents: a re-saved copy lands at 0-8 bits, a different
// student's document at 25-40 bits. Heavy rescaling also breaks the match, so
// these thresholds are deliberately conservative — the exact SHA-256 digest is
// the strong signal, this only adds near-duplicate detection on top.
export const STRONG_DISTANCE = 8;    // ~3% of bits: same document re-saved
export const ADVISORY_DISTANCE = 24; // ~9%: visually similar, needs a human look

export const computePhash = async (buffer) => {
  try {
    let content = buffer;
    try {
      content = await sharp(buffer).greyscale().trim({ threshold: 12 }).toBuffer();
    } catch {
      content = buffer;
    }

    const { data } = await sharp(content)
      .greyscale()
      .resize(WIDTH + 1, HEIGHT, { fit: 'fill' })
      .raw()
      .toBuffer({ resolveWithObject: true });

    let bits = '';
    for (let row = 0; row < HEIGHT; row += 1) {
      for (let col = 0; col < WIDTH; col += 1) {
        const left = data[row * (WIDTH + 1) + col];
        const right = data[row * (WIDTH + 1) + col + 1];
        bits += left > right ? '1' : '0';
      }
    }

    let hex = '';
    for (let i = 0; i < bits.length; i += 4) {
      hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    }
    return hex;
  } catch {
    return null;
  }
};

const popcount = (n) => {
  let count = 0;
  let value = n;
  while (value) {
    count += value & 1;
    value >>>= 1;
  }
  return count;
};

export const hammingDistance = (hashA, hashB) => {
  if (!hashA || !hashB || hashA.length !== hashB.length) return PHASH_BITS;
  let distance = 0;
  for (let i = 0; i < hashA.length; i += 1) {
    distance += popcount(parseInt(hashA[i], 16) ^ parseInt(hashB[i], 16));
  }
  return distance;
};

// 'STRONG' is worth acting on. 'ADVISORY' is only ever shown to a human.
export const classifyMatch = (distance) => {
  if (distance <= STRONG_DISTANCE) return 'STRONG';
  if (distance <= ADVISORY_DISTANCE) return 'ADVISORY';
  return 'DIFFERENT';
};
