import env from '../../config/env.js';

// Optional cloud layer. Local analysis is always the source of truth; the cloud
// only adds a written summary and a second opinion on field extraction.
// Disabled by default so the app runs with no API key and no internet.

export const cloudAvailable = () => env.ai.cloudEnabled && Boolean(env.ai.cloudKey);

// Last outcome of a real cloud call, surfaced by GET /api/ai/status so a wrong
// key, a retired model name or a quota error is visible instead of silently
// falling back to the local engine.
const diagnostics = { lastError: null, lastSuccessAt: null, calls: 0, resolvedModel: null, modelSource: null };

const note = (outcome) => {
  diagnostics.calls += 1;
  if (outcome.ok) {
    diagnostics.lastError = null;
    diagnostics.lastSuccessAt = new Date().toISOString();
  } else {
    diagnostics.lastError = outcome.message;
  }
};

const TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 8000);

export const cloudDiagnostics = () => ({ ...diagnostics, timeoutMs: TIMEOUT_MS });

// Model names get retired (gemini-1.5-flash already returns 404), so unless a
// model is pinned in .env we ask the API which ones exist and pick the best
// cheap text model from the live list.
const DEFAULT_MODEL = 'gemini-3.1-flash-lite-preview';
const EXCLUDE = /image|tts|live|transcribe|audio|embedding|veo|imagen|nano-banana|robotics|computer-use|deep-research|customtools/i;

export const rankModels = (names = []) => {
  const usable = [...new Set(names)].filter((name) => name && !EXCLUDE.test(name));
  const preferences = [
    /^gemini-3\.1-flash-lite-preview$/i,
    /^gemini-3(?:\.\d+)?-flash-lite/i,
    /^gemini-3(?:\.\d+)?-flash/i,
    /^gemini-flash-lite-latest$/i,
    /^gemini-flash-latest$/i,
    /^gemini-3/i,
    /^gemini-[\d.]+-flash-lite/i,
    /^gemini-[\d.]+-flash/i,
    /flash/i
  ];
  const score = (name) => {
    const idx = preferences.findIndex((p) => p.test(name));
    return idx === -1 ? preferences.length : idx;
  };
  return usable.sort((a, b) => score(a) - score(b));
};

export const pickModel = (names = []) => rankModels(names)[0] || null;

const listGeminiModels = async () => {
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
      headers: { 'x-goog-api-key': env.ai.cloudKey },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!res.ok) {
      note({ ok: false, message: `Model list failed: HTTP ${res.status} ${(await res.text()).slice(0, 120)}` });
      return [];
    }
    const json = await res.json();
    const names = (json.models || [])
      .filter((model) => (model.supportedGenerationMethods || []).includes('generateContent'))
      .map((model) => String(model.name || '').replace(/^models\//, ''))
      .filter(Boolean);
    return rankModels(names);
  } catch (err) {
    note({ ok: false, message: `Model list failed: ${err.message}` });
    return [];
  }
};

const resolveGeminiModel = async ({ refresh = false, exclude = [], persist = true } = {}) => {
  if (env.ai.cloudModel && !exclude.includes(env.ai.cloudModel)) {
    diagnostics.modelSource = 'configured';
    diagnostics.resolvedModel = env.ai.cloudModel;
    return env.ai.cloudModel;
  }
  if (diagnostics.resolvedModel && !refresh && !exclude.includes(diagnostics.resolvedModel)) {
    return diagnostics.resolvedModel;
  }

  const ranked = await listGeminiModels();
  const discovered = ranked.find((name) => !exclude.includes(name)) || null;
  if (discovered) {
    if (persist) {
      diagnostics.resolvedModel = discovered;
      diagnostics.modelSource = exclude.length > 0 ? 'fallback' : 'auto-detected';
      console.log(`[ai] using Gemini model "${discovered}" (${diagnostics.modelSource})`);
    }
    return discovered;
  }
  if (!exclude.includes(DEFAULT_MODEL)) {
    if (persist) {
      diagnostics.resolvedModel = DEFAULT_MODEL;
      diagnostics.modelSource = 'default';
    }
    return DEFAULT_MODEL;
  }
  return null;
};

