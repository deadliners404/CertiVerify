import { complete, cloudAvailable } from './cloud.js';
import { cacheGet, cacheSet } from './cache.js';

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

// Turns the signals into the two things a reviewer actually needs:
// a plain summary of the application, and remarks they can accept with one click.

const describe = (application, documentType, attachments, ai) => {
  const parts = [];
  const student = application.profileSnapshot || {};

  parts.push(
    `${student.fullName || 'The applicant'} (${student.enrollmentNo || 'no enrollment'}) of ${student.department || 'unknown department'}, ${student.yearOfStudy || ''}, applied for a ${documentType?.name || application.documentTypeName}.`
  );

  const purpose = application.formData?.purpose || application.formData?.reason;
  if (purpose) parts.push(`Stated purpose: ${purpose}.`);

  parts.push(
    `${attachments.length} supporting file(s) uploaded${attachments.length ? ` (${attachments.map((a) => a.requirementLabel || a.originalName).join(', ')})` : ''}.`
  );

  const signals = [];
  if (ai?.duplicates?.crossStudent?.length) signals.push(`${ai.duplicates.crossStudent.length} document(s) also appear on another application`);
  if (ai?.ocr?.available) signals.push(ai.ocr.mismatches > 0 ? `${ai.ocr.mismatches} field mismatch(es) between the document text and the declared details` : 'text read from the document matches the declared details');
  else signals.push('text check not available for these files');
  if (ai?.tamper?.available) signals.push(ai.tamper.score >= 55 ? `image forensics raised cues (score ${ai.tamper.score})` : 'no manipulation cues in the image');
  if (ai?.cloud?.used) signals.push('cloud review added a second opinion');

  parts.push(`Automatic checks: ${signals.join('; ')}.`);

  return parts.join(' ');
};

const recommend = (ai) => {
  const reasons = (ai?.reasons || []).map((r) => r.code);
  const score = ai?.score ?? 0;

  if (reasons.includes('DUPLICATE_DOCUMENT') || reasons.includes('OCR_MISMATCH') || score >= 60) {
    return {
      action: 'REVIEW',
      label: 'Needs a closer look',
      why: 'A hard signal fired (duplicate document or a mismatch between the file and the declared details). Open the files before deciding.'
    };
  }
  if (score >= 30) {
    return { action: 'REVIEW', label: 'Minor signals only', why: 'Nothing blocking, but one advisory signal fired. A quick look at the uploads is enough.' };
  }
  return { action: 'APPROVE', label: 'Safe to approve', why: 'No duplicate, mismatch or manipulation signals on this submission.' };
};

const remarksFor = (application, documentType, ai, recommendation) => {
  const student = application.profileSnapshot || {};
  if (recommendation.action === 'APPROVE') {
    return `Verified ${student.fullName || 'the applicant'} (${student.enrollmentNo || 'enrollment on record'}) of ${student.department || ''} against the institute register. Supporting files match the declared details; no duplicate or tamper signals. Approved.`;
  }
  const badField = ai?.ocr?.matches ? Object.entries(ai.ocr.matches).find(([, ok]) => ok === false) : null;
  if (badField) {
    return `The uploaded document does not match the declared ${badField[0]}. Please upload a clear, complete copy of the required document and apply again.`;
  }
  return `Supporting documents could not be verified against the declared details. Please re-upload clear copies and apply again.`;
};

export const summarizeApplication = async ({ application, documentType, attachments = [], ai = {} }) => {
  const cacheKey = `summary:${application._id}:${ai?.analyzedAt || 'none'}:${attachments.length}`;
  const cached = cacheGet(cacheKey);
  if (cached) return { ...cached, cached: true };

  const recommendation = recommend(ai);
  const local = describe(application, documentType, attachments, ai);
  const suggestedRemarks = remarksFor(application, documentType, ai, recommendation);

  const checklist = [
    { label: 'Student record complete', ok: Boolean(application.profileSnapshot?.fullName && application.profileSnapshot?.enrollmentNo) },
    { label: 'Required files present', ok: attachments.length > 0 },
    { label: 'No duplicate on another application', ok: !ai?.duplicates?.crossStudent?.length },
    { label: 'Document text matches declared details', ok: ai?.ocr?.available ? ai.ocr.mismatches === 0 : null },
    { label: 'No manipulation cues', ok: ai?.tamper?.available ? ai.tamper.score < 55 : null }
  ];

  let summary = local;
  let source = 'local';

  if (cloudAvailable()) {
    const cloudSummary = await complete({
      system:
        'You summarise a college document application for the reviewing officer. Write two short sentences, factual, no greetings, no markdown. Mention the student, the document and the strongest risk signal (or that there is none).',
      prompt: `${local}\nRisk score: ${ai?.score ?? 0}/100 (${ai?.level || 'not analysed'}). Recommendation: ${recommendation.action}.`,
      maxTokens: 160
    });
    if (cloudSummary) {
      summary = cloudSummary;
      source = 'cloud';
    }
  }

  return cacheSet(cacheKey, {
    summary,
    source,
    recommendation,
    suggestedRemarks,
    checklist,
    generatedAt: new Date(),
    issueDate: formatDate(application.submittedAt)
  }, 5 * 60 * 1000);
};
