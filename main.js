const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const db   = require('./db');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280, height: 820,
    minWidth: 960, minHeight: 640,
    backgroundColor: '#0C0A09',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    show: false
  });
  mainWindow.loadFile('renderer/index.html');
  mainWindow.once('ready-to-show', () => mainWindow.show());
}

app.whenReady().then(createWindow);
app.on('window-all-closed', e => e.preventDefault());

// ── Helpers ───────────────────────────────────────────────────────────────────

function getAiConfig(wsId) {
  // Try workspace-scoped AI config first (saved by settings UI)
  const wsConfigRaw = wsId ? db.getSetting(`ai_config_${wsId}`) : null;
  const wsConfig = wsConfigRaw ? (() => { try { return JSON.parse(wsConfigRaw); } catch { return null; } })() : null;

  const aiMode      = wsConfig?.aiMode      || db.getSetting('ai_mode', 'cloud');
  const provider    = wsConfig?.provider     || db.getSetting('ai_provider', 'claude');
  const ollamaModel = wsConfig?.ollamaModel  || db.getSetting('ollama_model', 'llama3.1:8b');
  const imageProvider = wsConfig?.imageProvider || db.getSetting('ai_image_provider', 'gemini');
  const videoProvider = wsConfig?.videoProvider || 'none';

  // Default models (nano/fast tier unless user picked something else)
  const defaultModels = {
    claude: 'claude-haiku-4-5-20251001',
    openai: 'gpt-4o-mini',
    gemini: 'gemini-2.0-flash',
  };
  // Per-provider model keys prevent one provider's model ID from bleeding into another
  const modelMap = {
    claude: wsConfig?.model_claude || (wsConfig?.model?.startsWith('claude-') ? wsConfig.model : null) || defaultModels.claude,
    openai: wsConfig?.model_openai || (wsConfig?.model?.startsWith('gpt-')    ? wsConfig.model : null) || defaultModels.openai,
    gemini: wsConfig?.model_gemini || (wsConfig?.model?.startsWith('gemini-') ? wsConfig.model : null) || defaultModels.gemini,
  };
  const keyMap = {
    anthropic_key: db.getKey('anthropic_key') || db.getKey('anthropic'),
    openai_key:    db.getKey('openai_key')    || db.getKey('openai'),
    google_key:    db.getKey('google_key')    || db.getKey('google'),
  };

  const providerKeyName = { claude: 'anthropic_key', openai: 'openai_key', gemini: 'google_key' }[provider] || 'anthropic_key';
  const imgKeyName      = { gemini: 'google_key', dalle: 'openai_key' }[imageProvider] || 'google_key';

  return {
    aiMode,
    provider,
    imageProvider,
    videoProvider,
    ollamaModel,
    apiKey:      keyMap[providerKeyName] || null,
    model:       modelMap[provider] || null,
    imageApiKey: keyMap[imgKeyName] || null,
  };
}

function getBufferCreds(wsId) {
  const row = db.prepare("SELECT value FROM app_settings WHERE key=?").get(`buffer_${wsId}`);
  if (!row) return null;
  try { return JSON.parse(row.value); } catch { return null; }
}

// ── Workspaces ────────────────────────────────────────────────────────────────

ipcMain.handle('workspaces:list', () =>
  db.prepare('SELECT * FROM workspaces ORDER BY created_at').all()
);
ipcMain.handle('workspaces:get', (e, id) =>
  db.prepare('SELECT * FROM workspaces WHERE id=?').get(id)
);
ipcMain.handle('workspaces:create', (e, data) => {
  const r = db.prepare(
    'INSERT INTO workspaces (name, brand_voice, image_style, agent_directives, primary_color) VALUES (?,?,?,?,?)'
  ).run(data.name, data.brand_voice || '', data.image_style || '', data.agent_directives || '', data.primary_color || '#FF5722');
  return db.prepare('SELECT * FROM workspaces WHERE id=?').get(r.lastInsertRowid);
});
ipcMain.handle('workspaces:update', (e, id, data) => {
  const cur = db.prepare('SELECT * FROM workspaces WHERE id=?').get(id) || {};
  db.prepare('UPDATE workspaces SET name=?, brand_voice=?, image_style=?, agent_directives=?, primary_color=? WHERE id=?')
    .run(
      data.name               ?? cur.name,
      data.brand_voice        ?? cur.brand_voice,
      data.image_style        ?? cur.image_style,
      data.agent_directives   ?? cur.agent_directives ?? '',
      data.primary_color      ?? cur.primary_color,
      id
    );
  return db.prepare('SELECT * FROM workspaces WHERE id=?').get(id);
});
ipcMain.handle('workspaces:delete', (e, id) => {
  db.prepare('DELETE FROM workspaces WHERE id=?').run(id);
  return true;
});

// ── Library ───────────────────────────────────────────────────────────────────

ipcMain.handle('library:list', (e, wsId) =>
  db.prepare('SELECT * FROM library_items WHERE workspace_id=? ORDER BY created_at DESC').all(wsId)
);

ipcMain.handle('library:add', (e, wsId, data) => {
  const words = (data.content || '').split(/\s+/).filter(Boolean).length;
  const r = db.prepare(
    'INSERT INTO library_items (workspace_id, title, content, type, source_url, word_count) VALUES (?,?,?,?,?,?)'
  ).run(wsId, data.title || 'Untitled', data.content || '', data.type || 'text', data.source_url || null, words);
  return db.prepare('SELECT * FROM library_items WHERE id=?').get(r.lastInsertRowid);
});

ipcMain.handle('library:update', (e, id, data) => {
  const words = (data.content || '').split(/\s+/).filter(Boolean).length;
  db.prepare('UPDATE library_items SET title=?, content=?, word_count=? WHERE id=?')
    .run(data.title, data.content, words, id);
  return db.prepare('SELECT * FROM library_items WHERE id=?').get(id);
});

ipcMain.handle('library:toggle', (e, id, active) => {
  db.prepare('UPDATE library_items SET active=? WHERE id=?').run(active ? 1 : 0, id);
  return true;
});

ipcMain.handle('library:delete', (e, id) => {
  db.prepare('DELETE FROM library_items WHERE id=?').run(id);
  return true;
});

ipcMain.handle('library:importFile', async (e, wsId, filePath) => {
  const fs   = require('fs');
  const path = require('path');
  const ext  = path.extname(filePath).toLowerCase();
  const name = path.basename(filePath, ext);

  let text = '';
  if (ext === '.txt' || ext === '.md') {
    text = fs.readFileSync(filePath, 'utf8');

  } else if (ext === '.docx') {
    try {
      const mammoth = require('mammoth');
      const result  = await mammoth.extractRawText({ path: filePath });
      text = (result.value || '').trim();
      if (text.length < 10) throw new Error('Empty document');
    } catch (e) {
      text = `[Word document: ${name}. Text could not be extracted: ${e.message}. Please paste the content manually.]`;
    }

  } else if (ext === '.pdf') {
    try {
      // Best-effort PDF text extraction (strips binary, keeps printable ASCII)
      const buf = fs.readFileSync(filePath);
      // Extract text between BT/ET blocks — crude but works for many PDFs
      const raw  = buf.toString('latin1');
      const chunks = [];
      const re = /\(([^)]{1,400})\)\s*Tj/g;
      let m;
      while ((m = re.exec(raw)) !== null) chunks.push(m[1]);
      text = chunks.join(' ').replace(/\\n/g, '\n').replace(/\s+/g, ' ').trim();
      if (text.length < 50) {
        // Fallback: strip non-printable bytes
        text = buf.toString('utf8').replace(/[^\x20-\x7E\n\r]/g, ' ').replace(/\s+/g, ' ').trim();
      }
      if (text.length < 50) throw new Error('Could not extract readable text');
    } catch {
      text = `[PDF: ${name}. Content could not be extracted automatically — please paste the text manually.]`;
    }

  } else {
    // Plain text fallback
    try {
      text = fs.readFileSync(filePath, 'utf8');
    } catch {
      text = `[File: ${name}. Could not read as text.]`;
    }
  }

  const words = text.split(/\s+/).filter(Boolean).length;
  const r = db.prepare(
    'INSERT INTO library_items (workspace_id, title, content, type, word_count) VALUES (?,?,?,?,?)'
  ).run(wsId, name, text, 'document', words);
  return db.prepare('SELECT * FROM library_items WHERE id=?').get(r.lastInsertRowid);
});

