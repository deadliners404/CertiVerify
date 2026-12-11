import Attachment from '../../models/Attachment.js';
import Application from '../../models/Application.js';
import { computePhash, hammingDistance, classifyMatch, ADVISORY_DISTANCE } from './phash.js';
import { analyzeTamper } from './tamper.js';
import { runOcr, extractAndMatch } from './ocr.js';
import { analyzeWithCloud } from './cloud.js';
import { analyzeFileWithPython } from './pythonClient.js';

const WEIGHTS = {
  duplicate: 30,
  ocrMismatch: 25,
  tamper: 20,
  mlSignal: 20,
  anomaly: 10
};

const levelFor = (score) => (score >= 60 ? 'HIGH' : score >= 30 ? 'MEDIUM' : 'LOW');

const findDuplicates = async (application, attachment, phash) => {
  const matches = [];

  const exact = await Attachment.find({
    sha256: attachment.sha256,
    _id: { $ne: attachment._id }
  }).populate({ path: 'application', select: 'applicationNo student documentTypeName status' });

  for (const item of exact) {
    if (!item.application) continue;
    matches.push({
      type: 'IDENTICAL_FILE',
      applicationNo: item.application.applicationNo,
      documentTypeName: item.application.documentTypeName,
      sameStudent: String(item.application.student) === String(application.student),
      distance: 0
    });
  }

  if (phash) {
    const candidates = await Attachment.find({
      phash: { $ne: null },
      _id: { $ne: attachment._id },
      application: { $ne: application._id }
    })
      .select('phash application originalName requirementLabel')
      .populate({ path: 'application', select: 'applicationNo student documentTypeName' })
      .limit(400);

    for (const candidate of candidates) {
      if (!candidate.application) continue;
      const distance = hammingDistance(phash, candidate.phash);
      const verdict = classifyMatch(distance);
      if (verdict !== 'DIFFERENT') {
        matches.push({
          type: verdict === 'STRONG' ? 'SAME_DOCUMENT' : 'VISUALLY_SIMILAR',
          applicationNo: candidate.application.applicationNo,
          documentTypeName: candidate.application.documentTypeName,
          sameStudent: String(candidate.application.student) === String(application.student),
          distance
        });
      }
    }
  }

  return matches;
};

const persistAttachmentUpdates = async (attachment, fields) => {
  Object.assign(attachment, fields);
  if (typeof attachment.save === 'function') {
    await attachment.save();
  } else if (attachment._id) {
    await Attachment.updateOne({ _id: attachment._id }, { $set: fields });
  }
};

