// Runs the OCR pipeline on a real file so you can see exactly what it reads.
// Usage (from the server folder):
//   npm run ocrtest -- ../some/marksheet.pdf
//   npm run ocrtest -- ../some/id-card.jpg
import fs from 'node:fs';
import path from 'node:path';
import { toImages, runOcr, extractAndMatch } from '../services/ai/ocr.js';

const file = process.argv[2];

if (!file) {
  console.log('\n  Usage: npm run ocrtest -- <file.pdf|file.jpg|file.png>\n');
  process.exit(1);
}

const full = path.resolve(process.cwd(), file);
if (!fs.existsSync(full)) {
  console.log(`\n  File not found: ${full}\n`);
  process.exit(1);
}

const buffer = fs.readFileSync(full);
const isPdf = buffer.subarray(0, 4).toString() === '%PDF';
const contentType = isPdf ? 'application/pdf' : full.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

console.log(`\n  File        ${path.basename(full)}`);
console.log(`  Type        ${contentType}`);
console.log(`  Size        ${(buffer.length / 1024).toFixed(0)} KB`);

console.log('\n  Step 1 — get pixels');
const images = await toImages(buffer, contentType);
if (!images.ok) {
  console.log(`  FAIL        ${images.reason}\n`);
  process.exit(1);
}
console.log(`  OK          ${images.pages.length} page(s) rendered`);
if (isPdf) console.log(`  Note        a PDF is rendered to PNG before OCR, that is why this step exists`);

console.log('\n  Step 2 — read text');
const ocr = await runOcr(buffer, contentType);
if (!ocr.available) {
  console.log(`  FAIL        ${ocr.reason}\n`);
  console.log('  Common causes:');
  console.log('   - tesseract.js missing:            npm i tesseract.js');
  console.log('   - language data not downloaded:    run once with internet access');
  console.log('   - not enough memory for the WASM engine');
  process.exit(1);
}

console.log(`  OK          ${ocr.text.length} characters, confidence ${ocr.confidence}%`);
console.log(`  Pages read  ${ocr.pages} (${ocr.source})`);

console.log('\n  Step 3 — match against a profile');
const match = extractAndMatch(ocr.text, { fullName: 'Sairaj Ghadage', enrollmentNo: '2103040' });
console.log(`  Extracted   ${JSON.stringify(match.extracted)}`);
console.log(`  Matches     ${JSON.stringify(match.matches)}`);

console.log('\n  --- text ---');
console.log(ocr.text.split('\n').slice(0, 20).map((line) => `  ${line}`).join('\n'));
console.log('');
process.exit(0);
