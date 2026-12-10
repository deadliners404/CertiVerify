import { complete, cloudAvailable } from './cloud.js';
import { cacheGet, cacheSet } from './cache.js';
import { classifyTopicWithPython } from './pythonClient.js';
import env from '../../config/env.js';

// A small, honest assistant: intent matching over the institution's own data.
// When a cloud key is configured the same context is sent to the model, so the
// answers stay grounded in what this office actually does.

const TOPICS = [
  {
    id: 'documents',
    keywords: ['which document', 'what document', 'document types', 'available', 'list', 'apply for what', 'options', 'kay document'],
    suggestions: ['What files does a bonafide need?', 'How long does it take?', 'How do I apply?']
  },
  {
    id: 'requirements',
    keywords: ['file', 'files', 'upload', 'documents needed', 'required', 'attach', 'proof', 'id card', 'marksheet', 'aadhaar'],
    suggestions: ['How do I apply?', 'What is the processing time?']
  },
  {
    id: 'apply',
    keywords: ['how to apply', 'apply', 'start', 'process', 'steps', 'submit', 'kaise', 'kase'],
    suggestions: ['Which documents can I get?', 'How long does approval take?']
  },
  {
    id: 'status',
    keywords: ['status', 'my application', 'pending', 'approved', 'rejected', 'where is', 'track', 'maza'],
    suggestions: ['How long does approval take?', 'How do I download my document?']
  },
  {
    id: 'time',
    keywords: ['how long', 'time', 'days', 'when', 'duration', 'kadhi', 'fast'],
    suggestions: ['Which documents can I get?', 'How do I apply?']
  },
  {
    id: 'verify',
    keywords: ['verify', 'verification', 'qr', 'authentic', 'genuine', 'fake', 'check document', 'employer'],
    suggestions: ['What does the risk score mean?', 'What happens if a document is revoked?']
  },
  {
    id: 'revoke',
    keywords: ['revoke', 'revoked', 'cancel', 'invalid', 'withdraw'],
    suggestions: ['How does verification work?']
  },
  {
    id: 'ai',
    keywords: ['ai', 'risk', 'score', 'duplicate', 'ocr', 'how does the check', 'tamper', 'machine'],
    suggestions: ['How does verification work?', 'Is my data public?']
  },
  {
    id: 'privacy',
    keywords: ['privacy', 'data', 'public', 'who can see', 'confidential', 'safe'],
    suggestions: ['How does verification work?']
  }
];

const normalize = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const detectTopic = (question) => {
  const text = normalize(question);
  let best = { id: null, score: 0 };
  for (const topic of TOPICS) {
    const score = topic.keywords.reduce((total, keyword) => (text.includes(normalize(keyword)) ? total + keyword.length : total), 0);
    if (score > best.score) best = { id: topic.id, score };
  }
  return best.score > 0 ? best.id : 'general';
};

const listTypes = (types) =>
  types.map((type) => `• **${type.name}** — ${type.processingDays} working day(s)${type.validityDays ? `, valid ${type.validityDays} days` : ''}`).join('\n');

const requirementsFor = (question, types) => {
  const text = normalize(question);
  const matched = types.find((type) => text.includes(normalize(type.code)) || text.includes(normalize(type.name).split(' ')[0]));
  const type = matched || types[0];
  if (!type) return 'No document types are configured yet.';
  const files = (type.requirements || []).map((req) => `• ${req.label}${req.required ? ' (required)' : ' (optional)'}`);
  return [
    `For **${type.name}** you need:`,
    files.length ? files.join('\n') : '• No uploads — your student record is enough.',
    '',
    'Files must be PDF, JPG or PNG under 4 MB. The type is checked from the file itself, not from the name.'
  ].join('\n');
};

