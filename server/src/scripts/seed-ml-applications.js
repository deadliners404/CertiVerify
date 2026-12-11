// Seed 50 applications from the 50 approved GP Miraj students, run Python AI/ML forensics,
// process HOD approve/reject decisions, and retrain CertiVerifyRandomForest.
// Run: node server/src/scripts/seed-ml-applications.js [--reset] [--fast-ocr]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import '../config/env.js';
import { PROJECT_ROOT } from '../config/env.js';
import { connectDB, stopDB } from '../config/db.js';
import Application from '../models/Application.js';
import Attachment from '../models/Attachment.js';
import Counter from '../models/Counter.js';
import IssuedDocument from '../models/IssuedDocument.js';
import MlSample from '../models/MlSample.js';
import { getPythonHealth, resolvePythonAiUrl, syncAndRetrainPythonMl } from '../services/ai/pythonClient.js';
import { ensureMlTrainingSeed, ML_TRAINING_SEED_KEY } from '../services/seedMlTraining.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const ensureLocalPythonRunning = async ({ isolatedPort = 8019 } = {}) => {
  const aiDir = path.join(PROJECT_ROOT, 'ai-service');
  const winPy = path.join(aiDir, '.venv', 'Scripts', 'python.exe');
  const nixPy = path.join(aiDir, '.venv', 'bin', 'python');
  const pyBin = fs.existsSync(winPy) ? winPy : fs.existsSync(nixPy) ? nixPy : 'python';

  // Always spin up an isolated Python AI server from THIS workspace so port collisions
  // with any leftover dev server on :8000 can never hijack requests or artifact paths.
  process.env.AI_SERVICE_URL = `http://127.0.0.1:${isolatedPort}`;
  console.log(`[seed:ml] Starting workspace Python AI service on :${isolatedPort}...`);

  const child = spawn(pyBin, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(isolatedPort)], {
    cwd: aiDir,
    stdio: 'pipe'
  });

  child.stderr.on('data', (buf) => {
    const line = buf.toString();
    if (line.toLowerCase().includes('error') || line.toLowerCase().includes('traceback')) {
      process.stderr.write(`[py-ai] ${line}`);
    }
  });

  for (let i = 0; i < 30; i += 1) {
    await wait(500);
    const check = await getPythonHealth();
    if (check?.available) {
      console.log(`[seed:ml] Python AI online (${resolvePythonAiUrl()}, v${check.modelVersion || '2.0.0'})`);
      return child;
    }
  }

  child.kill('SIGTERM');
  throw new Error('Timed out waiting for workspace Python AI service to start.');
};

const run = async () => {
  const args = process.argv.slice(2);
  const reset = args.includes('--reset');
  const fastOcr = args.includes('--fast-ocr');
  const deferPdf = args.includes('--defer-pdf');

  let pyProcess = null;
  try {
    await connectDB();
    pyProcess = await ensureLocalPythonRunning();

    if (reset) {
      const [appsDel, attDel, issuedDel, mlDel] = await Promise.all([
        Application.deleteMany({}),
        Attachment.deleteMany({}),
        IssuedDocument.deleteMany({}),
        MlSample.deleteMany({})
      ]);
      const year = new Date().getFullYear();
      await Counter.deleteMany({
        _id: {
          $in: [
            ML_TRAINING_SEED_KEY,
            `APP-${year}`,
            `DOC-BONA-${year}`,
            `DOC-CHAR-${year}`,
            `DOC-LEAV-${year}`,
            `DOC-MIGR-${year}`
          ]
        }
      });
      const feedbackJsonl = path.join(PROJECT_ROOT, 'ai-service', 'app', 'ml', 'artifacts', 'feedback_dataset.jsonl');
      if (fs.existsSync(feedbackJsonl)) fs.unlinkSync(feedbackJsonl);
      await syncAndRetrainPythonMl();
      console.log(
        `[seed:ml] Reset previous application data & baseline ML model: apps=${appsDel.deletedCount}, attachments=${attDel.deletedCount}, issued=${issuedDel.deletedCount}, mlSamples=${mlDel.deletedCount}`
      );
    }

    const summary = await ensureMlTrainingSeed({
      quiet: false,
      fastServerlessOcr: fastOcr,
      deferPdfBytes: deferPdf,
      skipIfSeeded: !reset
    });

    if (summary.skipped) {
      console.log(`[seed:ml] Skipped: ${summary.reason}`);
    } else {
      console.log(`[seed:ml] Approved (RSA signed & issued): ${summary.approvedCount}`);
      console.log(`[seed:ml] Rejected (AI/ML fraud & mismatch): ${summary.rejectedCount}`);
      console.log(`[seed:ml] MlSample count in MongoDB: ${summary.mlSampleCount}`);
      if (summary.mlRetrain?.model) {
        const m = summary.mlRetrain.model;
        console.log('[seed:ml] Retrained ML Model:', {
          version: m.model_version,
          totalSamples: m.total_samples,
          feedbackSamples: m.feedback_samples,
          cvAccuracy: m.cv_accuracy,
          cvF1: m.cv_f1
        });
      }
      const byScenario = summary.results.reduce((acc, row) => {
        const key = `${row.scenario}:${row.status}`;
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, {});
      console.log('[seed:ml] Breakdown by scenario & decision:', byScenario);
    }
  } finally {
    if (pyProcess && !pyProcess.killed) {
      pyProcess.kill('SIGTERM');
    }
    await stopDB().catch(() => {});
  }
};

run().catch((err) => {
  console.error('[seed:ml] Failed:', err);
  process.exit(1);
});