export const analyzeApplication = async (application, options = {}) => {
  const { skipCloudAi = false, skipNodeOcr = false, syncIfStale = true, attachments: preloadedAttachments = null } = options;
  const attachments = preloadedAttachments || (await Attachment.find({ application: application._id }).select('+data'));
  const reasons = [];

  const duplicates = { checked: attachments.length, found: [], crossStudent: [] };
  let ocr = { available: false, reason: 'No attachment to read.' };
  let tamper = { available: false, score: 0, cues: [] };

  const ocrFiles = [];
  const tamperFiles = [];
  const bestMatches = { enrollmentNo: null, name: null };
  const mergedExtracted = {};
  let bestConfidence = null;
  let maxTamperScore = 0;
  const allTamperCues = [];

  let pythonUsed = false;
  let pythonOfflineReason = null;
  let bestMl = null;

  for (const attachment of attachments) {
    // 1. Run Python FastAPI OCR + ELA/Laplacian forensics + RandomForest ML scoring when reachable.
    // Supporting proofs (ID cards, marksheets, receipts) identify the student, not the requested certificate title.
    const py = await analyzeFileWithPython({
      buffer: attachment.data,
      filename: attachment.originalName,
      contentType: attachment.contentType,
      expected: {
        fullName: application.profileSnapshot?.fullName,
        enrollmentNo: application.profileSnapshot?.enrollmentNo
      },
      syncIfStale
    });

    let phash = attachment.phash;
    if (py.available) {
      pythonUsed = true;
      if (!phash && py.fraud?.phash) {
        phash = py.fraud.phash;
        await persistAttachmentUpdates(attachment, { phash });
      }
    } else {
      pythonOfflineReason = py.reason || 'Python AI service unreachable';
    }

    if (!phash && attachment.contentType.startsWith('image/')) {
      phash = await computePhash(attachment.data);
      if (phash) {
        await persistAttachmentUpdates(attachment, { phash });
      }
    }

    // 2. Duplicate detection across institutional submissions.
    const matches = await findDuplicates(application, attachment, phash);
    for (const match of matches) {
      if (!match.sameStudent) duplicates.crossStudent.push(match);
      else duplicates.found.push(match);
    }

    // 3. OCR text extraction & declared field matching (Python first, Node tesseract.js fallback).
    let text = attachment.ocrText;
    let confidence = null;

    if (!text && py.available && py.ocr?.ocr_available && py.ocr.extracted_text) {
      text = py.ocr.extracted_text;
      confidence = py.ocr.ocr_confidence ?? null;
      await persistAttachmentUpdates(attachment, { ocrText: text });
    } else if (!text && !skipNodeOcr) {
      const nodeOcr = await runOcr(attachment.data, attachment.contentType);
      if (nodeOcr.available) {
        text = nodeOcr.text;
        confidence = nodeOcr.confidence;
        await persistAttachmentUpdates(attachment, { ocrText: text });
      } else {
        ocrFiles.push({
          name: attachment.originalName,
          available: false,
          reason: py.available && py.ocr?.warnings?.[0] ? py.ocr.warnings[0] : nodeOcr.reason
        });
      }
    }

    let consistencyOverride = null;
    if (text) {
      const matched = extractAndMatch(text, application.profileSnapshot);
      ocrFiles.push({ name: attachment.originalName, available: true, confidence, ...matched });
      if (confidence !== null) bestConfidence = Math.max(bestConfidence ?? 0, confidence);
      Object.entries(matched.extracted || {}).forEach(([k, v]) => {
        if (v && !mergedExtracted[k]) mergedExtracted[k] = v;
      });
      for (const field of ['enrollmentNo', 'name']) {
        if (matched.matches[field] === true) bestMatches[field] = true;
        else if (matched.matches[field] === false && bestMatches[field] !== true) bestMatches[field] = false;
      }
      const checkedCount = ['enrollmentNo', 'name'].filter((f) => matched.matches[f] !== null).length;
      if (checkedCount > 0) {
        const hitCount = ['enrollmentNo', 'name'].filter((f) => matched.matches[f] === true).length;
        consistencyOverride = Math.round((hitCount / checkedCount) * 100);
      }
    }

    // 4. Image/PDF Forensics + Trained ML Scoring
    if (py.available && py.fraud) {
      let pyFraud = py.fraud;
      // If Python didn't have OCR text (e.g. serverless image without tesseract binary)
      // but Node OCR extracted consistency metrics, feed consistency back into ML prediction.
      if (py.ocr && !py.ocr.ocr_available && consistencyOverride !== null) {
        const refreshed = await analyzeFileWithPython({
          buffer: attachment.data,
          filename: attachment.originalName,
          contentType: attachment.contentType,
          expected: application.profileSnapshot,
          ocrConsistencyOverride: consistencyOverride,
          syncIfStale
        });
        if (refreshed.available && refreshed.fraud) {
          pyFraud = refreshed.fraud;
        }
      }

      const pyScore = Math.round(Number(pyFraud.risk_score) || 0);
      const pyCues = Array.isArray(pyFraud.flags) ? pyFraud.flags : [];
      tamperFiles.push({
        name: attachment.originalName,
        available: true,
        score: pyScore,
        cues: pyCues,
        metrics: pyFraud.metrics || {},
        engine: 'python-ml'
      });
      maxTamperScore = Math.max(maxTamperScore, pyScore);
      for (const cue of pyCues) {
        if (!allTamperCues.includes(cue)) allTamperCues.push(cue);
      }

      if (pyFraud.ml) {
        const currentRisk = Number(pyFraud.ml.ml_risk_score) || 0;
        if (!bestMl || currentRisk >= bestMl.mlRiskScore) {
          bestMl = {
            used: true,
            modelName: pyFraud.ml.model_name,
            modelVersion: pyFraud.ml.model_version,
            fraudProbability: pyFraud.ml.fraud_probability,
            mlRiskScore: currentRisk,
            predictedLabel: pyFraud.ml.predicted_label,
            topFactors: pyFraud.ml.top_factors || [],
            features: pyFraud.ml.features || {}
          };
        }
      }
    } else {
      const fileTamper = await analyzeTamper(attachment.data, attachment.contentType);
      tamperFiles.push({ name: attachment.originalName, ...fileTamper, engine: 'node-fallback' });
      if (fileTamper.available) {
        maxTamperScore = Math.max(maxTamperScore, fileTamper.score);
        for (const cue of fileTamper.cues || []) {
          if (!allTamperCues.includes(cue)) allTamperCues.push(cue);
        }
      }
    }
  }

  const strongCross = duplicates.crossStudent.filter((m) => m.type === 'IDENTICAL_FILE' || m.type === 'SAME_DOCUMENT');
  const advisoryCross = duplicates.crossStudent.filter((m) => m.type === 'VISUALLY_SIMILAR');

  if (strongCross.length > 0) {
    reasons.push({
      code: 'DUPLICATE_DOCUMENT',
      label: 'A supporting document also appears on another student\'s application',
      weight: WEIGHTS.duplicate,
      detail: `${strongCross.length} match(es), closest distance ${Math.min(...strongCross.map((m) => m.distance))} of 256 bits.`
    });
  } else if (advisoryCross.length > 0) {
    reasons.push({
      code: 'SIMILAR_DOCUMENT',
      label: 'A supporting document looks similar to another student\'s upload',
      weight: 10,
      detail: `${advisoryCross.length} advisory match(es) within ${ADVISORY_DISTANCE} bits — review manually, this is not proof.`
    });
  }

  if (ocrFiles.some((f) => f.available)) {
    const mismatches = Object.values(bestMatches).filter((v) => v === false).length;
    ocr = {
      available: true,
      confidence: bestConfidence,
      extracted: mergedExtracted,
      matches: bestMatches,
      mismatches,
      files: ocrFiles
    };
    if (mismatches > 0) {
      reasons.push({
        code: 'OCR_MISMATCH',
        label: 'Text read from the document does not match the declared details',
        weight: WEIGHTS.ocrMismatch,
        detail: `Mismatched fields: ${Object.entries(bestMatches)
          .filter(([, ok]) => ok === false)
          .map(([field]) => field)
          .join(', ')}.`
      });
    }
  } else if (ocrFiles.length > 0) {
    ocr = { available: false, reason: ocrFiles[0].reason, files: ocrFiles };
  }

  if (tamperFiles.some((f) => f.available)) {
    tamper = { available: true, score: maxTamperScore, cues: allTamperCues, files: tamperFiles };
    if (bestMl && bestMl.mlRiskScore >= 55) {
      const topLabels = (bestMl.topFactors || [])
        .filter((f) => f.impact === 'risk')
        .slice(0, 2)
        .map((f) => f.label)
        .join('; ');
      reasons.push({
        code: 'ML_FRAUD_SIGNAL',
        label: `Python ML model (${bestMl.modelName} v${bestMl.modelVersion}) flagged anomaly`,
        weight: WEIGHTS.mlSignal,
        detail: topLabels
          ? `ML risk ${bestMl.mlRiskScore}/100 (p=${bestMl.fraudProbability}): ${topLabels}`
          : allTamperCues.join(' ')
      });
    } else if (maxTamperScore >= 55) {
      reasons.push({
        code: 'TAMPER_CUES',
        label: 'Image shows manipulation cues',
        weight: WEIGHTS.tamper,
        detail: allTamperCues.join(' ')
      });
    }
  } else if (tamperFiles.length > 0) {
    tamper = { ...tamperFiles[0], files: tamperFiles };
  }

  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = await Application.countDocuments({
    student: application.student,
    submittedAt: { $gte: dayAgo }
  });
  if (recent >= 3) {
    reasons.push({
      code: 'ANOMALY_VOLUME',
      label: 'Unusually many applications submitted in 24 hours',
      weight: WEIGHTS.anomaly,
      detail: `${recent} applications from this student in the last 24 hours.`
    });
  }

  let cloud = { used: false, reason: skipCloudAi ? 'Skipped in batch analysis.' : 'Cloud AI disabled.' };
  const combinedOcrText = attachments.map((a) => a.ocrText).filter(Boolean).join('\n\n');
  if (!skipCloudAi && ocr.available && combinedOcrText) {
    cloud = await analyzeWithCloud({
      ocrText: combinedOcrText,
      declared: application.profileSnapshot
    });
    if (cloud.used && cloud.result?.mismatch && !reasons.some((r) => r.code === 'OCR_MISMATCH')) {
      reasons.push({
        code: 'CLOUD_MISMATCH',
        label: 'Cloud review flagged a mismatch',
        weight: 15,
        detail: cloud.result.summary || 'Cloud model reported a mismatch.'
      });
    }
  }

  const score = Math.min(100, reasons.reduce((total, reason) => total + reason.weight, 0));

  return {
    score,
    level: levelFor(score),
    reasons,
    ocr,
    duplicates: { checked: duplicates.checked, crossStudent: duplicates.crossStudent, sameStudent: duplicates.found },
    tamper,
    ml: bestMl || { used: false, reason: pythonOfflineReason || 'Python ML skipped' },
    python: {
      used: pythonUsed,
      reason: pythonUsed ? null : pythonOfflineReason
    },
    cloud,
    analyzedAt: new Date()
  };
};