ipcMain.handle('library:scrapeUrl', async (e, wsId, url) => {
  const fetch = require('node-fetch');
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; v3social/1.0)' },
      timeout: 15000
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    // Strip HTML tags
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 12000);

    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch?.[1]?.trim() || new URL(url).hostname;
    const words = text.split(/\s+/).filter(Boolean).length;

    const r = db.prepare(
      'INSERT INTO library_items (workspace_id, title, content, type, source_url, word_count) VALUES (?,?,?,?,?,?)'
    ).run(wsId, title, text, 'url', url, words);
    return db.prepare('SELECT * FROM library_items WHERE id=?').get(r.lastInsertRowid);
  } catch (err) {
    throw new Error(`Could not scrape URL: ${err.message}`);
  }
});

// ── Posts ─────────────────────────────────────────────────────────────────────

ipcMain.handle('posts:list', (e, wsId, status) => {
  // Draft/approved: sort by scheduled_at ASC (upcoming first), unscheduled after
  // History (in_buffer/published): sort by pushed_at DESC (most recent first)
  if (status === 'draft' || status === 'approved') {
    return db.prepare(
      `SELECT * FROM posts WHERE workspace_id=? AND status=?
       ORDER BY CASE WHEN scheduled_at IS NOT NULL THEN 0 ELSE 1 END ASC,
                scheduled_at ASC, created_at ASC`
    ).all(wsId, status);
  }
  if (status && status !== 'all') {
    return db.prepare('SELECT * FROM posts WHERE workspace_id=? AND status=? ORDER BY created_at DESC').all(wsId, status);
  }
  // All posts: actionable first by schedule, then history
  return db.prepare(
    `SELECT * FROM posts WHERE workspace_id=?
     ORDER BY CASE status WHEN 'draft' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END ASC,
              CASE WHEN scheduled_at IS NOT NULL AND status IN ('draft','approved') THEN 0 ELSE 1 END ASC,
              scheduled_at ASC, created_at DESC`
  ).all(wsId);
});

ipcMain.handle('posts:create', (e, data) => {
  const r = db.prepare(
    'INSERT INTO posts (workspace_id, content, image_prompt, format, status, topic, target_channels) VALUES (?,?,?,?,?,?,?)'
  ).run(
    data.workspace_id, data.content || '', data.image_prompt || null,
    data.format || 'text', data.status || 'draft',
    data.topic || null, data.target_channels || null
  );
  return db.prepare('SELECT * FROM posts WHERE id=?').get(r.lastInsertRowid);
});

ipcMain.handle('posts:update', (e, id, data) => {
  const cur = db.prepare('SELECT * FROM posts WHERE id=?').get(id) || {};
  // Use explicit null check: `data.x === null` means "clear this field"
  const pick = (key) => Object.prototype.hasOwnProperty.call(data, key) ? data[key] : cur[key];
  db.prepare('UPDATE posts SET content=?, image_prompt=?, image_path=?, format=?, status=?, target_channels=?, scheduled_at=? WHERE id=?')
    .run(
      pick('content'),
      pick('image_prompt'),
      pick('image_path'),
      pick('format'),
      pick('status'),
      pick('target_channels'),
      pick('scheduled_at'),
      id
    );
  return db.prepare('SELECT * FROM posts WHERE id=?').get(id);
});

ipcMain.handle('posts:approve', (e, id) => {
  db.prepare("UPDATE posts SET status='approved' WHERE id=?").run(id);
  return true;
});

ipcMain.handle('posts:delete', (e, id) => {
  const post = db.prepare('SELECT image_path FROM posts WHERE id=?').get(id);
  if (post?.image_path) {
    try { require('fs').unlinkSync(post.image_path); } catch (_) {}
  }
  db.prepare('DELETE FROM posts WHERE id=?').run(id);
  return true;
});

// ── Push to Buffer ────────────────────────────────────────────────────────────

ipcMain.handle('posts:pushToBuffer', async (e, postIds, pushOpts = {}) => {
  // pushOpts: { mode: 'shareNow'|'addToQueue'|'customScheduled', dueAt?: ISO string }
  const buffer = require('./platforms/buffer');
  const results = [];

  for (const postId of postIds) {
    const post = db.prepare('SELECT * FROM posts WHERE id=?').get(postId);
    if (!post) { results.push({ postId, ok: false, error: 'Post not found' }); continue; }

    const creds = getBufferCreds(post.workspace_id);
    if (!creds || !creds.token) {
      results.push({ postId, ok: false, error: 'Buffer not connected for this workspace' });
      continue;
    }

    // Use post-level channel override, or workspace defaults
    let channelIds;
    try {
      channelIds = post.target_channels ? JSON.parse(post.target_channels) : (creds.channelIds || []);
    } catch { channelIds = creds.channelIds || []; }

    if (!channelIds || channelIds.length === 0) {
      results.push({ postId, ok: false, error: 'No channels selected for this post' });
      continue;
    }

    try {
      // Build channel pairs with service info for platform filtering
      const channelMap = {};
      if (creds.channels) creds.channels.forEach(c => { channelMap[c.id] = c; });
      const channelPairs = channelIds.map(id => ({
        channelId: id,
        text:      post.content,
        service:   channelMap[id]?.service || 'unknown',
      }));

      const cachedUrl    = post.image_public_url || null;
      const cachedVidUrl = post.video_public_url || null;

      // Resolve push mode & dueAt
      // pushOpts takes priority; fall back to post.scheduled_at for backward compat
      const pushMode = pushOpts.mode || (post.scheduled_at ? 'customScheduled' : 'shareNow');
      const pushDueAt = pushOpts.mode === 'customScheduled'
        ? (pushOpts.dueAt || post.scheduled_at || null)
        : (pushOpts.mode === 'shareNow' || pushOpts.mode === 'addToQueue' ? null : post.scheduled_at || null);

      const { postIds, imageUrl, skipped } = await buffer.pushPost(
        creds.token,
        channelPairs,
        cachedUrl ? null : post.image_path,
        cachedUrl,
        pushDueAt,
        cachedVidUrl ? null : (post.video_path || null),
        cachedVidUrl,
        pushMode
      );

      // Cache uploaded image URL
      if (imageUrl && !post.image_public_url) {
        db.prepare('UPDATE posts SET image_public_url=? WHERE id=?').run(imageUrl, postId);
      }
      db.prepare("UPDATE posts SET status='in_buffer', buffer_post_id=?, pushed_at=CURRENT_TIMESTAMP WHERE id=?")
        .run(JSON.stringify(postIds), postId);
      results.push({
        postId, ok: true, bufferIds: postIds,
        warning: skipped?.length ? `Skipped ${skipped.join(', ')} — requires an image` : null,
      });
    } catch (err) {
      results.push({ postId, ok: false, error: err.message });
    }
  }

  return results;
});

