// Seed pending student registration requests (10 per department by default)
// from a CSV export so every department HOD has realistic records to review.
// Run: node server/src/scripts/seed-csv-registrations.js [path/to/students.csv]
import fs from 'node:fs/promises';
import '../config/env.js';
import { connectDB, stopDB } from '../config/db.js';
import RegistrationRequest from '../models/RegistrationRequest.js';
import { ensureDemoUsers } from '../seed.js';
import { parseCsv, seedRegistrationsFromRows } from '../services/seedRegistrations.js';

const DEFAULT_CSV = process.env.SEED_CSV_PATH || 'c:\\Users\\Admin\\Downloads\\certiverify_students_500.csv';

const run = async () => {
  const csvPath = process.argv[2] || DEFAULT_CSV;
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
  await ensureDemoUsers({ quiet: true });

  const result = await seedRegistrationsFromRows(allRows);
  const queueCounts = await RegistrationRequest.aggregate([
    { $match: { status: 'PENDING_APPROVAL' } },
    { $group: { _id: '$department', count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]);

  console.log('[seed:csv] Selected rows per department:', result.counts);
  console.log(`[seed:csv] Created: ${result.created}, Skipped existing: ${result.skipped}`);
  console.log('[seed:csv] Pending approval counts in DB:', queueCounts);

  await stopDB();
};

if (process.argv[1] && process.argv[1].endsWith('seed-csv-registrations.js')) {
  run().catch(async (err) => {
    console.error('[seed:csv] Failed:', err.message);
    await stopDB().catch(() => {});
    process.exit(1);
  });
}