const statusFor = (applications) => {
  if (!applications.length) return 'You have not started any application yet. Open **New application** to begin — it takes about two minutes.';
  const lines = applications.slice(0, 4).map((app) => {
    const when = app.submittedAt ? new Date(app.submittedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'not submitted';
    return `• **${app.documentTypeName}** — ${app.status.toLowerCase()}${app.status === 'PENDING' ? ' with the department' : ''} (${when})`;
  });
  const pending = applications.filter((app) => app.status === 'PENDING').length;
  return [
    `You have ${applications.length} application(s)${pending ? `, ${pending} waiting for approval` : ''}:`,
    lines.join('\n'),
    '',
    'Open **My applications** for the full timeline of any of them.'
  ].join('\n');
};

const LOCAL_ANSWERS = {
  documents: (ctx) => `This office issues these documents:\n\n${listTypes(ctx.types)}\n\nPick one under **New application** — each asks only for the details it needs.`,
  requirements: (ctx) => requirementsFor(ctx.question, ctx.types),
  apply: () =>
    [
      'Three steps:',
      '1. **New application** → choose the document.',
      '2. Fill the details and upload the required files. Each file is checked as you upload it.',
      '3. **Submit** — the department reviews it and you get the signed PDF with a QR code.'
    ].join('\n'),
  status: (ctx) => (ctx.user ? statusFor(ctx.applications) : 'Sign in and open **My applications** to see the status of everything you have submitted.'),
  time: (ctx) => {
    const lines = ctx.types.map((type) => `• ${type.name}: ${type.processingDays} working day(s)`);
    return `Processing time is set per document:\n\n${lines.join('\n')}\n\nA document is issued the moment the department approves it, and you can download it immediately.`;
  },
  verify: () =>
    [
      'Anyone can verify a document at **/verify** with its number or QR code — no account needed.',
      '',
      'The page recomputes the SHA-256 digest of the stored record and checks the RSA signature with the institute public key. If a single field had been edited after issue, both checks fail.'
    ].join('\n'),
  revoke: () =>
    [
      'A revoked document stays in the register but stops verifying: the public page reports **REVOKED** with the reason, the date and who revoked it.',
      '',
      'Revocation is used for documents issued in error or obtained by misrepresentation.'
    ].join('\n'),
  ai: () =>
    [
      'Every submission runs three automatic checks:',
      '• **Duplicate detection** — exact file hash plus a perceptual hash, to catch the same document reused by another student.',
      '• **Text cross-check** — OCR reads the upload and compares name and enrollment with your record.',
      '• **Image forensics** — metadata and re-compression cues.',
      '',
      'These produce a 0-100 risk score with the reasons shown to the reviewer. The score is advisory: it never approves or rejects anything by itself.'
    ].join('\n'),
  privacy: () =>
    [
      'The public verification page shows only what an employer needs: name, enrollment, department, document type, issue date and validity.',
      '',
      'Uploaded files are visible only to you and the department that reviews your application. Documents are stored with a SHA-256 digest so any change is detectable.'
    ].join('\n'),
  general: (ctx) =>
    [
      `I can help with the documents this office issues, the files each one needs, how to apply, and how verification works.`,
      '',
      ctx.types.length ? `Right now you can apply for: ${ctx.types.map((type) => type.name).join(', ')}.` : '',
      'Try asking: "what files does a character certificate need?" or "where is my application?"'
    ].filter(Boolean).join('\n')
};

const CLOUD_SYSTEM = `You are the helpful office assistant for CertiVerify at ${env.institution.name} (${env.institution.affiliation}).
Answer concisely in plain English (max 110 words) using the platform facts and context provided.
Rules:
- Greet users briefly only when they greet you first; otherwise answer the question directly.
- Clearly distinguish required vs optional uploaded files.
- Never invent fees, unlisted rules, or fake document numbers.
- Reference helpful portal routes like /verify, /register, /student/new, /student/applications, /profile, or /transparency when relevant.
- If a question asks for private records you cannot see or falls outside CertiVerify, say so honestly and advise contacting the institute office.
Use short sentences or bullet points without markdown headings.`;

const PLATFORM_FACTS = [
  'REGISTRATION & ACCOUNT: Students register at /register with a JPG/PNG passport photo (max 2 MB), verify OTP by email, track status at /register/status/:token, and sign in once approved by their department HOD. Signed-in users can edit their profile and photo at /profile.',
  'APPLYING FOR CERTIFICATES: Signed-in students apply at /student/new, upload required PDF/JPG/PNG files (max 4 MB per file, verified from file bytes), and submit. After HOD/Admin approval, signed PDFs are downloaded from /student/applications.',
  'AI CHECKS: Every submission gets an advisory 0-100 risk score using duplicate file/image hashing, OCR text cross-checking, and image forensics. HOD/Admin always makes the final decision.',
  'PUBLIC VERIFICATION: Anyone (employers, students, visitors) can verify a certificate at /verify with no login by entering the document number, scanning its QR code, or uploading the PDF file. Verification recomputes the SHA-256 record digest, verifies the RSA-2048 digital signature, checks expiry/revocation, and validates the append-only hash chain.',
  'STATUSES: Verification states are VALID, REVOKED (withdrawn by institution), EXPIRED, TAMPERED, BAD_SIGNATURE, or NOT_FOUND.'
].join('\n');

const formatDocTypes = (types = []) => {
  if (!types.length) return 'none configured';
  return types
    .map((t) => {
      const files = (t.requirements || [])
        .map((r) => `${r.label} (${r.required === false ? 'optional' : 'required'})`)
        .join(', ');
      const validity = t.validityDays > 0 ? `valid ${t.validityDays} days` : 'no expiry';
      return `• ${t.name}: ${t.processingDays} working day(s), ${validity}; files: ${files || 'none required'}`;
    })
    .join('\n');
};

export const askAssistant = async ({ question, user, types = [], applications = [] }) => {
  const keywordTopic = detectTopic(question);
  let topic = keywordTopic;
  let intentSource = 'keyword';

  if (keywordTopic === 'general') {
    const mlIntent = await classifyTopicWithPython(question);
    if (mlIntent?.topic && mlIntent.confidence >= 0.35) {
      topic = mlIntent.topic;
      intentSource = mlIntent.model_name || 'python-ml';
    }
  }

  const context = { question, user, types, applications };

  // Bypass caching when student application status may vary dynamically;
  // cache general document/verification guidance per user/guest and type schema.
  const appState = applications.slice(0, 5).map((a) => `${a._id}:${a.status}`).join(',');
  const cacheKey = topic === 'status'
    ? null
    : `assistant:${normalize(question)}:${user?._id || 'guest'}:${types.length}:${appState}`;
  const cached = cacheKey ? cacheGet(cacheKey) : null;
  if (cached) return { ...cached, cached: true };

  if (cloudAvailable()) {
    const prompt = [
      `QUESTION: ${question}`,
      '',
      'AVAILABLE CERTIFICATE TYPES:',
      formatDocTypes(types),
      '',
      'PLATFORM FACTS:',
      PLATFORM_FACTS,
      '',
      user
        ? `CURRENT USER: ${user.fullName || user.username} (role: ${user.role}, department: ${user.department})`
        : 'CURRENT USER: public visitor (not signed in)',
      user?.role === 'STUDENT'
        ? applications.length
          ? `THEIR RECENT APPLICATIONS: ${applications.slice(0, 5).map((a) => `${a.documentTypeName} = ${a.status}`).join(', ')}`
          : 'THEIR RECENT APPLICATIONS: none yet'
        : ''
    ]
      .filter(Boolean)
      .join('\n');

    const cloudAnswer = await complete({ system: CLOUD_SYSTEM, prompt, maxTokens: 320 });
    if (cloudAnswer) {
      const payload = {
        answer: cloudAnswer,
        source: 'cloud',
        topic,
        suggestions: TOPICS.find((t) => t.id === topic)?.suggestions || ['How do I apply?', 'How does verification work?']
      };
      return cacheKey ? cacheSet(cacheKey, payload, 10 * 60 * 1000) : payload;
    }
  }

  const builder = LOCAL_ANSWERS[topic] || LOCAL_ANSWERS.general;
  const fallback = {
    answer: builder(context),
    source: 'local',
    intentSource,
    topic,
    suggestions: TOPICS.find((t) => t.id === topic)?.suggestions || ['Which documents can I get?', 'How do I apply?', 'How does verification work?']
  };
  return cacheKey ? cacheSet(cacheKey, fallback, 5 * 60 * 1000) : fallback;
};