// ── Generate ──────────────────────────────────────────────────────────────────

function nextScheduledSlot(schedule, afterDate = new Date()) {
  const DAY_NAMES = ['sun','mon','tue','wed','thu','fri','sat'];
  const days  = schedule.days?.length  ? schedule.days  : ['mon','tue','wed','thu','fri'];
  const times = schedule.times?.length ? [...schedule.times].sort() : ['09:00'];
  const d = new Date(afterDate);
  for (let attempt = 0; attempt < 45; attempt++) {
    const dayName = DAY_NAMES[d.getDay()];
    if (days.includes(dayName)) {
      for (const t of times) {
        const [hh, mm] = t.split(':').map(Number);
        const slot = new Date(d);
        slot.setHours(hh, mm, 0, 0);
        if (slot > afterDate) return slot.toISOString();
      }
    }
    d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
  }
  return null; // no slot found in 45 days → fall back to addToQueue
}

// ── Smart Scheduling Engine ───────────────────────────────────────────────────

/**
 * Return a Set of already-occupied time slot keys (ISO minute-precision strings)
 * for a given workspace. Checks:
 *  1. Draft/approved posts that already have scheduled_at
 *  2. In-buffer/published posts (their scheduled_at or pushed_at)
 */
function getOccupiedSlots(wsId) {
  const rows = db.prepare(`
    SELECT scheduled_at, pushed_at, status FROM posts
    WHERE workspace_id=?
      AND (scheduled_at IS NOT NULL OR pushed_at IS NOT NULL)
  `).all(wsId);

  const slots = new Set();
  rows.forEach(r => {
    const ts = r.scheduled_at || r.pushed_at;
    if (!ts) return;
    try {
      const d = new Date(ts);
      d.setSeconds(0, 0); // round to minute for collision detection
      slots.add(d.toISOString());
    } catch (_) {}
  });
  return slots;
}

/**
 * Assign schedule slots to unscheduled draft/approved posts (oldest first).
 * Skips slots already occupied by other posts (local DB).
 * Returns number of posts that received a slot.
 */
function assignScheduleSlots(wsId, schedule) {
  if (!schedule?.days?.length || !schedule?.times?.length) return 0;

  const unscheduled = db.prepare(`
    SELECT id FROM posts
    WHERE workspace_id=? AND status IN ('draft','approved') AND scheduled_at IS NULL
    ORDER BY created_at ASC
  `).all(wsId);

  if (!unscheduled.length) return 0;

  const occupied = getOccupiedSlots(wsId);
  let cursor     = new Date(); // start from now
  let assigned   = 0;

  for (const { id } of unscheduled) {
    let slot = null;
    let safety = 0;

    while (safety < 300) {
      const candidate = nextScheduledSlot(schedule, cursor);
      if (!candidate) break;

      // Round to minute for collision check
      const d = new Date(candidate);
      d.setSeconds(0, 0);
      const key = d.toISOString();

      if (!occupied.has(key)) {
        slot = candidate;
        occupied.add(key); // reserve for next iteration
        // Advance cursor past this slot so the next post lands on a different slot
        cursor = new Date(new Date(candidate).getTime() + 30000); // 30 s after
        break;
      }
      // Slot taken — advance cursor past it and try again
      cursor = new Date(new Date(candidate).getTime() + 30000);
      safety++;
    }

    if (slot) {
      db.prepare('UPDATE posts SET scheduled_at=? WHERE id=?').run(slot, id);
      assigned++;
    }
  }

  console.log(`[Scheduler] Assigned ${assigned} slot(s) for workspace ${wsId}`);
  return assigned;
}

/**
 * Clear and reassign ALL draft/approved posts to fresh slots.
 * Called when the schedule changes (days/times edited).
 */
function reassignAllSlots(wsId, schedule) {
  // Wipe existing schedule from actionable posts only (leave history untouched)
  db.prepare(`UPDATE posts SET scheduled_at=NULL WHERE workspace_id=? AND status IN ('draft','approved')`).run(wsId);
  const n = assignScheduleSlots(wsId, schedule);
  console.log(`[Scheduler] Reassigned ${n} posts for workspace ${wsId}`);
  return n;
}

// IPC: assign slots to any unscheduled queue posts (call after generating or on demand)
ipcMain.handle('schedule:assign', (e, wsId) => {
  const raw      = db.getSetting(`auto_publish_${wsId}`);
  const schedule = raw ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : null;
  if (!schedule?.days?.length || !schedule?.times?.length) return 0;
  return assignScheduleSlots(wsId, schedule);
});

// IPC: clear + reassign all (called when schedule config changes)
ipcMain.handle('schedule:reassign', (e, wsId) => {
  const raw      = db.getSetting(`auto_publish_${wsId}`);
  const schedule = raw ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : null;
  if (!schedule?.days?.length || !schedule?.times?.length) return 0;
  return reassignAllSlots(wsId, schedule);
});