// One Gemini call, with a fallback retry if the model is retired (404), overloaded (503),
// or times out. A slow provider must never keep the user waiting longer than TIMEOUT_MS per try.
const geminiCall = async ({ system, prompt, maxTokens, json = false, attempt = 1, tried = [], transientFailure = false }) => {
  const model = await resolveGeminiModel({
    refresh: attempt > 1,
    exclude: tried,
    persist: !transientFailure
  });
  if (!model) return null;

  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: maxTokens,
      ...(json ? { responseMimeType: 'application/json' } : {})
    },
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {})
  };

  let res;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.ai.cloudKey
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      }
    );
  } catch (err) {
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError';
    const message = timedOut ? `Gemini (${model}) timed out after ${TIMEOUT_MS} ms` : err.message;
    note({ ok: false, message });
    if (attempt < 2) {
      return geminiCall({ system, prompt, maxTokens, json, attempt: attempt + 1, tried: [...tried, model], transientFailure: true });
    }
    return null;
  }

  if ([404, 429, 503].includes(res.status) && attempt < 2) {
    const text = (await res.text()).slice(0, 160);
    note({ ok: false, message: `Gemini (${model}) returned ${res.status}: ${text}` });
    return geminiCall({
      system,
      prompt,
      maxTokens,
      json,
      attempt: attempt + 1,
      tried: [...tried, model],
      transientFailure: res.status !== 404
    });
  }

  if (!res.ok) {
    const text = (await res.text()).slice(0, 160);
    note({ ok: false, message: `Gemini (${model}) returned ${res.status}: ${text}` });
    return null;
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim() || null;
  if (!text) {
    note({ ok: false, message: `Gemini (${model}) returned an empty response.` });
    return null;
  }
  if (!transientFailure) diagnostics.resolvedModel = model;
  note({ ok: true });
  return text;
};

const openaiCall = async ({ system, prompt, maxTokens, json = false }) => {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.ai.cloudKey}` },
    body: JSON.stringify({
      model: env.ai.cloudModel || 'gpt-4o-mini',
      messages: [
        ...(system ? [{ role: 'system', content: system }] : []),
        { role: 'user', content: prompt }
      ],
      temperature: json ? 0 : 0.2,
      ...(maxTokens ? { max_tokens: maxTokens } : {}),
      ...(json ? { response_format: { type: 'json_object' } } : {})
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });

  if (!res.ok) {
    note({ ok: false, message: `OpenAI returned ${res.status}: ${(await res.text()).slice(0, 140)}` });
    return { ok: false, status: res.status };
  }

  const data = await res.json();
  note({ ok: true });
  return { ok: true, text: data.choices?.[0]?.message?.content?.trim() || '' };
};

// ---- structured call used by the risk analysis ----------------------------
const PROMPT = `You are helping a college office review a document request.
Given the OCR text of an uploaded supporting document and the student's declared details,
reply with strict JSON only:
{"fieldsFound":{"name":string|null,"enrollmentNo":string|null,"dateOfBirth":string|null},
 "mismatch":boolean,"summary":string}
Keep the summary under 40 words and factual. Do not invent values that are not in the text.`;

export const analyzeWithCloud = async ({ ocrText, declared }) => {
  if (!cloudAvailable()) return { used: false, reason: 'Cloud AI is disabled or has no API key.' };
  if (!ocrText) return { used: false, reason: 'No OCR text available to send.' };

  const prompt = `OCR TEXT:\n${ocrText.slice(0, 4000)}\n\nDECLARED:\n${JSON.stringify(declared)}`;

  try {
    if (env.ai.cloudProvider === 'openai') {
      const res = await openaiCall({ system: PROMPT, prompt, json: true });
      if (!res.ok) return { used: false, reason: `Cloud AI unavailable: HTTP ${res.status}` };
      return { used: true, provider: 'openai', result: safeJson(res.text) };
    }

    const text = await geminiCall({ system: PROMPT, prompt, maxTokens: 400, json: true });
    if (!text) return { used: false, reason: `Cloud AI unavailable: ${diagnostics.lastError || 'no response'}` };
    return { used: true, provider: 'gemini', result: safeJson(text) };
  } catch (err) {
    note({ ok: false, message: err.message });
    return { used: false, reason: `Cloud AI unavailable: ${err.message}` };
  }
};

// ---- free-text completion used by the assistant, summary and explanation ---
export const complete = async ({ system, prompt, maxTokens = 500 }) => {
  if (!cloudAvailable()) return null;

  try {
    if (env.ai.cloudProvider === 'openai') {
      const res = await openaiCall({ system, prompt, maxTokens });
      return res.ok ? res.text || null : null;
    }

    return await geminiCall({ system, prompt, maxTokens });
  } catch (err) {
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError';
    note({ ok: false, message: timedOut ? `Timed out after ${TIMEOUT_MS} ms` : err.message });
    return null;
  }
};

const safeJson = (text) => {
  try {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return { summary: String(text).slice(0, 400) };
  }
};
