// Reset old student data and seed 50 mixed-year directly approved students
// (3 First Year + 3 Second Year + 4 Third Year per department = 10 per dept) from CSV.
// Run: node server/src/scripts/seed-csv-registrations.js [path/to/students.csv] [--reset]
import fs from 'node:fs/promises';
import '../config/env.js';
import { connectDB, stopDB } from '../config/db.js';
import Counter from '../models/Counter.js';
import StudentProfile from '../models/StudentProfile.js';
import { ensureDemoUsers, ensureDocumentTypes, GP_MIRAJ_SEED_KEY } from '../seed.js';
import { parseCsv, purgeOldStudentData, seedApprovedStudentsFromRows } from '../services/seedRegistrations.js';

const DEFAULT_CSV = process.env.SEED_CSV_PATH || 'c:\\Users\\Admin\\Downloads\\certiverify_students_500.csv';

const run = async () => {
  const args = process.argv.slice(2);
  const reset = args.includes('--reset');
  const csvPath = args.find((a) => !a.startsWith('--')) || DEFAULT_CSV;

  try {
    await fs.access(csvPath);
  } catch {
    throw new Error(`CSV file not found at "${csvPath}". Pass path as argument or set SEED_CSV_PATH.`);
  }

  const raw = await fs.readFile(csvPath, 'utf8');
  const allRows = parseCsv(raw);
  if (allRows.length === 0) {
    throw new Error(`No rows parsed from ${csvPath}`);
  }

  await connectDB();
  if (reset) {
    const purged = await purgeOldStudentData();
    console.log('[seed:csv] Purged old student data:', purged);
  }

  await ensureDocumentTypes({ quiet: true, overwrite: false });
  await ensureDemoUsers({ quiet: true });
  const result = await seedApprovedStudentsFromRows(allRows);

  if (reset) {
    await Counter.updateOne(
      { _id: GP_MIRAJ_SEED_KEY },
      { $setOnInsert: { seq: 1 } },
      { upsert: true }
    );
  }

  const studentCounts = await StudentProfile.aggregate([
    { $group: { _id: { department: '$department', yearOfStudy: '$yearOfStudy' }, count: { $sum: 1 } } },
    { $sort: { '_id.department': 1, '_id.yearOfStudy': 1 } }
  ]);

  console.log('[seed:csv] Selected mixed rows per department:', result.counts);
  console.log(`[seed:csv] Created directly approved: ${result.created}, Skipped existing: ${result.skipped}`);
  console.log('[seed:csv] Active StudentProfile counts in DB:', studentCounts);

  await stopDB();
};

if (process.argv[1] && process.argv[1].endsWith('seed-csv-registrations.js')) {
  run().catch(async (err) => {
    console.error('[seed:csv] Failed:', err.message);
    await stopDB().catch(() => {});
    process.exit(1);
  });
}