async function coreGeneratePosts(wsId, opts, win) {
  const { count = 5, format = 'text', topic = '' } = opts;
  const ai  = require('./ai/index');
  const pb  = require('./ai/promptBuilder');

  const ws = db.prepare('SELECT * FROM workspaces WHERE id=?').get(wsId);
  if (!ws) throw new Error('Workspace not found');

  // Auto-publish config
  const apRaw = db.getSetting(`auto_publish_${wsId}`);
  const apConfig = (() => { try { return apRaw ? JSON.parse(apRaw) : null; } catch { return null; } })();
  // enabled:true with a schedule = auto-push without approval
  const autoPublish  = apConfig?.enabled === true && apConfig?.days?.length > 0 && apConfig?.times?.length > 0;
  const hasSchedule  = apConfig?.days?.length > 0 && apConfig?.times?.length > 0; // schedule exists (even if auto OFF)
  const buffer       = autoPublish ? require('./platforms/buffer') : null;
  const bufferCreds  = autoPublish ? getBufferCreds(wsId) : null;

  const libraryItems = db.prepare(
    "SELECT content FROM library_items WHERE workspace_id=? AND active=1 ORDER BY created_at DESC"
  ).all(wsId).map(r => r.content);

  // Recent posts — passed to prompt builder so the AI avoids repeating topics/angles
  const recentPosts = db.prepare(
    "SELECT content, topic FROM posts WHERE workspace_id=? AND status != 'deleted' ORDER BY created_at DESC LIMIT 40"
  ).all(wsId);

  const aiConfig = getAiConfig(wsId);
  const generated = [];
  let errors = 0;

  // Pre-warm image model discovery cache in parallel with first text generation
  // so it's ready by the time we need it — eliminates the cold-start delay
  if ((format === 'image' || format === 'graphic') && aiConfig.imageApiKey) {
    ai.warmImageCache(aiConfig.imageApiKey).catch(() => {});
  }

  for (let i = 1; i <= count; i++) {
    try {
      // Notify renderer of progress
      if (win && !win.isDestroyed()) {
        win.webContents.send('generate:progress', `Writing post ${i} of ${count}…`);
      }

      const { system, user } = pb.build(ws, libraryItems, { topic, format, tone: opts.tone || 'professional', index: i, total: count }, recentPosts);
      const { text } = await ai.generate({ system, user, config: aiConfig });
      const parsed   = pb.parse(text, format);

      // Store post as draft
      const r = db.prepare(
        'INSERT INTO posts (workspace_id, content, image_prompt, format, status, topic) VALUES (?,?,?,?,?,?)'
      ).run(wsId, parsed.content, parsed.imagePrompt, format, 'draft', topic || null);

      let post = db.prepare('SELECT * FROM posts WHERE id=?').get(r.lastInsertRowid);

      // ── Auto-publish: generate media if needed, then push to Buffer ───────────
      if (autoPublish && bufferCreds?.token && bufferCreds?.channelIds?.length) {
        try {
          // Step 1 — Assign a schedule slot (collision-aware)
          assignScheduleSlots(wsId, apConfig);
          post = db.prepare('SELECT * FROM posts WHERE id=?').get(post.id);

          // Step 2 — Pre-generate image/video if this post needs media
          const needsMedia = (post.format === 'image' || post.format === 'graphic') && post.image_prompt && !post.image_path;
          if (needsMedia && aiConfig.imageApiKey) {
            if (win && !win.isDestroyed()) {
              win.webContents.send('generate:progress', `Generating image for post ${i} of ${count}…`);
            }
            try {
              await generateImageForPost(post.id, post.image_prompt, ws, aiConfig);
              post = db.prepare('SELECT * FROM posts WHERE id=?').get(post.id);
              console.log(`[AutoPublish] ✓ Image generated for post ${post.id}`);
            } catch (imgErr) {
              console.warn(`[AutoPublish] Image gen failed for post ${post.id} — pushing text only:`, imgErr.message);
            }
          }

          // Step 3 — Push to Buffer
          if (win && !win.isDestroyed()) {
            win.webContents.send('generate:progress', `Scheduling post ${i} of ${count} in Buffer…`);
          }
          const channelMap = {};
          (bufferCreds.channels || []).forEach(c => { channelMap[c.id] = c; });
          const channelPairs = bufferCreds.channelIds.map(id => ({
            channelId: id,
            text:      post.content,
            service:   channelMap[id]?.service || 'unknown',
          }));

          const pushDueAt   = post.scheduled_at || null;
          const isFutureSlot = pushDueAt && new Date(pushDueAt) > new Date();
          const pushMode    = isFutureSlot ? 'customScheduled' : (pushDueAt ? 'shareNow' : 'addToQueue');

          const { postIds: bufIds, imageUrl } = await buffer.pushPost(
            bufferCreds.token,
            channelPairs,
            post.image_path || null,  // pass local path — buffer.js will upload if needed
            post.image_public_url || null,
            pushDueAt, null, null,
            pushMode
          );
          db.prepare("UPDATE posts SET status='in_buffer', buffer_post_id=?, pushed_at=CURRENT_TIMESTAMP WHERE id=?")
            .run(JSON.stringify(bufIds), post.id);
          if (imageUrl && !post.image_public_url) {
            db.prepare('UPDATE posts SET image_public_url=? WHERE id=?').run(imageUrl, post.id);
          }
          post = db.prepare('SELECT * FROM posts WHERE id=?').get(post.id);
          console.log(`[AutoPublish] ✓ Post ${post.id} → Buffer ${pushMode} ${pushDueAt || '(queue)'}`);

        } catch (apErr) {
          console.warn(`[AutoPublish] Post ${post.id} push failed:`, apErr.message);
          // Push failed → set to 'approved' so it lands in the Publish tab (not To Review)
          // User can see it and push manually with one click
          db.prepare("UPDATE posts SET status='approved' WHERE id=?").run(post.id);
          post = db.prepare('SELECT * FROM posts WHERE id=?').get(post.id);
          if (win && !win.isDestroyed()) {
            win.webContents.send('generate:error', `Post ${i}: auto-publish failed — ${apErr.message.slice(0, 100)}. Post moved to Publish tab.`);
          }
        }
      } else if (hasSchedule && !autoPublish) {
        // Schedule exists but auto-publish is OFF — still assign a slot so the card shows the planned time
        assignScheduleSlots(wsId, apConfig);
        post = db.prepare('SELECT * FROM posts WHERE id=?').get(post.id);
      }

      generated.push(post);

      // Send post to renderer immediately (streaming UX)
      if (win && !win.isDestroyed()) {
        win.webContents.send('generate:post', post);
      }

      // Media (images/video) is NOT auto-generated here.
      // The renderer shows a "Generate media" button and batch button after copy is done.
      // User can generate individually per-card or click "Generate all media" for batch.

      // Small delay between posts to respect rate limits
      if (i < count) await new Promise(r => setTimeout(r, 1200));

    } catch (err) {
      console.error(`Generate post ${i} failed:`, err.message);
      errors++;
      if (win && !win.isDestroyed()) {
        win.webContents.send('generate:error', err.message);
      }
    }
  }

  // After all posts generated, assign schedule slots to any that don't have one yet.
  // This handles both auto-publish OFF (just slots queue posts) and catches any failures.
  const schedRaw = db.getSetting(`auto_publish_${wsId}`);
  const schedConfig = schedRaw ? (() => { try { return JSON.parse(schedRaw); } catch { return null; } })() : null;
  if (schedConfig?.days?.length && schedConfig?.times?.length) {
    const newlyAssigned = assignScheduleSlots(wsId, schedConfig);
    if (newlyAssigned > 0 && win && !win.isDestroyed()) {
      win.webContents.send('generate:slotsAssigned', { count: newlyAssigned });
    }
  }

  if (win && !win.isDestroyed()) {
    win.webContents.send('generate:done', { count: generated.length, errors });
  }
  return { count: generated.length };
}

ipcMain.handle('generate:posts', async (e, wsId, opts = {}) => {
  const win = BrowserWindow.getAllWindows()[0];
  return coreGeneratePosts(wsId, opts, win);
});

