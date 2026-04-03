/**
 * ai/index.js — Unified AI interface
 * Supports: Claude (Anthropic) · GPT-4o (OpenAI) · Gemini (Google) · Ollama (local)
 */

const http  = require('http');
const https = require('https');

// ── Claude ────────────────────────────────────────────────────────────────────

// Current Claude models in priority order (newest first as fallbacks)
const CLAUDE_FALLBACKS = [
  'claude-haiku-4-5-20251001',
  'claude-sonnet-4-6',
  'claude-3-5-haiku-20241022',
];

async function generateClaude(system, user, apiKey, model = CLAUDE_FALLBACKS[0]) {
  const fetch = require('node-fetch');

  // Guard: if saved model doesn't look like a Claude model ID, skip it
  const safeModel = (model && model.startsWith('claude-')) ? model : null;

  // Build candidate list: saved model first, then all fallbacks (deduped)
  const seen = new Set();
  const candidates = [];
  for (const m of [safeModel, ...CLAUDE_FALLBACKS]) {
    if (m && !seen.has(m)) { seen.add(m); candidates.push(m); }
  }

  let lastErr;
  for (const m of candidates) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: m,
        max_tokens: 4096,
        system,
        messages: [{ role: 'user', content: user }]
      })
    });
    if (res.ok) {
      const data = await res.json();
      return { text: data.content[0].text };
    }
    const err = await res.text();
    lastErr = new Error(`Claude error ${res.status}: ${err.substring(0, 200)}`);
    console.warn(`[Claude] ${m} failed (${res.status}), trying next…`);
    if (res.status !== 404) break; // only fallback on model-not-found
  }
  throw lastErr;
}

// ── OpenAI ────────────────────────────────────────────────────────────────────

async function generateOpenAI(system, user, apiKey, model = 'gpt-4o') {
  const fetch = require('node-fetch');
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      messages: [
        { role: 'system', content: system },
        { role: 'user',   content: user   }
      ]
    })
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenAI error ${res.status}: ${err.substring(0, 200)}`);
  }
  const data = await res.json();
  return { text: data.choices[0].message.content };
}

// ── Gemini ────────────────────────────────────────────────────────────────────

// Known Gemini text models in priority order (newest → oldest as fallbacks)
const GEMINI_TEXT_FALLBACKS = [
  'gemini-2.5-flash-preview-04-17',
  'gemini-2.5-pro-preview-03-25',
  'gemini-2.0-flash',
  'gemini-2.0-flash-001',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
];

// Discover available text-capable Gemini models for this API key
async function _discoverTextModels(apiKey) {
  const cacheKey = `txt:${apiKey}`;
  const cached = _getCached(cacheKey);
  if (cached) return cached;
  if (_modelInFlight.has(cacheKey)) return _modelInFlight.get(cacheKey);

  const promise = (async () => {
    const fetch = require('node-fetch');
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}&pageSize=200`,
        { timeout: 10000 }
      );
      if (!res.ok) return [];
      const data = await res.json();
      const result = (data.models || [])
        .filter(m =>
          m.supportedGenerationMethods?.includes('generateContent') &&
          !m.name.includes('image') && !m.name.includes('vision') &&
          !m.name.includes('embed') && !m.name.includes('aqa')
        )
        .map(m => m.name.replace('models/', ''))
        .sort((a, b) => {
          const score = n => n.includes('2.5') ? 3 : n.includes('2.0') ? 2 : n.includes('1.5') ? 1 : 0;
          return score(b) - score(a);
        });
      _modelCache.set(cacheKey, { ts: Date.now(), data: result });
      return result;
    } catch { return []; }
  })();

  _modelInFlight.set(cacheKey, promise);
  promise.finally(() => _modelInFlight.delete(cacheKey));
  return promise;
}

