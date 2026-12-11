import env from '../../config/env.js';

// Tesseract reads images, not PDFs. A scanned marksheet or ID card is very often
// a PDF, so the first step is always "get pixels": a PDF is rendered to PNG,
// an image is passed straight through.

let workerPromise = null;
let recognizeLock = Promise.resolve();

const serializeRecognize = (fn) => {
  const next = recognizeLock.then(fn, fn);
  recognizeLock = next.catch(() => {});
  return next;
};

const loadTesseract = async () => {
  try {
    const mod = await import('tesseract.js');
    return mod.default || mod;
  } catch {
    return null;
  }
};

const OCR_TIMEOUT_MS = Number(process.env.OCR_TIMEOUT_MS || (process.env.VERCEL ? 12000 : 45000));

const withTimeout = (promise, ms, label) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms))
  ]);

const createWorker = async () => {
  const tesseract = await loadTesseract();
  if (!tesseract) return null;

  // A tesseract worker is an EventEmitter. If it emits "error" with no listener,
  // Node treats it as an uncaught exception and the whole API process dies —
  // which is exactly what a blocked language-model download used to do.
  let lastError = null;
  const remember = (err) => {
    lastError = err?.message || String(err || 'unknown OCR error');
  };

  const worker = await withTimeout(
    tesseract.createWorker('eng', 1, {
      logger: () => {},
      errorHandler: remember,
      ...(process.env.VERCEL ? { cachePath: '/tmp/tesseract-cache' } : {})
    }),
    process.env.VERCEL ? 15000 : 60000,
    'OCR engine start'
  );

  if (typeof worker.on === 'function') worker.on('error', remember);
  if (typeof worker.on === 'function') worker.on('exit', () => {});

  try {
    await worker.setParameters({ preserve_interword_spaces: '1' });
  } catch {
    /* older versions do not expose this */
  }

  worker.__lastError = () => lastError;
  return worker;
};

const stopWorker = async (worker) => {
  try {
    await worker?.terminate?.();
  } catch {
    /* ignore */
  }
};

const getWorker = async ({ fresh = false } = {}) => {
  if (fresh && workerPromise) {
    const old = await workerPromise.catch(() => null);
    await stopWorker(old);
    workerPromise = null;
  }
  if (!workerPromise) {
    workerPromise = createWorker().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
};

const resetWorker = async () => {
  const current = await workerPromise?.catch(() => null);
  await stopWorker(current);
  workerPromise = null;
};

const isPdf = (buffer) => buffer?.length > 4 && buffer.subarray(0, 4).toString() === '%PDF';

// PDF -> PNG pages (first two only: more than that is not worth the wait).
const pdfToImages = async (buffer, { scale = 2, maxPages = 2 } = {}) => {
  let pdf;
  try {
    ({ pdf } = await import('pdf-to-img'));
  } catch {
    return {
      ok: false,
      reason: 'PDF text reading needs the pdf-to-img package. Run: npm i pdf-to-img'
    };
  }

  try {
    const document = await pdf(buffer, { scale });
    const pages = [];
    for await (const page of document) {
      pages.push(page);
      if (pages.length >= maxPages) break;
    }
    return { ok: true, pages };
  } catch (err) {
    return { ok: false, reason: `Could not render the PDF: ${err.message}` };
  }
};

export const toImages = async (buffer, contentType = '') => {
  if (isPdf(buffer) || contentType === 'application/pdf') return pdfToImages(buffer);
  return { ok: true, pages: [buffer] };
};

// OCR is optional. Without tesseract.js (or its language model) this returns
// available:false and the rest of the risk analysis still runs.
export const runOcr = async (buffer, contentType = '') => {
  if (!env.ai.ocrEnabled) return { available: false, reason: 'OCR disabled by configuration.' };

  const images = await toImages(buffer, contentType);
  if (!images.ok) return { available: false, reason: images.reason };
  if (!images.pages.length) return { available: false, reason: 'The file had no readable pages.' };

  let worker;
  try {
    worker = await getWorker();
  } catch (err) {
    await resetWorker();
    return {
      available: false,
      reason: `OCR engine could not start: ${err.message}. If the language data cannot download, run the server once with internet access.`
    };
  }
  if (!worker) {
    return { available: false, reason: 'tesseract.js is not installed. Run: npm i tesseract.js' };
  }

  const texts = [];
  const confidences = [];

  for (const page of images.pages) {
    try {
      const { data } = await serializeRecognize(() =>
        withTimeout(worker.recognize(page), OCR_TIMEOUT_MS, 'OCR')
      );
      texts.push((data.text || '').trim());
      confidences.push(Number(data.confidence) || 0);
    } catch (err) {
      // A crashed worker poisons every later call: rebuild it once and retry.
      const detail = worker.__lastError?.() || err.message;
      await resetWorker();
      try {
        worker = await getWorker({ fresh: true });
        const { data } = await serializeRecognize(() =>
          withTimeout(worker.recognize(page), OCR_TIMEOUT_MS, 'OCR')
        );
        texts.push((data.text || '').trim());
        confidences.push(Number(data.confidence) || 0);
      } catch (retryErr) {
        const retryDetail = worker?.__lastError?.() || retryErr.message;
        return { available: false, reason: `OCR failed: ${retryDetail || detail}` };
      }
    }
  }

  const text = texts.filter(Boolean).join('\n\n');
  if (!text) return { available: false, reason: 'No text found in the file (is it a photo of a blank page?).' };

  return {
    available: true,
    text,
    confidence: Math.round(confidences.reduce((a, b) => a + b, 0) / confidences.length),
    pages: images.pages.length,
    source: isPdf(buffer) ? 'PDF' : 'IMAGE'
  };
};

const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const levenshtein = (a, b) => {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(prev[j] + 1, current[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = current;
  }
  return prev[b.length];
};

export const similarity = (a, b) => {
  const left = normalize(a);
  const right = normalize(b);
  if (!left || !right) return 0;
  return Math.max(0, 1 - levenshtein(left, right) / Math.max(left.length, right.length));
};

// Pull a few fields out of raw OCR text using tolerant patterns, then compare
// them with what the student claims on the application.
export const extractAndMatch = (text, profile) => {
  const clean = text.replace(/\r/g, '');
  const enrollmentMatch = clean.match(/\b([A-Z]{0,3}\s?\d{7,12})\b/);
  const dobMatch = clean.match(/\b(\d{2})[/-](\d{2})[/-](\d{4})\b/);

  const extracted = {
    enrollmentNo: enrollmentMatch ? enrollmentMatch[1].replace(/\s/g, '') : null,
    dateOfBirth: dobMatch ? `${dobMatch[1]}/${dobMatch[2]}/${dobMatch[3]}` : null
  };

  const nameLine = clean.split('\n').find((line) => /name/i.test(line));
  if (nameLine) {
    extracted.name = nameLine.replace(/.*name[:\s]*/i, '').trim().slice(0, 60) || null;
  }

  const matches = {
    enrollmentNo: extracted.enrollmentNo ? similarity(extracted.enrollmentNo, profile.enrollmentNo) >= 0.8 : null,
    name: extracted.name ? similarity(extracted.name, profile.fullName) >= 0.7 : null
  };

  return { extracted, matches, mismatches: Object.values(matches).filter((v) => v === false).length };
};