async function generateImageForPost(postId, imagePrompt, ws, aiConfig) {
  const ai  = require('./ai/index');
  const win = BrowserWindow.getAllWindows()[0];

  const googleKey = aiConfig.imageProvider === 'gemini' ? aiConfig.imageApiKey : (db.getKey('google_key') || db.getKey('google'));
  const openaiKey = aiConfig.imageProvider === 'dalle'  ? aiConfig.imageApiKey : (db.getKey('openai_key') || db.getKey('openai'));

  const doGenerate = async () => {
    if (aiConfig.imageProvider === 'dalle' && openaiKey) {
      return ai.generateImageDALLE(imagePrompt, openaiKey);
    } else if (googleKey) {
      return ai.generateImage(imagePrompt, googleKey);
    } else if (openaiKey) {
      return ai.generateImageDALLE(imagePrompt, openaiKey);
    } else {
      throw new Error('No image generation API key (Google or OpenAI required)');
    }
  };

  // Retry up to 3 times with exponential backoff for rate-limit / transient errors
  let lastErr;
  const RETRY_DELAYS = [0, 8000, 20000]; // immediate, 8s, 20s
  for (let attempt = 0; attempt < RETRY_DELAYS.length; attempt++) {
    if (RETRY_DELAYS[attempt] > 0) {
      console.log(`[ImageGen] Retrying in ${RETRY_DELAYS[attempt] / 1000}s (attempt ${attempt + 1})…`);
      await new Promise(r => setTimeout(r, RETRY_DELAYS[attempt]));
    }
    try {
      const imagePath = await doGenerate();
      if (imagePath) {
        db.prepare('UPDATE posts SET image_path=? WHERE id=?').run(imagePath, postId);
        if (win && !win.isDestroyed()) {
          win.webContents.send('generate:imageDone', { postId, imagePath });
        }
      }
      return imagePath;
    } catch (err) {
      lastErr = err;
      const isRateLimit = /429|quota|rate.?limit|resource.?exhaust/i.test(err.message);
      if (!isRateLimit && attempt === 0) break; // non-rate-limit error, don't retry
      console.warn(`[ImageGen] Attempt ${attempt + 1} failed: ${err.message}`);
    }
  }
  throw lastErr;
}

async function generateVideoForPost(postId, prompt, win) {
  const ai        = require('./ai/index');
  const googleKey = db.getKey('google_key') || db.getKey('google');
  if (!googleKey) throw new Error('Google API key required for Veo 3. Add it in Settings → AI.');

  const sendProgress = (msg) => {
    if (win && !win.isDestroyed()) win.webContents.send('generate:videoProgress', { postId, msg });
  };

  const videoPath = await ai.generateVideoVeo(prompt, googleKey, sendProgress);
  db.prepare('UPDATE posts SET image_path=? WHERE id=?').run(videoPath, postId);
  if (win && !win.isDestroyed()) {
    win.webContents.send('generate:videoDone', { postId, videoPath });
  }
  return videoPath;
}

ipcMain.handle('generate:image', async (e, postId) => {
  const post = db.prepare('SELECT * FROM posts WHERE id=?').get(postId);
  if (!post) throw new Error('Post not found');
  const ws = db.prepare('SELECT * FROM workspaces WHERE id=?').get(post.workspace_id);
  const aiConfig = getAiConfig(post.workspace_id);
  return generateImageForPost(postId, post.image_prompt || post.content.substring(0, 200), ws, aiConfig);
});

// Regenerate the text content of an existing post in-place (keeps same ID/slot/schedule)
ipcMain.handle('posts:regenerate', async (e, postId) => {
  const post = db.prepare('SELECT * FROM posts WHERE id=?').get(postId);
  if (!post) throw new Error('Post not found');

  const ai  = require('./ai/index');
  const pb  = require('./ai/promptBuilder');
  const ws  = db.prepare('SELECT * FROM workspaces WHERE id=?').get(post.workspace_id);
  const aiConfig = getAiConfig(post.workspace_id);

  const libraryItems = db.prepare(
    "SELECT content FROM library_items WHERE workspace_id=? AND active=1 ORDER BY created_at DESC"
  ).all(post.workspace_id).map(r => r.content);

  // Use recent posts EXCLUDING this one so we don't avoid the same topic if it's intentional
  const recentPosts = db.prepare(
    "SELECT content, topic FROM posts WHERE workspace_id=? AND id!=? AND status != 'deleted' ORDER BY created_at DESC LIMIT 40"
  ).all(post.workspace_id, postId);

  const { system, user } = pb.build(ws, libraryItems, {
    topic:  post.topic  || '',
    format: post.format || 'text',
    tone:   'professional',
    index:  1,
    total:  1,
  }, recentPosts);

  const { text }  = await ai.generate({ system, user, config: aiConfig });
  const parsed    = pb.parse(text, post.format || 'text');

  // Update content (and image_prompt if present), reset image_path so fresh media can be generated
  db.prepare(
    'UPDATE posts SET content=?, image_prompt=?, image_path=NULL WHERE id=?'
  ).run(parsed.content, parsed.imagePrompt || null, postId);

  return db.prepare('SELECT * FROM posts WHERE id=?').get(postId);
});

ipcMain.handle('generate:video', async (e, postId) => {
  const post = db.prepare('SELECT * FROM posts WHERE id=?').get(postId);
  if (!post) throw new Error('Post not found');
  const win  = BrowserWindow.getAllWindows()[0];
  const prompt = post.image_prompt || post.content.substring(0, 300);
  return generateVideoForPost(postId, prompt, win);
});

// ── Buffer ────────────────────────────────────────────────────────────────────

ipcMain.handle('buffer:test', async (e, token) => {
  const buffer = require('./platforms/buffer');
  return buffer.testConnection(token);
});

ipcMain.handle('buffer:getChannels', async (e, wsId) => {
  const creds = getBufferCreds(wsId);
  if (!creds || !creds.token) return [];
  const buffer = require('./platforms/buffer');
  return buffer.getChannels(creds.token);
});

ipcMain.handle('buffer:save', (e, wsId, token, channels) => {
  // channels can be: array of {id,service,name} objects OR array of id strings
  const normalized = (channels || []).map(c =>
    typeof c === 'string' ? { id: c, service: 'unknown', name: c } : c
  );
  const channelIds = normalized.map(c => c.id);
  db.prepare("INSERT OR REPLACE INTO app_settings (key,value) VALUES (?,?)")
    .run(`buffer_${wsId}`, JSON.stringify({ token, channelIds, channels: normalized }));
  return true;
});

ipcMain.handle('buffer:disconnect', (e, wsId) => {
  db.prepare("DELETE FROM app_settings WHERE key=?").run(`buffer_${wsId}`);
  return true;
});

ipcMain.handle('buffer:isConnected', (e, wsId) => {
  const creds = getBufferCreds(wsId);
  return !!(creds && creds.token);
});

// Returns the saved selected channel IDs (subset the user chose as defaults)
ipcMain.handle('buffer:getSelectedIds', (e, wsId) => {
  const creds = getBufferCreds(wsId);
  return creds?.channelIds || null; // null = all channels (no saved selection yet)
});

// Returns locally-saved channel objects (no API call — fast, offline-safe)
ipcMain.handle('buffer:getSavedChannels', (e, wsId) => {
  const creds = getBufferCreds(wsId);
  return creds?.channels || [];
});

ipcMain.handle('buffer:getToken', (e, wsId) => {
  const creds = getBufferCreds(wsId);
  return creds?.token || null;
});

// ── Settings ──────────────────────────────────────────────────────────────────

ipcMain.handle('settings:getKey', (e, name) => db.getKey(name));
ipcMain.handle('settings:setKey', (e, name, value) => { db.setKey(name, value); return true; });
ipcMain.handle('settings:get', (e, key) => db.getSetting(key));
ipcMain.handle('settings:set', (e, key, value) => { db.setSetting(key, value); return true; });
ipcMain.handle('settings:getAiConfig', (e, wsId) => getAiConfig(wsId));

// ── Agent Mode helpers ────────────────────────────────────────────────────────

function getAgentConfig(wsId) {
  const raw = db.getSetting(`agent_mode_${wsId}`);
  try { return raw ? JSON.parse(raw) : { enabled: false, horizon: 30, tone: 'professional' }; }
  catch { return { enabled: false, horizon: 30, tone: 'professional' }; }
}