async function generateGemini(system, user, apiKey, model = GEMINI_TEXT_FALLBACKS[2]) {
  const fetch = require('node-fetch');

  // Strip any "models/" prefix; guard against non-Gemini model IDs saved by mistake
  let cleanModel = (model || '').replace(/^models\//, '');
  if (!cleanModel.startsWith('gemini-')) cleanModel = null;

  // Discover what's actually available for this key, then fall back to hardcoded list
  const discovered = await _discoverTextModels(apiKey);
  console.log('[Gemini] Available text models:', discovered.slice(0, 5));

  // Build candidate list: saved model first, discovered models, then hardcoded fallbacks (deduped)
  const seen = new Set();
  const candidates = [];
  for (const m of [cleanModel, ...discovered, ...GEMINI_TEXT_FALLBACKS]) {
    if (m && !seen.has(m)) { seen.add(m); candidates.push(m); }
  }

  let lastErr;
  for (const m of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${system}\n\n${user}` }] }],
        generationConfig: { maxOutputTokens: 4096 }
      })
    });
    if (!res.ok) {
      const err = await res.text();
      lastErr = new Error(`Gemini error ${res.status}: ${err.substring(0, 200)}`);
      console.warn(`[Gemini] ${m} failed (${res.status}), trying next…`);
      continue;
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) { lastErr = new Error('Gemini returned empty response'); continue; }
    return { text };
  }
  throw lastErr;
}

// ── Ollama (local) ────────────────────────────────────────────────────────────

function generateOllama(system, user, model = 'llama3.1:8b') {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model,
      prompt: `${system}\n\n${user}`,
      stream: false,
      options: { temperature: 0.7, num_ctx: 4096 }
    });
    const req = http.request(
      {
        hostname: 'localhost', port: 11434, path: '/api/generate',
        method: 'POST', protocol: 'http:',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
        timeout: 120000
      },
      res => {
        let data = '';
        res.on('data', c => { data += c; });
        res.on('end', () => {
          if (res.statusCode !== 200) return reject(new Error(`Ollama error ${res.statusCode}: ${data}`));
          try {
            const parsed = JSON.parse(data);
            const text = (parsed.response || '').trim();
            if (!text) return reject(new Error('Ollama returned empty response'));
            resolve({ text });
          } catch (e) { reject(new Error('Ollama parse error: ' + e.message)); }
        });
      }
    );
    req.setTimeout(120000, () => { req.destroy(new Error('Ollama timed out after 120s')); });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function isOllamaRunning() {
  return new Promise(resolve => {
    const req = http.request(
      { hostname: 'localhost', port: 11434, path: '/api/tags', method: 'GET', protocol: 'http:' },
      res => { res.resume(); resolve(res.statusCode < 500); }
    );
    req.setTimeout(3000, () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
    req.end();
  });
}

async function listOllamaModels() {
  return new Promise(resolve => {
    const req = http.request(
      { hostname: 'localhost', port: 11434, path: '/api/tags', method: 'GET', protocol: 'http:' },
      res => {
        let data = '';
        res.on('data', c => { data += c; });
        res.on('end', () => {
          try {
            const p = JSON.parse(data);
            resolve((p.models || []).map(m => ({
              name:          m.name,
              size:          m.size || 0,
              paramSize:     m.details?.parameter_size   || '',
              family:        m.details?.family           || '',
              quantization:  m.details?.quantization_level || '',
              modifiedAt:    m.modified_at || null,
            })));
          } catch { resolve([]); }
        });
      }
    );
    req.setTimeout(5000, () => { req.destroy(); resolve([]); });
    req.on('error', () => resolve([]));
    req.end();
  });
}

// ── Gemini Image Generation ───────────────────────────────────────────────────

/**
 * Use the Gemini ListModels endpoint to find which image-capable models this
 * API key can actually access.  Returns two arrays:
 *   gemini  — models that use generateContent + responseModalities:['IMAGE']
 *   imagen  — models that use the predict endpoint (Imagen 3 family)
 */
// Cache + in-flight deduplication per API key (cleared after 10 min)
const _modelCache    = new Map(); // key → { ts, data }
const _modelInFlight = new Map(); // key → Promise (deduplicates concurrent callers)

function _getCached(key) {
  const entry = _modelCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > 10 * 60 * 1000) { _modelCache.delete(key); return null; }
  return entry.data;
}

async function _discoverImageModels(apiKey) {
  const cacheKey = `img:${apiKey}`;
  const cached = _getCached(cacheKey);
  if (cached) return cached;

  // If another caller is already fetching, share its promise
  if (_modelInFlight.has(cacheKey)) return _modelInFlight.get(cacheKey);

  const promise = (async () => {

  const fetch = require('node-fetch');
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}&pageSize=200`
    );
    if (!res.ok) return { gemini: [], imagen: [] };
    const data = await res.json();
    const all  = data.models || [];

    // Native Gemini image-generation models (generateContent endpoint)
    const gemini = all
      .filter(m =>
        m.supportedGenerationMethods?.includes('generateContent') &&
        (m.name.includes('image-generation') ||
         (m.name.includes('imagen') && m.supportedGenerationMethods.includes('generateContent')))
      )
      .map(m => m.name.replace('models/', ''));

    // Imagen models that use the predict endpoint
    const imagen = all
      .filter(m =>
        m.supportedGenerationMethods?.includes('predict') &&
        m.name.includes('imagen')
      )
      .map(m => m.name.replace('models/', ''))
      .sort((a, b) => b.localeCompare(a)); // highest version first

    console.log('[ImageGen] Available generateContent image models:', gemini);
    console.log('[ImageGen] Available Imagen (predict) models:', imagen);
    const result = { gemini, imagen };
    _modelCache.set(cacheKey, { ts: Date.now(), data: result });
    return result;
  } catch (e) {
    console.warn('[ImageGen] ListModels failed:', e.message);
    return { gemini: [], imagen: [] };
  }
  })();

  _modelInFlight.set(cacheKey, promise);
  promise.finally(() => _modelInFlight.delete(cacheKey));
  return promise;
}

