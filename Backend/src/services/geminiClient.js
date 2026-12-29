/**
 * geminiClient.js
 *
 * Small shared Gemini client with:
 *   - API-key sanitisation
 *   - bounded retries for 429/5xx/network timeouts
 *   - automatic model cascade across available flash models
 *
 * Used by the Writer/Reviewer services. The Analyzer keeps its own tuned
 * entry point in analyzerService.js.
 */

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export function sanitizeGeminiError(msg, apiKey) {
  if (!msg || typeof msg !== 'string') return 'Unknown error';
  let clean = msg;
  if (apiKey) clean = clean.replaceAll(apiKey, '[REDACTED]');
  clean = clean.replace(/key=[a-zA-Z0-9_\-]+/g, 'key=[REDACTED]');
  return clean;
}

export function getWriterCandidateModels() {
  const configured = (process.env.GEMINI_WRITER_MODEL || process.env.GEMINI_MODEL || '').trim();
  // Fast, low-latency lite models first; larger/thinking models only as fallback
  // so a single slow model cannot stall manuscript generation.
  const defaults = [
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-3.5-flash',
    'gemini-3.8-flash',
  ];
  return configured ? [configured, ...defaults.filter((m) => m !== configured)] : defaults;
}

async function fetchWithRetry(url, options, { maxRetries = 1, timeoutMs = 90000 } = {}) {
  let lastErr = null;
  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timeoutId);
      if ((res.status === 429 || res.status === 500 || res.status === 503) && attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, 1800 * attempt));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      lastErr = err;
      if (attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, 1800 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

/**
 * Call Gemini with model cascade. Returns the raw text content.
 */
export async function callGemini({
  systemInstruction,
  userPrompt,
  temperature = 0.4,
  maxOutputTokens = 8192,
  responseMimeType = 'application/json',
  timeoutMs = 90000,
  models,
  apiKey,
}) {
  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('GEMINI_API_KEY is not configured. Real research writing requires a valid Gemini API key.');
  }

  const candidateModels = Array.isArray(models) && models.length > 0 ? models : getWriterCandidateModels();
  let lastError = null;

  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    const url = `${GEMINI_API_BASE}/${model}:generateContent?key=${key}`;
    try {
      const res = await fetchWithRetry(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: userPrompt }] }],
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: {
              responseMimeType,
              temperature,
              maxOutputTokens,
            },
          }),
        },
        // Across-model cascade is the retry mechanism; do not spend another
        // full timeout on a model that already failed or timed out.
        { maxRetries: 0, timeoutMs }
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        lastError = new Error(`Gemini API HTTP ${res.status}: ${errText.substring(0, 240)}`);
        const retryable = res.status === 429 || res.status === 404 || res.status === 500 || res.status === 503;
        if (retryable && i < candidateModels.length - 1) {
          console.warn(`[GeminiClient] Model ${model} returned HTTP ${res.status}. Trying next model...`);
          continue;
        }
        throw lastError;
      }

      const data = await res.json();
      const content = data.candidates?.[0]?.content?.parts
        ?.map((part) => part?.text)
        .filter((part) => typeof part === 'string')
        .join('') || '';

      if (!content.trim()) {
        lastError = new Error('Gemini returned empty content.');
        if (i < candidateModels.length - 1) continue;
        throw lastError;
      }
      return content;
    } catch (err) {
      lastError = err;
      if (i < candidateModels.length - 1) {
        console.warn(`[GeminiClient] Model ${model} failed: ${sanitizeGeminiError(err.message, key)}. Trying next model...`);
        continue;
      }
    }
  }

  const clean = sanitizeGeminiError(lastError?.message || 'All candidate Gemini models failed', key);
  throw new Error(`Gemini request failed: ${clean}`);
}

/** Robustly extract a JSON object or array from a model response. */
export function parseGeminiJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  let text = String(raw ?? '').trim();
  if (!text) throw new Error('Empty model response.');
  // Strip markdown code fences if present
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(text);
  } catch {
    // Find first JSON value
    const firstObj = text.indexOf('{');
    const firstArr = text.indexOf('[');
    const start = firstObj === -1 ? firstArr : (firstArr === -1 ? firstObj : Math.min(firstObj, firstArr));
    if (start === -1) throw new Error('Model response did not contain JSON.');
    const open = text[start];
    const close = open === '{' ? '}' : ']';
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === open) depth++;
      else if (ch === close) {
        depth--;
        if (depth === 0) {
          const candidate = text.slice(start, i + 1);
          try {
            return JSON.parse(candidate);
          } catch {
            break;
          }
        }
      }
    }
    throw new Error('Model response contained malformed JSON.');
  }
}