/** Auto-detect format mix from available API keys */
function detectFormatMix(aiConfig) {
  const hasImg = !!aiConfig.imageApiKey;
  if (!hasImg) return { text: 100, image: 0, graphic: 0 };
  return { text: 50, image: 35, graphic: 15 };
}

/** Count schedule slots from now to now+horizonDays */
function countSlotsInHorizon(schedule, horizonDays) {
  const end = new Date(Date.now() + horizonDays * 24 * 60 * 60 * 1000);
  let cursor = new Date();
  let count = 0;
  let safety = 0;
  while (safety < 5000) {
    const next = nextScheduledSlot(schedule, cursor);
    if (!next || new Date(next) >= end) break;
    count++;
    cursor = new Date(new Date(next).getTime() + 30000);
    safety++;
  }
  return count;
}

/** Count all existing active posts (draft/approved/in_buffer) within the horizon */
function countPostsInHorizon(wsId, horizonDays) {
  const end = new Date(Date.now() + horizonDays * 24 * 60 * 60 * 1000).toISOString();
  const row = db.prepare(`
    SELECT COUNT(*) as n FROM posts
    WHERE workspace_id=? AND status IN ('draft','approved','in_buffer','published')
    AND (scheduled_at IS NULL OR scheduled_at <= ?)
  `).get(wsId, end);
  return row?.n || 0;
}

/** Split a total count into format batches based on mix percentages */
function buildFormatBatches(mix, total) {
  const imageCount   = Math.round(total * (mix.image   / 100));
  const graphicCount = Math.round(total * (mix.graphic / 100));
  const textCount    = Math.max(0, total - imageCount - graphicCount);
  const batches = [];
  if (textCount    > 0) batches.push({ format: 'text',    count: textCount    });
  if (imageCount   > 0) batches.push({ format: 'image',   count: imageCount   });
  if (graphicCount > 0) batches.push({ format: 'graphic', count: graphicCount });
  return batches;
}

const _agentRunning = new Set();

async function runAgentForWorkspace(wsId) {
  if (_agentRunning.has(wsId)) {
    console.log(`[Agent] Workspace ${wsId} already running — skipped`);
    return;
  }
  _agentRunning.add(wsId);
  const win = BrowserWindow.getAllWindows()[0] || null;

  try {
    const agentCfg = getAgentConfig(wsId);
    if (!agentCfg?.enabled) return;

    const apRaw    = db.getSetting(`auto_publish_${wsId}`);
    const apConfig = apRaw ? (() => { try { return JSON.parse(apRaw); } catch { return null; } })() : null;
    if (!apConfig?.days?.length || !apConfig?.times?.length) {
      if (win && !win.isDestroyed())
        win.webContents.send('agent:error', { wsId, message: 'No posting schedule configured. Set one up in Settings → Buffer.' });
      return;
    }

    const horizon    = agentCfg.horizon || 30;
    const aiConfig   = getAiConfig(wsId);
    const totalSlots = countSlotsInHorizon(apConfig, horizon);
    const existing   = countPostsInHorizon(wsId, horizon);
    const needed     = Math.max(0, totalSlots - existing);

    console.log(`[Agent] ws=${wsId} horizon=${horizon}d slots=${totalSlots} existing=${existing} needed=${needed}`);
    if (win && !win.isDestroyed())
      win.webContents.send('agent:progress', { wsId, message: `${existing}/${totalSlots} slots filled — generating ${needed > 0 ? Math.min(needed, 10) : 0} posts…` });

    // Always update timestamps
    const now = new Date().toISOString();
    const nextCheck = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const saveStatus = (extra = {}) => db.setSetting(`agent_mode_${wsId}`, JSON.stringify({
      ...getAgentConfig(wsId), lastRunAt: now, nextRunAt: nextCheck,
      lastTotalSlots: totalSlots, lastFilled: existing, ...extra
    }));
    saveStatus();

    if (needed === 0) {
      if (win && !win.isDestroyed())
        win.webContents.send('agent:runComplete', { wsId, generated: 0, totalSlots, filled: existing });
      return;
    }

    const batch     = Math.min(needed, 10);
    // When auto-publish is OFF, always generate text-only posts so the user
    // can choose media type (none / AI image / AI graphic / upload) in the queue.
    // When auto-publish is ON, use the normal AI-detected format mix.
    const autoPublishOn = apConfig?.enabled === true;
    const formatMix = autoPublishOn ? detectFormatMix(aiConfig) : { text: 1, image: 0, graphic: 0 };
    const batches   = buildFormatBatches(formatMix, batch);
    let totalGen    = 0;

    for (const b of batches) {
      if (!getAgentConfig(wsId)?.enabled) break; // user disabled mid-run
      try {
        if (win && !win.isDestroyed())
          win.webContents.send('agent:progress', { wsId, message: `Generating ${b.count} ${b.format} post${b.count !== 1 ? 's' : ''}…` });
        const r = await coreGeneratePosts(wsId, { count: b.count, format: b.format, tone: agentCfg.tone || 'professional', topic: agentCfg.topic || '' }, win);
        totalGen += r.count;
      } catch (bErr) {
        console.warn(`[Agent] Batch ${b.format} failed:`, bErr.message);
      }
      if (batches.indexOf(b) < batches.length - 1)
        await new Promise(r => setTimeout(r, 2000));
    }

    const filledNow = countPostsInHorizon(wsId, horizon);
    saveStatus({ lastFilled: filledNow });

    if (win && !win.isDestroyed())
      win.webContents.send('agent:runComplete', { wsId, generated: totalGen, totalSlots, filled: filledNow });

  } finally {
    _agentRunning.delete(wsId);
  }
}

// Agent background loop — every 30 minutes
setInterval(() => {
  try {
    const workspaces = db.prepare('SELECT id FROM workspaces').all();
    for (const { id: wsId } of workspaces) {
      runAgentForWorkspace(wsId).catch(err => console.warn('[AgentLoop]', err.message));
    }
  } catch (e) { console.warn('[AgentLoop]', e.message); }
}, 30 * 60 * 1000);

// ── Auto-publish ──────────────────────────────────────────────────────────────

/**
 * Per-workspace flush lock — prevents concurrent flushes from pushing the
 * same posts to Buffer multiple times (the root cause of duplicates).
 */
const _flushingWorkspaces = new Set();

/**
 * Push all draft/approved posts that have a scheduled_at slot to Buffer.
 * Existing slots become `customScheduled` (future) or `addToQueue` (past).
 * Called when: (a) user saves auto-publish config, (b) queue renders with AP on,
 * (c) background loop every 5 minutes.
 *
 * SAFE: concurrent calls for the same workspace are no-ops (lock guard).
 * Only ONE flush per workspace runs at a time; later callers return immediately.
 */