async function _imagenRequest(prompt, apiKey, model) {
  const fetch = require('node-fetch');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instances:  [{ prompt }],
      parameters: { sampleCount: 1 }
    })
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`${res.status}: ${err.substring(0, 300)}`);
  }
  const data = await res.json();
  const b64 = data.predictions?.[0]?.bytesBase64Encoded;
  if (!b64) throw new Error('No image in Imagen response');
  return b64;
}

async function _geminiNativeImageRequest(prompt, apiKey, model) {
  const fetch = require('node-fetch');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents:         [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['IMAGE'] }
    })
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`${res.status}: ${err.substring(0, 300)}`);
  }
  const data = await res.json();
  const part = data.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
  if (!part) throw new Error('Model returned no image data (text-only response)');
  return part.inlineData.data; // base64
}

async function generateImage(prompt, apiKey) {
  const fs      = require('fs');
  const path    = require('path');
  const { app } = require('electron');

  // Discover which image models this key can actually access
  const { gemini, imagen } = await _discoverImageModels(apiKey);

  const candidates = [];
  for (const m of gemini) candidates.push({ model: m, api: 'generateContent' });
  for (const m of imagen) candidates.push({ model: m, api: 'predict' });

  if (!candidates.length) {
    candidates.push(
      { model: 'gemini-2.0-flash-preview-image-generation', api: 'generateContent' },
      { model: 'imagen-3.0-fast-generate-001',              api: 'predict'         },
      { model: 'imagen-3.0-generate-002',                   api: 'predict'         },
    );
  }

  // Try top candidates in parallel — take whichever responds first successfully
  // This avoids waiting sequentially for a slow model before trying a faster one
  const imgDir = path.join(app.getPath('userData'), 'v3_images');
  if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });

  const tryOne = async ({ model, api }) => {
    console.log(`[ImageGen] Trying ${api} → ${model}`);
    const b64 = api === 'predict'
      ? await _imagenRequest(prompt, apiKey, model)
      : await _geminiNativeImageRequest(prompt, apiKey, model);
    const imgPath = path.join(imgDir, `img_${Date.now()}_${Math.random().toString(36).slice(2)}.png`);
    fs.writeFileSync(imgPath, Buffer.from(b64, 'base64'));
    console.log(`[ImageGen] ✓ ${model}`);
    return imgPath;
  };

  // Race top 2 candidates in parallel; fall back sequentially to rest
  const top  = candidates.slice(0, 2);
  const rest = candidates.slice(2);

  // Promise.any — resolves with first success, rejects only if ALL fail
  const raceTop = (list) => Promise.any(list.map(c => tryOne(c)));

  try {
    return await raceTop(top);
  } catch {
    // top candidates all failed — try remainder sequentially
    for (const c of rest) {
      try { return await tryOne(c); } catch (e) { console.warn(`[ImageGen] ✗ ${c.model}: ${e.message}`); }
    }
  }

  throw new Error(
    `Image generation failed — tried ${candidates.map(c => c.model).join(', ')}.\n` +
    `Make sure your Google API key has the Gemini API and image generation enabled.`
  );
}

// ── OpenAI DALL-E Image Generation ───────────────────────────────────────────

async function generateImageDALLE(prompt, apiKey) {
  const fetch = require('node-fetch');
  const fs    = require('fs');
  const path  = require('path');
  const { app } = require('electron');

  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'dall-e-3', prompt, n: 1, size: '1024x1024', response_format: 'b64_json' })
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`DALL-E error ${res.status}: ${err.substring(0, 200)}`);
  }
  const data = await res.json();
  const b64  = data.data[0].b64_json;
  if (!b64) throw new Error('No image data returned');

  const imgDir  = path.join(app.getPath('userData'), 'v3_images');
  if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });
  const imgPath = path.join(imgDir, `img_${Date.now()}.png`);
  fs.writeFileSync(imgPath, Buffer.from(b64, 'base64'));
  return imgPath;
}

// ── Veo 3 Video Generation ────────────────────────────────────────────────────