async function flushAutoPublishQueue(wsId) {
  // ── Lock guard — prevents concurrent duplicate pushes ─────────────────────
  if (_flushingWorkspaces.has(wsId)) {
    console.log(`[AutoFlush] Workspace ${wsId} already flushing — skipped`);
    return { pushed: 0, failed: 0 };
  }
  _flushingWorkspaces.add(wsId);

  try {
    const apRaw = db.getSetting(`auto_publish_${wsId}`);
    const apConfig = apRaw ? (() => { try { return JSON.parse(apRaw); } catch { return null; } })() : null;
    if (!apConfig?.enabled || !apConfig?.days?.length || !apConfig?.times?.length) return { pushed: 0, failed: 0 };

    const creds = getBufferCreds(wsId);
    if (!creds?.token || !creds?.channelIds?.length) return { pushed: 0, failed: 0 };

    const buffer    = require('./platforms/buffer');
    const aiConfig  = getAiConfig(wsId);
    const ws        = db.prepare('SELECT * FROM workspaces WHERE id=?').get(wsId);
    const win       = BrowserWindow.getAllWindows()[0] || null;

    // Ensure every unslotted post gets a slot first
    assignScheduleSlots(wsId, apConfig);

    // Grab all draft/approved posts that now have a slot
    const posts = db.prepare(`
      SELECT * FROM posts
      WHERE workspace_id=? AND status IN ('draft','approved') AND scheduled_at IS NOT NULL
      ORDER BY scheduled_at ASC
    `).all(wsId);

    if (!posts.length) return { pushed: 0, failed: 0 };

    let pushed = 0, failed = 0;

    for (let post of posts) {
      try {
        // ── Mark as pushing immediately to prevent any parallel flush picking it up
        // (belt-and-suspenders on top of the workspace lock)
        db.prepare("UPDATE posts SET status='approved' WHERE id=? AND status='draft'").run(post.id);

        // Generate image if the post needs one and we have an image key
        const needsImg = (post.format === 'image' || post.format === 'graphic')
          && post.image_prompt && !post.image_path && aiConfig.imageApiKey;
        if (needsImg) {
          try {
            await generateImageForPost(post.id, post.image_prompt, ws, aiConfig);
            post = db.prepare('SELECT * FROM posts WHERE id=?').get(post.id);
          } catch (imgErr) {
            console.warn(`[AutoFlush] Image gen skipped for post ${post.id}:`, imgErr.message);
          }
        }

        // Build channel pairs for Buffer push
        const channelMap = {};
        (creds.channels || []).forEach(c => { channelMap[c.id] = c; });
        const channelPairs = creds.channelIds.map(id => ({
          channelId: id,
          text:      post.content,
          service:   channelMap[id]?.service || 'unknown',
        }));

        const dueAt    = post.scheduled_at;
        const isFuture = new Date(dueAt) > new Date();
        // Past-due slots → shareNow (publish immediately, don't silently queue)
        // Future slots  → customScheduled (Buffer publishes at the exact time)
        const mode  = isFuture ? 'customScheduled' : 'shareNow';
        const pushAt = isFuture ? dueAt : null;

        const { postIds: bufIds, imageUrl } = await buffer.pushPost(
          creds.token, channelPairs,
          post.image_path || null, post.image_public_url || null,
          pushAt, null, null, mode
        );

        db.prepare("UPDATE posts SET status='in_buffer', buffer_post_id=?, pushed_at=CURRENT_TIMESTAMP WHERE id=?")
          .run(JSON.stringify(bufIds), post.id);
        if (imageUrl && !post.image_public_url) {
          db.prepare('UPDATE posts SET image_public_url=? WHERE id=?').run(imageUrl, post.id);
        }
        pushed++;
        console.log(`[AutoFlush] ✓ Post ${post.id} → Buffer ${mode} @ ${dueAt}`);

      } catch (err) {
        failed++;
        // Leave as 'approved' so it lands in the Publish tab for manual retry
        console.warn(`[AutoFlush] ✗ Post ${post.id} failed:`, err.message);
      }
    }

    console.log(`[AutoFlush] Workspace ${wsId}: ${pushed} pushed, ${failed} failed`);

    // Notify renderer ONCE after the whole flush (not once per post)
    const win2 = BrowserWindow.getAllWindows()[0] || null;
    if (win2 && !win2.isDestroyed() && (pushed > 0 || failed > 0)) {
      win2.webContents.send('autoPublish:flushComplete', { wsId, pushed, failed });
    }

    return { pushed, failed };

  } finally {
    // Always release the lock, even on unexpected errors
    _flushingWorkspaces.delete(wsId);
  }
}

// Background loop — every 5 minutes, flush queues for all workspaces with AP enabled
setInterval(() => {
  try {
    const workspaces = db.prepare('SELECT id FROM workspaces').all();
    for (const { id: wsId } of workspaces) {
      flushAutoPublishQueue(wsId).catch(err => console.warn('[AutoLoop]', err.message));
    }
  } catch (loopErr) {
    console.warn('[AutoLoop] Error:', loopErr.message);
  }
}, 5 * 60 * 1000);

ipcMain.handle('autoPublish:get', (e, wsId) => {
  const raw = db.getSetting(`auto_publish_${wsId}`);
  try { return raw ? JSON.parse(raw) : { enabled: false }; }
  catch { return { enabled: false }; }
});

ipcMain.handle('autoPublish:set', (e, wsId, config) => {
  db.setSetting(`auto_publish_${wsId}`, JSON.stringify(config));
  // Reassign all slots to the new schedule
  if (config?.days?.length && config?.times?.length) {
    reassignAllSlots(wsId, config);
  }
  // If auto-publish just got enabled, immediately push what's queued
  if (config?.enabled) {
    flushAutoPublishQueue(wsId).catch(err => console.warn('[AutoFlush on save]', err.message));
  }
  return true;
});

// On-demand flush — called by renderer when queue renders with AP enabled
ipcMain.handle('autoPublish:flush', async (e, wsId) => {
  return flushAutoPublishQueue(wsId);
});

// ── Agent Mode IPC ────────────────────────────────────────────────────────────

ipcMain.handle('agent:get', (e, wsId) => getAgentConfig(wsId));

ipcMain.handle('agent:set', (e, wsId, config) => {
  db.setSetting(`agent_mode_${wsId}`, JSON.stringify(config));
  if (config?.enabled) {
    runAgentForWorkspace(wsId).catch(err => console.warn('[Agent on save]', err.message));
  }
  return true;
});

ipcMain.handle('agent:status', (e, wsId) => {
  const agentCfg = getAgentConfig(wsId);
  const apRaw    = db.getSetting(`auto_publish_${wsId}`);
  const apConfig = apRaw ? (() => { try { return JSON.parse(apRaw); } catch { return null; } })() : null;
  const horizon  = agentCfg?.horizon || 30;
  const aiConfig = getAiConfig(wsId);
  const totalSlots = (apConfig?.days?.length && apConfig?.times?.length)
    ? countSlotsInHorizon(apConfig, horizon) : 0;
  const filled     = countPostsInHorizon(wsId, horizon);
  const formatMix  = detectFormatMix(aiConfig);
  return {
    ...agentCfg,
    totalSlots,
    filled,
    needed: Math.max(0, totalSlots - filled),
    formatMix,
    running: _agentRunning.has(wsId),
  };
});

ipcMain.handle('agent:run', async (e, wsId) => {
  await runAgentForWorkspace(wsId);
  return true;
});

ipcMain.handle('settings:testKey', async (e, provider, key) => {
  const fetch = require('node-fetch');
  if (provider === 'anthropic') {
    // Use /v1/models — lightweight auth check, no model name needed
    const res = await fetch('https://api.anthropic.com/v1/models', {
      method: 'GET',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      timeout: 10000,
    });
    if (!res.ok) {
      const t = await res.text();
      const msg = (() => { try { return JSON.parse(t).error?.message || t; } catch { return t; } })();
      throw new Error(msg.substring(0, 150));
    }
    return { ok: true };
  }
  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/models', {
      headers: { 'Authorization': `Bearer ${key}` },
      timeout: 10000,
    });
    if (!res.ok) {
      const t = await res.text();
      const msg = (() => { try { return JSON.parse(t).error?.message || t; } catch { return t; } })();
      throw new Error(msg.substring(0, 150));
    }
    return { ok: true };
  }
  if (provider === 'google') {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`, {
      timeout: 10000,
    });
    if (!res.ok) {
      const t = await res.text();
      const msg = (() => { try { return JSON.parse(t).error?.message || t; } catch { return t; } })();
      throw new Error(msg.substring(0, 150));
    }
    return { ok: true };
  }
  throw new Error(`Unknown provider: ${provider}`);
});

// Test image generation with a small prompt (used by Settings → AI)
ipcMain.handle('settings:testImageGen', async (e, wsId) => {
  const ai = require('./ai/index');
  const aiConfig = getAiConfig(wsId || null);
  const key = aiConfig.imageApiKey;
  if (!key) throw new Error('No image API key configured. Save your Google or OpenAI key in AI settings first.');
  // Generate a very minimal test image
  const testPrompt = 'A small orange circle on a white background, simple flat design.';
  if (aiConfig.imageProvider === 'dalle') {
    await ai.generateImageDALLE(testPrompt, key);
  } else {
    await ai.generateImage(testPrompt, key);
  }
  return { ok: true, provider: aiConfig.imageProvider };
});

// ── App ───────────────────────────────────────────────────────────────────────

ipcMain.handle('app:getLastWorkspace', () => {
  const v = db.getSetting('last_workspace');
  return v ? parseInt(v) : null;
});
ipcMain.handle('app:setLastWorkspace', (e, id) => {
  db.setSetting('last_workspace', id);
  return true;
});

ipcMain.handle('dialog:openFile', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [
      { name: 'Documents', extensions: ['txt', 'md', 'docx', 'pdf'] },
      { name: 'Word Documents', extensions: ['docx'] },
      { name: 'Text Files', extensions: ['txt', 'md'] },
      { name: 'PDFs', extensions: ['pdf'] },
    ]
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('dialog:openImage', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'heic', 'tiff'] }]
  });
  return result.canceled ? [] : result.filePaths;
});

// Open a single image or video file (type: 'image' | 'video')
ipcMain.handle('dialog:openMedia', async (_e, type) => {
  const filters = type === 'video'
    ? [{ name: 'Videos', extensions: ['mp4', 'mov', 'avi', 'webm', 'mkv', 'm4v'] }]
    : [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'heic', 'tiff'] }];
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters,
  });
  return result.canceled ? null : result.filePaths[0];
});

// ── Photo Library ─────────────────────────────────────────────────────────────

ipcMain.handle('library:imageList', (e, wsId) =>
  db.prepare('SELECT * FROM library_images WHERE workspace_id=? ORDER BY created_at DESC').all(wsId)
);

ipcMain.handle('library:imageAdd', async (e, wsId, filePaths) => {
  const fs   = require('fs');
  const path = require('path');
  const { app } = require('electron');

  const photoDir = path.join(app.getPath('userData'), 'v3_photos');
  if (!fs.existsSync(photoDir)) fs.mkdirSync(photoDir, { recursive: true });

  const added = [];
  for (const src of filePaths) {
    try {
      const ext  = path.extname(src).toLowerCase();
      const dest = path.join(photoDir, `photo_${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`);
      fs.copyFileSync(src, dest);
      const title = path.basename(src, ext).replace(/[-_]/g, ' ');
      const r = db.prepare(
        'INSERT INTO library_images (workspace_id, title, file_path) VALUES (?,?,?)'
      ).run(wsId, title, dest);
      added.push(db.prepare('SELECT * FROM library_images WHERE id=?').get(r.lastInsertRowid));
    } catch (err) {
      console.warn('Photo import failed:', err.message);
    }
  }
  return added;
});

ipcMain.handle('library:imageDelete', (e, id) => {
  const fs = require('fs');
  const row = db.prepare('SELECT file_path FROM library_images WHERE id=?').get(id);
  if (row?.file_path) {
    try { fs.unlinkSync(row.file_path); } catch (_) {}
  }
  db.prepare('DELETE FROM library_images WHERE id=?').run(id);
  return true;
});

ipcMain.handle('library:imageUpdate', (e, id, data) => {
  const cur = db.prepare('SELECT * FROM library_images WHERE id=?').get(id) || {};
  db.prepare('UPDATE library_images SET title=?, description=?, tags=? WHERE id=?')
    .run(data.title ?? cur.title, data.description ?? cur.description, data.tags ?? cur.tags, id);
  return db.prepare('SELECT * FROM library_images WHERE id=?').get(id);
});

ipcMain.handle('library:imageAnalyze', async (e, id, wsId) => {
  const fs    = require('fs');
  const fetch = require('node-fetch');
  const row   = db.prepare('SELECT * FROM library_images WHERE id=?').get(id);
  if (!row) throw new Error('Image not found');

  const aiConfig = getAiConfig(wsId);
  const googleKey = aiConfig.imageApiKey || aiConfig.apiKey;
  if (!googleKey) throw new Error('Google API key required for image analysis. Set it in Settings → AI.');

  // Read image as base64
  const imgData = fs.readFileSync(row.file_path);
  const b64     = imgData.toString('base64');
  const mime    = row.file_path.match(/\.(png)$/i) ? 'image/png' : 'image/jpeg';

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${googleKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { inline_data: { mime_type: mime, data: b64 } },
            { text: 'Describe this image in detail for use as an AI image generation reference. Include: subject matter, composition, lighting, color palette, mood, and style. Also suggest 5-8 tags. Format: DESCRIPTION: [text]\nTAGS: [comma-separated tags]' }
          ]
        }]
      })
    }
  );
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Analysis failed: ${err.substring(0, 200)}`);
  }
  const data   = await res.json();
  const raw    = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const descMatch = raw.match(/DESCRIPTION:\s*([\s\S]*?)(?:TAGS:|$)/i);
  const tagsMatch = raw.match(/TAGS:\s*([\s\S]*?)$/i);
  const description = descMatch?.[1]?.trim() || raw.trim();
  const tags        = tagsMatch?.[1]?.trim() || '';

  db.prepare('UPDATE library_images SET description=?, tags=? WHERE id=?').run(description, tags, id);
  return db.prepare('SELECT * FROM library_images WHERE id=?').get(id);
});

ipcMain.handle('ollama:status', async () => {
  const os = require('os');
  const { isOllamaRunning, listOllamaModels } = require('./ai/index');
  const running = await isOllamaRunning();
  const models  = running ? await listOllamaModels() : [];

  // Detect hardware for model recommendations
  const totalRamGB      = Math.round(os.totalmem() / (1024 ** 3));
  const isAppleSilicon  = process.arch === 'arm64' && process.platform === 'darwin';
  const cpus            = os.cpus();
  const cpuBrand        = isAppleSilicon
    ? 'Apple Silicon'
    : (cpus[0]?.model?.split('@')[0]?.trim() || 'CPU');

  return { running, models, system: { totalRamGB, isAppleSilicon, cpuBrand } };
});