async function generateVideoVeo(prompt, apiKey, onProgress) {
  const fetch   = require('node-fetch');
  const fs      = require('fs');
  const path    = require('path');
  const { app } = require('electron');

  const progress = (msg) => { console.log('[Veo3]', msg); if (onProgress) onProgress(msg); };

  progress('Submitting to Veo 3…');

  // Try veo-3 first, fall back to veo-2 if not accessible
  const models = ['veo-3.0-generate-preview', 'veo-2.0-generate-001'];
  let operation, usedModel;

  for (const model of models) {
    const startRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateVideo?key=${apiKey}`,
      {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt:           { text: prompt },
          generationConfig: { durationSeconds: 8, aspectRatio: '16:9' }
        })
      }
    );
    if (startRes.ok) {
      operation  = await startRes.json();
      usedModel  = model;
      break;
    }
    const errTxt = await startRes.text();
    console.warn(`[Veo3] ${model} failed (${startRes.status}): ${errTxt.slice(0, 200)}`);
    if (startRes.status === 403 || startRes.status === 404) continue;
    throw new Error(`Veo start failed ${startRes.status}: ${errTxt.substring(0, 300)}`);
  }

  if (!operation) throw new Error('No Veo model accessible. Ensure your Google API key has Veo access enabled.');
  const opName = operation.name;
  if (!opName) throw new Error('Veo did not return an operation name');

  progress(`Generating with ${usedModel} — this takes 1-3 minutes…`);

  // Poll every 8 s, up to 5 minutes (≈38 attempts)
  for (let i = 0; i < 38; i++) {
    await new Promise(r => setTimeout(r, 8000));
    const elapsed = Math.round((i + 1) * 8);
    progress(`Generating… ${elapsed}s elapsed`);

    const pollRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${opName}?key=${apiKey}`
    );
    if (!pollRes.ok) continue;
    const pollData = await pollRes.json();
    if (!pollData.done) continue;

    if (pollData.error) throw new Error(`Veo generation failed: ${pollData.error.message}`);

    // Response structure varies between Veo 2 and Veo 3
    const videos = pollData.response?.videos || pollData.response?.generatedSamples || [];
    const videoEntry = videos[0];
    const videoUri = videoEntry?.uri || videoEntry?.video?.uri;
    if (!videoUri) throw new Error('No video URI in Veo response');

    progress('Downloading video…');
    const videoRes = await fetch(videoUri.includes('?') ? videoUri : `${videoUri}?key=${apiKey}`);
    if (!videoRes.ok) throw new Error('Failed to download Veo video');
    const buffer = await videoRes.buffer();

    const videoDir = path.join(app.getPath('userData'), 'v3_videos');
    if (!fs.existsSync(videoDir)) fs.mkdirSync(videoDir, { recursive: true });
    const videoPath = path.join(videoDir, `video_${Date.now()}.mp4`);
    fs.writeFileSync(videoPath, buffer);
    progress('Video ready!');
    return videoPath;
  }
  throw new Error('Veo generation timed out after 5 minutes');
}

// ── Main entry point ──────────────────────────────────────────────────────────

/**
 * generate({ system, user, config })
 * config = { provider, apiKey, model, ollamaModel, aiMode }
 *
 * aiMode: 'cloud' | 'local' | 'hybrid'
 * provider: 'claude' | 'openai' | 'gemini'
 */
async function generate({ system, user, config = {} }) {
  const mode = config.aiMode || 'cloud';

  if (mode === 'local') {
    const running = await isOllamaRunning();
    if (!running) throw new Error('Ollama is not running. Start Ollama or switch to Cloud mode in Settings.');
    return generateOllama(system, user, config.ollamaModel || 'llama3.1:8b');
  }

  if (mode === 'hybrid') {
    const running = await isOllamaRunning();
    if (running) return generateOllama(system, user, config.ollamaModel || 'llama3.1:8b');
    // fall through to cloud
  }

  // Cloud
  const provider = config.provider || 'claude';
  const apiKey   = config.apiKey;
  if (!apiKey) throw new Error(`No API key set for ${provider}. Add it in Settings → AI.`);

  if (provider === 'openai') return generateOpenAI(system, user, apiKey, config.model || 'gpt-4o');
  if (provider === 'gemini') return generateGemini(system, user, apiKey, config.model || 'gemini-2.0-flash');
  return generateClaude(system, user, apiKey, config.model || 'claude-3-5-haiku-20241022');
}

// Pre-warm discovery caches in parallel with text generation to eliminate cold-start delay
async function warmImageCache(apiKey) {
  await Promise.all([
    _discoverImageModels(apiKey),
    _discoverTextModels(apiKey),
  ]);
}

module.exports = { generate, generateImage, generateImageDALLE, generateVideoVeo, isOllamaRunning, listOllamaModels, warmImageCache };
