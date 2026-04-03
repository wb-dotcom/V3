/**
 * sections/generate.js — Content generation UI
 * Config panel, post count, format selector, tone, topic, channel indicators, streaming post cards
 */

const Generate = (() => {

  let _ws         = null;
  let _generating = false;
  let _posts      = [];
  let _channels   = [];
  let _libStats   = { total: 0, active: 0, words: 0 };
  let _agentMode    = false;
  let _agentConfig  = { enabled: false, horizon: 30, tone: 'professional' };
  let _agentStatus  = null;
  let _agentRunning = false;          // true while an agent run is in progress
  let _agentLog     = [];             // activity log entries for the dashboard

  // Platform brand colours
  const SVC_COLOR = {
    twitter:   '#1DA1F2',
    x:         '#000000',
    linkedin:  '#0077B5',
    facebook:  '#1877F2',
    instagram: '#E1306C',
    pinterest: '#E60023',
    tiktok:    '#010101',
    mastodon:  '#6364FF',
    youtube:   '#FF0000',
    threads:   '#000000',
  };

  // Brand SVG paths (viewBox="0 0 24 24")
  const SVC_SVG = {
    linkedin:  'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
    instagram: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z',
    twitter:   'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.259 5.63zm-1.161 17.52h1.833L7.084 4.126H5.117z',
    x:         'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.259 5.63zm-1.161 17.52h1.833L7.084 4.126H5.117z',
    facebook:  'M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z',
    tiktok:    'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
    pinterest: 'M12 0C5.373 0 0 5.373 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 01.083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.632-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0z',
    youtube:   'M23.495 6.205a3.007 3.007 0 00-2.088-2.088c-1.87-.501-9.396-.501-9.396-.501s-7.507-.01-9.396.501A3.007 3.007 0 00.527 6.205a31.247 31.247 0 00-.522 5.805 31.247 31.247 0 00.522 5.783 3.007 3.007 0 002.088 2.088c1.868.502 9.396.502 9.396.502s7.506 0 9.396-.502a3.007 3.007 0 002.088-2.088 31.247 31.247 0 00.5-5.783 31.247 31.247 0 00-.5-5.805zM9.609 15.601V8.408l6.264 3.602z',
    threads:   'M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.312-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 011.57.025v-.701c0-.928-.324-1.498-.98-1.748-.191-.073-.43-.112-.712-.112-1.57 0-2.297.751-2.297 2.297 0 .082.003.159.008.233l-2.013-.17A4.604 4.604 0 018.48 9.5c0-2.527 1.47-3.975 4.146-3.975.623 0 1.193.09 1.694.267 1.377.48 2.132 1.585 2.132 3.11v4.773c.302.201.577.434.815.7.942 1.067 1.401 2.613 1.288 4.16h-.007c-.113 1.607-.744 2.96-1.834 3.914-1.282 1.12-3.051 1.679-5.29 1.679z',
    mastodon:  'M23.268 5.313c-.35-2.578-2.617-4.61-5.304-5.004C17.51.242 15.792 0 11.813 0h-.03c-3.98 0-4.835.242-5.288.309C3.882.692 1.496 2.518.917 5.127.64 6.412.61 7.837.661 9.143c.074 1.874.088 3.745.26 5.611.118 1.24.325 2.47.62 3.68.55 2.237 2.777 4.098 4.96 4.857 2.336.792 4.849.923 7.256.38.265-.061.527-.132.786-.213.585-.184 1.27-.39 1.774-.753a.057.057 0 00.023-.043v-1.809a.052.052 0 00-.02-.041.053.053 0 00-.046-.01 20.282 20.282 0 01-4.709.545c-2.73 0-3.463-1.284-3.674-1.818a5.593 5.593 0 01-.319-1.433.053.053 0 01.066-.054c1.517.363 3.072.546 4.632.546.376 0 .75 0 1.125-.01 1.57-.044 3.224-.124 4.768-.422.038-.008.077-.015.11-.024 2.435-.464 4.753-1.92 4.989-5.604.008-.145.03-1.52.03-1.67.002-.512.167-3.63-.024-5.545zm-3.748 9.195h-2.561V8.29c0-1.309-.55-1.976-1.67-1.976-1.23 0-1.846.79-1.846 2.35v3.403h-2.546V8.663c0-1.56-.617-2.35-1.848-2.35-1.112 0-1.668.668-1.67 1.977v6.218H4.822V8.102c0-1.31.337-2.35 1.011-3.12.696-.77 1.608-1.164 2.74-1.164 1.311 0 2.302.5 2.962 1.498l.638 1.06.638-1.06c.66-.999 1.65-1.498 2.96-1.498 1.13 0 2.043.395 2.74 1.164.675.77 1.012 1.81 1.012 3.12z',
  };

  const SVC_ICON = {
    twitter:   'alternate_email',
    x:         'alternate_email',
    linkedin:  'work',
    facebook:  'group',
    instagram: 'photo_camera',
    pinterest: 'push_pin',
    tiktok:    'music_note',
    mastodon:  'public',
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  async function render(ws) {
    _ws = ws;
    _posts = [];

    const el = document.getElementById('section-generate');
    if (!el) return;

    el.innerHTML = `
      <div class="section-header">
        <div>
          <h1 class="section-title">Generate</h1>
          <p class="section-subtitle">AI-crafted posts drawn from your library — review and push to Buffer.</p>
        </div>
      </div>

      <div class="gen-layout">

        <!-- ── Config panel ── -->
        <div class="gen-panel" id="gen-config-panel">
        </div>

        <!-- ── Results stream ── -->
        <div class="gen-results" id="gen-results">
          <div class="empty-state" id="gen-empty">
            <span class="material-symbols-rounded empty-state-icon">auto_awesome</span>
            <h3 class="empty-state-title">Ready to generate</h3>
            <p class="empty-state-text">Configure your options on the left and hit Generate.<br>Posts stream in one by one as they're crafted.</p>
          </div>
        </div>

      </div>
    `;

    await Promise.all([_loadChannels(), _loadLibStats()]);
    await _loadAgentConfig();

    // Listen for agent progress events
    api.off('agent:progress',    _onAgentProgress);
    api.off('agent:runComplete', _onAgentComplete);
    api.off('agent:error',       _onAgentError);
    api.on('agent:progress',    _onAgentProgress);
    api.on('agent:runComplete', _onAgentComplete);
    api.on('agent:error',       _onAgentError);
  }

  // ── Library stats ─────────────────────────────────────────────────────────

  async function _loadLibStats() {
    if (!_ws) return;
    try {
      const items = await api.libraryList(_ws.id);
      const active = items.filter(i => i.active !== 0);
      const words  = active.reduce((s, i) => s + (i.word_count || 0), 0);
      _libStats = { total: items.length, active: active.length, words };
    } catch (_) {
      _libStats = { total: 0, active: 0, words: 0 };
    }
    _renderLibBadge();
  }

  function _renderLibBadge() {
    const el = document.getElementById('gen-lib-text');
    if (!el) return;
    if (_libStats.total === 0) {
      el.innerHTML = `<span style="color:var(--md-warning)">Library is empty — <a href="#" onclick="App.navigate('library')" style="color:var(--primary)">add items</a> first</span>`;
    } else if (_libStats.active === 0) {
      el.innerHTML = `<span style="color:var(--md-warning)">No active items — enable some in <a href="#" onclick="App.navigate('library')" style="color:var(--primary)">Library</a></span>`;
    } else {
      const wStr = _libStats.words > 1000 ? `${(_libStats.words / 1000).toFixed(1)}k` : _libStats.words;
      el.textContent = `${_libStats.active} active source${_libStats.active !== 1 ? 's' : ''} · ~${wStr} words`;
    }
  }

  // ── Agent Mode ────────────────────────────────────────────────────────────

  async function _loadAgentConfig() {
    if (!_ws) return;
    try {
      _agentConfig = await api.agentGet(_ws.id);
      _agentStatus = await api.agentStatus(_ws.id);
      _agentMode   = _agentConfig?.enabled === true;
    } catch (_) {
      _agentMode = false;
    }
    _renderConfigPanel();
  }

  function _renderConfigPanel() {
    const panel = document.getElementById('gen-config-panel');
    if (!panel) return;
    if (_agentMode) {
      panel.innerHTML = _agentPanelHTML();
      _renderAgentDashboard();
      _startAgentStatusPoll();
    } else {
      panel.innerHTML = _manualPanelHTML();
      // Restore right panel to normal empty state
      const results = document.getElementById('gen-results');
      if (results && !document.getElementById('gen-cards-list')) {
        results.innerHTML = `
          <div class="empty-state" id="gen-empty">
            <span class="material-symbols-rounded empty-state-icon">auto_awesome</span>
            <h3 class="empty-state-title">Ready to generate</h3>
            <p class="empty-state-text">Configure your options on the left and hit Generate.<br>Posts stream in one by one as they're crafted.</p>
          </div>`;
      }
      _applyManualState();
    }
  }

  function _renderAgentDashboard() {
    const results = document.getElementById('gen-results');
    if (!results) return;
    const s          = _agentStatus || {};
    const filled     = s.filled     ?? 0;
    const totalSlots = s.totalSlots ?? 0;
    const needed     = s.needed     ?? 0;
    const pct        = Math.min(100, totalSlots > 0 ? Math.round((filled / totalSlots) * 100) : 0);
    const horizon    = _agentConfig.horizon || 30;
    const nextRun    = _agentConfig.nextRunAt
      ? (() => {
          const diff = new Date(_agentConfig.nextRunAt) - Date.now();
          if (diff <= 0) return 'Soon';
          const m = Math.round(diff / 60000);
          return m < 60 ? `in ${m}m` : `in ${Math.round(m / 60)}h`;
        })()
      : 'Soon';

    const logHTML = _agentLog.length === 0
      ? `<div class="agent-dash-empty">
           <span class="material-symbols-rounded">smart_toy</span>
           <p>No activity yet.<br>Click <strong>Fill Gaps Now</strong> to run the agent immediately,<br>or it will run automatically on its schedule.</p>
         </div>`
      : `<div class="agent-log">
           ${[..._agentLog].reverse().map(e => `
             <div class="agent-log-entry log-${e.type}">
               <span class="material-symbols-rounded agent-log-icon">${_logIcon(e.type)}</span>
               <span class="agent-log-msg">${App._esc(e.msg)}</span>
               <span class="agent-log-time">${e.timeStr}</span>
             </div>`).join('')}
         </div>`;

    results.innerHTML = `
      <div class="agent-dashboard">
        <!-- Header -->
        <div class="agent-dash-header">
          <span class="agent-dash-title">Agent Activity</span>
          <div style="display:flex;align-items:center;gap:10px;">
            <span id="agent-dash-badge" class="agent-dash-badge ${_agentRunning ? 'running' : 'idle'}">
              <span class="badge-dot"></span>
              ${_agentRunning ? 'Running…' : 'Idle'}
            </span>
            <span class="agent-dash-next" id="agent-dash-next">Next auto-run: ${nextRun}</span>
          </div>
        </div>

        <!-- Calendar fill -->
        <div class="agent-dash-fill-card">
          <div class="agent-dash-fill-top">
            <span class="agent-dash-fill-label">
              <span class="material-symbols-rounded" style="font-size:15px;vertical-align:-3px;margin-right:4px">calendar_month</span>
              Calendar fill — ${horizon}-day horizon
            </span>
            <span class="agent-dash-fill-pct" id="agent-dash-pct">${pct}%</span>
          </div>
          <div class="agent-dash-track">
            <div class="agent-dash-bar" id="agent-dash-bar" style="width:${pct}%"></div>
          </div>
          <div class="agent-dash-fill-sub">
            <span id="agent-dash-slots">${filled} of ${totalSlots} slots filled</span>
            ${needed > 0
              ? `<span class="need-tag">· ${needed} post${needed !== 1 ? 's' : ''} needed</span>`
              : totalSlots > 0 ? `<span class="full-tag">· Calendar full ✓</span>` : ''}
          </div>
        </div>

        <!-- Activity log -->
        <div>
          <div class="agent-dash-section-title">
            Activity log
            ${_agentRunning ? `<div class="spinner" style="width:12px;height:12px;border-width:2px;"></div>` : ''}
          </div>
          <div id="agent-dash-log">${logHTML}</div>
        </div>
      </div>`;
  }

  function _logIcon(type) {
    return { progress: 'sync', success: 'check_circle', warning: 'warning', error: 'error', info: 'info' }[type] || 'info';
  }

  function _addLogEntry(type, msg) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    _agentLog.push({ type, msg, timeStr, ts: now.getTime() });
    if (_agentLog.length > 50) _agentLog.shift(); // cap at 50 entries
    _refreshLogUI();
  }

  function _refreshLogUI() {
    const logEl = document.getElementById('agent-dash-log');
    if (!logEl) return;
    if (_agentLog.length === 0) return;
    logEl.innerHTML = `<div class="agent-log">
      ${[..._agentLog].reverse().map(e => `
        <div class="agent-log-entry log-${e.type}">
          <span class="material-symbols-rounded agent-log-icon">${_logIcon(e.type)}</span>
          <span class="agent-log-msg">${App._esc(e.msg)}</span>
          <span class="agent-log-time">${e.timeStr}</span>
        </div>`).join('')}
    </div>`;
  }

  function _updateDashboardStatus() {
    const badge = document.getElementById('agent-dash-badge');
    if (badge) {
      badge.className = `agent-dash-badge ${_agentRunning ? 'running' : 'idle'}`;
      badge.innerHTML = `<span class="badge-dot"></span>${_agentRunning ? 'Running…' : 'Idle'}`;
    }
    // Update spinner in section title
    const title = document.querySelector('.agent-dash-section-title');
    if (title) {
      const spinnerHTML = _agentRunning
        ? `<div class="spinner" style="width:12px;height:12px;border-width:2px;"></div>` : '';
      title.innerHTML = `Activity log ${spinnerHTML}`;
    }
  }

  function _updateDashboardFill() {
    const s          = _agentStatus || {};
    const filled     = s.filled     ?? 0;
    const totalSlots = s.totalSlots ?? 0;
    const needed     = s.needed     ?? 0;
    const pct        = Math.min(100, totalSlots > 0 ? Math.round((filled / totalSlots) * 100) : 0);
    const bar  = document.getElementById('agent-dash-bar');
    const pctEl = document.getElementById('agent-dash-pct');
    const slotsEl = document.getElementById('agent-dash-slots');
    if (bar)    bar.style.width      = `${pct}%`;
    if (pctEl)  pctEl.textContent    = `${pct}%`;
    if (slotsEl) slotsEl.textContent = `${filled} of ${totalSlots} slots filled`;
  }

  function _manualPanelHTML() {
    return `
      <!-- Library status -->
      <div class="gen-lib-badge" id="gen-lib-badge">
        <span class="material-symbols-rounded" style="font-size:16px;color:var(--primary)">auto_stories</span>
        <span id="gen-lib-text" style="font-size:12px;color:var(--text2)">Loading library…</span>
      </div>

      <!-- Post count -->
      <div class="gen-section">
        <div class="gen-section-label">Posts to generate</div>
        <div class="gen-stepper">
          <button class="gen-step-btn" onclick="Generate.adjustCount(-1)">
            <span class="material-symbols-rounded">remove</span>
          </button>
          <span class="gen-step-val" id="post-count-val">${_count}</span>
          <button class="gen-step-btn" onclick="Generate.adjustCount(1)">
            <span class="material-symbols-rounded">add</span>
          </button>
        </div>
      </div>

      <!-- Format -->
      <div class="gen-section">
        <div class="gen-section-label">Format</div>
        <div class="gen-format-row" id="format-selector">
          <button class="gen-fmt-btn ${_format==='text'?'active':''}" data-format="text" onclick="Generate.setFormat('text')">
            <span class="material-symbols-rounded">text_fields</span><span>Text</span>
          </button>
          <button class="gen-fmt-btn ${_format==='image'?'active':''}" data-format="image" onclick="Generate.setFormat('image')">
            <span class="material-symbols-rounded">image</span><span>Image</span>
          </button>
          <button class="gen-fmt-btn ${_format==='graphic'?'active':''}" data-format="graphic" onclick="Generate.setFormat('graphic')">
            <span class="material-symbols-rounded">auto_awesome</span><span>Graphic</span>
          </button>
          <button class="gen-fmt-btn ${_format==='video'?'active':''}" data-format="video" onclick="Generate.setFormat('video')">
            <span class="material-symbols-rounded">videocam</span><span>Video</span>
          </button>
        </div>
        <div id="gen-format-hint" class="gen-format-hint" style="display:none;"></div>
      </div>

      <!-- Tone -->
      <div class="gen-section">
        <div class="gen-section-label">Tone</div>
        <div class="gen-tone-row" id="tone-selector">
          <button class="gen-tone-btn ${_tone==='professional'?'active':''}" data-tone="professional" onclick="Generate.setTone('professional')" title="Professional">
            <span class="material-symbols-rounded">business_center</span>
          </button>
          <button class="gen-tone-btn ${_tone==='casual'?'active':''}" data-tone="casual" onclick="Generate.setTone('casual')" title="Casual">
            <span class="material-symbols-rounded">emoji_emotions</span>
          </button>
          <button class="gen-tone-btn ${_tone==='witty'?'active':''}" data-tone="witty" onclick="Generate.setTone('witty')" title="Witty">
            <span class="material-symbols-rounded">lightbulb</span>
          </button>
          <button class="gen-tone-btn ${_tone==='inspirational'?'active':''}" data-tone="inspirational" onclick="Generate.setTone('inspirational')" title="Inspirational">
            <span class="material-symbols-rounded">rocket_launch</span>
          </button>
          <button class="gen-tone-btn ${_tone==='educational'?'active':''}" data-tone="educational" onclick="Generate.setTone('educational')" title="Educational">
            <span class="material-symbols-rounded">school</span>
          </button>
        </div>
        <div class="gen-tone-label" id="gen-tone-label">${TONE_LABELS[_tone] || _tone}</div>
      </div>

      <!-- Topic -->
      <div class="gen-section">
        <div class="gen-section-label">Focus topic <span style="color:var(--text3);font-weight:400">(optional)</span></div>
        <input class="form-input" id="gen-topic"
          placeholder="e.g. Product launch, Q1 recap, tips…"
          maxlength="200"
          onkeydown="if(event.key==='Enter') Generate.start()">
      </div>

      <!-- Buffer channels -->
      <div class="gen-section" id="gen-channels-section">
        <div class="gen-section-label" style="display:flex;align-items:center;justify-content:space-between;">
          <span>Buffer channels</span>
          <button class="gen-link-btn" onclick="Generate.toggleAllChannels()" id="gen-toggle-all-btn" style="display:none">All</button>
        </div>
        <div id="gen-channels-list" class="gen-channels-list">
          <span style="color:var(--text3);font-size:13px;">Loading…</span>
        </div>
      </div>

      <!-- Generate button -->
      <button class="btn btn-filled" id="gen-start-btn"
        onclick="Generate.start()" style="width:100%;justify-content:center;margin-top:4px;">
        <span class="material-symbols-rounded">auto_awesome</span>
        Generate posts
      </button>

      <!-- Agent mode trigger -->
      <button class="agent-mode-trigger-btn" onclick="Generate.openAgentSetup()">
        <span class="material-symbols-rounded">smart_toy</span>
        Enable Agent Mode
      </button>
    `;
  }

  function _agentPanelHTML() {
    const s          = _agentStatus || {};
    const mix        = s.formatMix  || { text: 100, image: 0, graphic: 0 };
    const horizons   = [30, 60, 90];
    const tones = [
      { id: 'professional', icon: 'business_center', label: 'Professional',  desc: 'Authoritative and polished — formal, data-driven, commands respect.' },
      { id: 'casual',       icon: 'emoji_emotions',  label: 'Casual',        desc: 'Warm and conversational — friendly, human, approachable.' },
      { id: 'witty',        icon: 'lightbulb',        label: 'Witty',         desc: 'Clever and sharp — dry wit, unexpected angles, punchy one-liners.' },
      { id: 'inspirational',icon: 'rocket_launch',    label: 'Inspirational', desc: 'Bold and motivational — emotional resonance, strong verbs, moves people.' },
      { id: 'educational',  icon: 'school',           label: 'Educational',   desc: 'Clear and informative — teaches one thing per post with concrete examples.' },
    ];
    const agentTone = _agentConfig.tone || 'professional';
    const activeTone = tones.find(t => t.id === agentTone);

    return `
      <!-- Library status -->
      <div class="gen-lib-badge" id="gen-lib-badge">
        <span class="material-symbols-rounded" style="font-size:16px;color:var(--primary)">auto_stories</span>
        <span id="gen-lib-text" style="font-size:12px;color:var(--text2)">Loading library…</span>
      </div>

      <div class="agent-panel">
        <!-- Header with ON/OFF toggle -->
        <div class="agent-panel-header">
          <span class="material-symbols-rounded agent-icon">smart_toy</span>
          <div style="flex:1;min-width:0;">
            <div class="agent-title">Agent Mode</div>
            <div class="agent-subtitle">Autonomous generation</div>
          </div>
          <!-- Toggle OFF = disable agent -->
          <label class="toggle-switch" title="Turn off Agent Mode" style="cursor:pointer;">
            <input type="checkbox" checked onchange="Generate.disableAgent()">
            <span class="toggle-track"><span class="toggle-thumb"></span></span>
          </label>
        </div>

        <!-- Divider -->
        <div class="sec-divider" style="margin:0;"></div>

        <!-- Horizon -->
        <div class="agent-section">
          <div class="agent-section-label">Planning horizon</div>
          <div class="agent-horizon-row">
            ${horizons.map(h => `
              <button class="agent-horizon-btn ${_agentConfig.horizon === h ? 'active' : ''}"
                onclick="Generate.setAgentHorizon(${h})">${h}d</button>
            `).join('')}
          </div>
        </div>

        <!-- Tone -->
        <div class="agent-section">
          <div class="agent-section-label">Tone</div>
          <div class="agent-tone-row">
            ${tones.map(t => `
              <button class="gen-tone-btn ${agentTone === t.id ? 'active' : ''}"
                data-tone="${t.id}" data-label="${t.label}" data-desc="${t.desc || ''}"
                onclick="Generate.setAgentTone('${t.id}')" title="${t.label}">
                <span class="material-symbols-rounded">${t.icon}</span>
              </button>
            `).join('')}
          </div>
          <div id="agent-tone-desc" style="margin-top:6px;font-size:11px;color:var(--text2);line-height:1.5;min-height:16px;">
            ${activeTone ? `<strong>${activeTone.label}</strong> — ${activeTone.desc}` : ''}
          </div>
        </div>

        <!-- Focus topic -->
        <div class="agent-section">
          <div class="agent-section-label">Focus topic <span style="color:var(--text3);font-size:10px;font-weight:400">(optional)</span></div>
          <input class="form-input" id="agent-topic-input" placeholder="e.g. leadership, Q2 results…"
            value="${App._esc(_agentConfig.topic || '')}"
            oninput="Generate.setAgentTopic(this.value)"
            style="font-size:12px;padding:8px 10px;">
        </div>

        <!-- Content mix -->
        <div class="agent-section">
          <div class="agent-section-label">Content mix <span style="color:var(--text3);font-size:10px;font-weight:400">(auto)</span></div>
          <div class="agent-mix-row">
            ${mix.text    > 0 ? `<div class="agent-mix-chip"><span class="material-symbols-rounded">text_fields</span>${mix.text}% text</div>`    : ''}
            ${mix.image   > 0 ? `<div class="agent-mix-chip"><span class="material-symbols-rounded">image</span>${mix.image}% image</div>`         : ''}
            ${mix.graphic > 0 ? `<div class="agent-mix-chip"><span class="material-symbols-rounded">auto_awesome</span>${mix.graphic}% graphic</div>` : ''}
          </div>
        </div>

        <!-- Divider -->
        <div class="sec-divider" style="margin:0;"></div>

        <!-- Fill gaps action — full width, prominent -->
        <button class="btn btn-filled" id="agent-run-btn" onclick="Generate.agentRunNow()"
          style="width:100%;justify-content:center;" ${_agentRunning ? 'disabled' : ''}>
          ${_agentRunning
            ? `<div class="spinner" style="width:14px;height:14px;border-width:2px;"></div>Running…`
            : `<span class="material-symbols-rounded">bolt</span>Fill gaps now`}
        </button>
      </div>
    `;
  }

  function _applyManualState() {
    _renderLibBadge();
    _renderChannels();
  }

  let _agentStatusPollTimer = null;
  function _startAgentStatusPoll() {
    _renderLibBadge();
    clearInterval(_agentStatusPollTimer);
    _agentStatusPollTimer = setInterval(async () => {
      if (!_agentMode || !_ws) { clearInterval(_agentStatusPollTimer); return; }
      try {
        _agentStatus = await api.agentStatus(_ws.id);
        _updateDashboardFill();
        // Also refresh next-run label
        const nextEl = document.getElementById('agent-dash-next');
        if (nextEl && _agentConfig.nextRunAt) {
          const diff = new Date(_agentConfig.nextRunAt) - Date.now();
          const m = Math.round(diff / 60000);
          nextEl.textContent = `Next auto-run: ${diff <= 0 ? 'Soon' : m < 60 ? `in ${m}m` : `in ${Math.round(m/60)}h`}`;
        }
      } catch (_) {}
    }, 15000); // refresh every 15s
  }

  // ── Agent public functions ────────────────────────────────────────────────

  function openAgentSetup() {
    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Enable Agent Mode</h2>
        <p class="modal-subtitle">The agent autonomously fills your content calendar based on your posting schedule. It generates new posts whenever there are open slots.</p>
      </div>
      <div class="form-group">
        <label class="form-label">Planning horizon</label>
        <p style="font-size:12px;color:var(--text3);margin-bottom:10px;">How far ahead should the agent plan?</p>
        <div style="display:flex;gap:8px;">
          ${[30,60,90].map(h => `
            <button class="agent-horizon-btn ${h===30?'active':''}" id="setup-horizon-${h}"
              onclick="document.querySelectorAll('.agent-horizon-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');Generate._setupHorizon=${h}">
              ${h} days
            </button>
          `).join('')}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Default tone</label>
        <div class="gen-tone-row" id="setup-tone-row">
          ${[
            { id:'professional', icon:'business_center', label:'Professional',  desc:'Authoritative and polished — formal language, data-driven, commands respect.' },
            { id:'casual',       icon:'emoji_emotions',  label:'Casual',        desc:'Warm and conversational — friendly, human, approachable like a trusted colleague.' },
            { id:'witty',        icon:'lightbulb',       label:'Witty',         desc:'Clever and sharp — dry wit, unexpected angles, punchy one-liners that land.' },
            { id:'inspirational',icon:'rocket_launch',   label:'Inspirational', desc:'Bold and motivational — emotional resonance, strong verbs, moves people to act.' },
            { id:'educational',  icon:'school',          label:'Educational',   desc:'Clear and informative — teaches one thing per post with concrete examples.' },
          ].map(t => `
            <button class="gen-tone-btn ${t.id==='professional'?'active':''}"
              data-tone="${t.id}" data-label="${t.label}" data-desc="${t.desc}"
              onclick="(function(btn){
                document.querySelectorAll('#setup-tone-row .gen-tone-btn').forEach(b=>b.classList.remove('active'));
                btn.classList.add('active');
                Generate._setupTone=btn.dataset.tone;
                var el=document.getElementById('setup-tone-desc');
                if(el){el.innerHTML='<strong>'+btn.dataset.label+'</strong> — '+btn.dataset.desc;}
              })(this)"
              title="${t.label}">
              <span class="material-symbols-rounded">${t.icon}</span>
            </button>
          `).join('')}
        </div>
        <div id="setup-tone-desc" style="margin-top:8px;font-size:12px;color:var(--text2);line-height:1.55;min-height:18px;">
          <strong>Professional</strong> — Authoritative and polished — formal language, data-driven, commands respect.
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Focus topic <span style="font-weight:400;color:var(--text3)">(optional)</span></label>
        <p style="font-size:12px;color:var(--text3);margin-bottom:10px;">Keep the agent focused on a specific subject. Leave blank to let it pick freely from your library.</p>
        <input class="form-input" id="setup-topic-input"
          placeholder="e.g. leadership, Q2 results, product launch…"
          style="font-size:13px;"
          oninput="Generate._setupTopic=this.value.trim()">
      </div>
      <div style="background:var(--md-surface-2);border-radius:var(--radius-md);padding:12px 14px;font-size:12px;color:var(--text2);line-height:1.6;">
        <strong style="color:var(--text1)">What happens next:</strong><br>
        The agent calculates open slots and generates posts to fill them. With auto-publish ON, they go straight to Buffer. With auto-publish OFF, they queue for your review.
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" onclick="Generate.enableAgent()">
          <span class="material-symbols-rounded">smart_toy</span>Enable Agent Mode
        </button>
      </div>
    `);
    Generate._setupHorizon = 30;
    Generate._setupTone    = 'professional';
    Generate._setupTopic   = '';
  }

  async function enableAgent() {
    if (!_ws) return;
    const horizon = Generate._setupHorizon || 30;
    const tone    = Generate._setupTone    || 'professional';
    const topic   = Generate._setupTopic   || '';
    _agentConfig  = { enabled: true, horizon, tone, topic };
    _agentMode    = true;
    _agentLog     = [];   // fresh log for new session
    _agentRunning = false;
    App.closeModal();
    await api.agentSet(_ws.id, _agentConfig);
    _agentStatus  = await api.agentStatus(_ws.id);
    App.refreshApPill();
    App.refreshAgentPill();
    _renderConfigPanel();
    App.toast('Agent Mode enabled', 'success');
  }

  async function disableAgent() {
    if (!_ws) return;
    clearInterval(_agentStatusPollTimer);
    _agentConfig = { ..._agentConfig, enabled: false };
    _agentMode   = false;
    await api.agentSet(_ws.id, _agentConfig);
    App.refreshApPill();
    App.refreshAgentPill();
    _renderConfigPanel();
    _loadChannels();
    App.toast('Agent Mode disabled', 'info');
  }

  async function setAgentHorizon(h) {
    _agentConfig = { ..._agentConfig, horizon: h };
    document.querySelectorAll('.agent-horizon-btn').forEach(b => {
      b.classList.toggle('active', parseInt(b.textContent) === h);
    });
    await api.agentSet(_ws.id, _agentConfig);
    _agentStatus = await api.agentStatus(_ws.id);
    _renderConfigPanel();
  }

  function setAgentTopic(value) {
    _agentConfig = { ..._agentConfig, topic: value.trim() };
    // Debounce the API save — no need to save on every keystroke
    clearTimeout(setAgentTopic._timer);
    setAgentTopic._timer = setTimeout(() => {
      if (_ws) api.agentSet(_ws.id, _agentConfig).catch(() => {});
    }, 600);
  }

  async function setAgentTone(tone) {
    _agentConfig = { ..._agentConfig, tone };
    document.querySelectorAll('.agent-panel .gen-tone-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tone === tone);
    });
    // Update the tone description label
    const descEl = document.getElementById('agent-tone-desc');
    if (descEl) {
      const btn = document.querySelector(`.agent-panel .gen-tone-btn[data-tone="${tone}"]`);
      if (btn) {
        descEl.innerHTML = `<strong>${btn.dataset.label}</strong> — ${btn.dataset.desc || ''}`;
      }
    }
    await api.agentSet(_ws.id, _agentConfig);
  }

  async function agentRunNow() {
    if (!_ws || _agentRunning) return;
    _agentRunning = true;
    _addLogEntry('progress', 'Starting agent run…');
    _updateDashboardStatus();
    // Update button state
    const btn = document.getElementById('agent-run-btn');
    if (btn) { btn.disabled = true; btn.innerHTML = `<div class="spinner" style="width:13px;height:13px;border-width:2px;"></div>Running…`; }
    try {
      await api.agentRun(_ws.id);
      _agentStatus = await api.agentStatus(_ws.id);
      _updateDashboardFill();
    } catch (err) {
      _addLogEntry('error', `Run failed: ${err.message}`);
      App.toast(`Agent run failed: ${err.message}`, 'error');
    } finally {
      _agentRunning = false;
      _updateDashboardStatus();
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-symbols-rounded">bolt</span>Fill gaps now`; }
    }
  }

  function _onAgentProgress(data) {
    if (!_agentMode || data?.wsId !== _ws?.id) return;
    _agentRunning = true;
    _addLogEntry('progress', data.message || '');
    _updateDashboardStatus();
  }

  function _onAgentComplete(data) {
    if (!_agentMode || data?.wsId !== _ws?.id) return;
    _agentRunning = false;
    if (data.generated > 0) {
      _addLogEntry('success', `Generated ${data.generated} post${data.generated !== 1 ? 's' : ''} · ${data.filled}/${data.totalSlots} slots filled`);
      App.toast(`Agent: ${data.generated} posts generated`, 'success', 4000);
    } else {
      _addLogEntry('info', 'Run complete — no new posts needed');
    }
    _updateDashboardStatus();
    // Refresh fill bar
    api.agentStatus(_ws.id).then(s => {
      _agentStatus = s;
      _updateDashboardFill();
    }).catch(() => {});
    // Refresh button state
    const btn = document.getElementById('agent-run-btn');
    if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-symbols-rounded">bolt</span>Fill gaps now`; }
  }

  function _onAgentError(data) {
    if (data?.wsId !== _ws?.id) return;
    _agentRunning = false;
    _addLogEntry('error', data.message || 'Agent error');
    _updateDashboardStatus();
    App.toast(data.message || 'Agent error', 'error');
    const btn = document.getElementById('agent-run-btn');
    if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-symbols-rounded">bolt</span>Fill gaps now`; }
  }

  // ── Channels ─────────────────────────────────────────────────────────────

  async function _loadChannels() {
    if (!_ws) return;
    const listEl = document.getElementById('gen-channels-list');
    try {
      // Use bufferIsConnected (checks app_settings) — workspace row never has buffer_token
      const connected = await api.bufferIsConnected(_ws.id).catch(() => false);
      if (!connected) {
        if (listEl) listEl.innerHTML =
          `<div class="gen-no-buffer">
            <span class="material-symbols-rounded" style="font-size:18px;color:var(--text3)">share</span>
            <span>Connect Buffer in <a href="#" onclick="App.navigate('settings')" style="color:var(--primary);">Settings</a> to push posts</span>
          </div>`;
        return;
      }
      const socialServices = new Set(['linkedin','twitter','instagram','facebook','threads','tiktok','pinterest','youtube']);
      const all = await api.bufferGetSavedChannels(_ws.id).catch(() => []);
      _channels = all.filter(ch => socialServices.has((ch.service || '').toLowerCase()));
      _renderChannelPills();
    } catch (err) {
      if (listEl) listEl.innerHTML =
        `<span style="color:var(--text3);font-size:13px;">Could not load channels — ${App._esc(err.message)}</span>`;
    }
  }

  function _renderChannelPills() {
    const el  = document.getElementById('gen-channels-list');
    const btn = document.getElementById('gen-toggle-all-btn');
    if (!el) return;

    if (!_channels.length) {
      el.innerHTML = `<span style="color:var(--text3);font-size:13px;">No channels found in Buffer</span>`;
      return;
    }

    if (btn) btn.style.display = '';

    el.innerHTML = `<div class="gen-ch-icon-row">${_channels.map(ch => {
      const color   = SVC_COLOR[ch.service] || '#888';
      const svgPath = SVC_SVG[ch.service];
      const icon    = SVC_ICON[ch.service] || 'share';
      const iconHtml = svgPath
        ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="${svgPath}"/></svg>`
        : `<span class="material-symbols-rounded" style="font-size:18px">${icon}</span>`;
      const initials = (ch.name || ch.service || '?').substring(0, 2).toUpperCase();
      return `
        <label class="gen-ch-icon-btn" title="${App._esc(ch.name)} (${ch.service})" style="--svc-color:${color}">
          <input type="checkbox" class="gen-channel-cb" value="${ch.id}" checked>
          <div class="gen-ch-icon-wrap">${iconHtml}</div>
          <div class="gen-ch-icon-label">${initials}</div>
        </label>
      `;
    }).join('')}</div>`;
  }

  function toggleAllChannels() {
    const boxes = [...document.querySelectorAll('.gen-channel-cb')];
    const allChecked = boxes.every(b => b.checked);
    boxes.forEach(b => { b.checked = !allChecked; });
  }

  function _selectedChannelIds() {
    return [...document.querySelectorAll('.gen-channel-cb:checked')].map(cb => cb.value);
  }

  // ── Count stepper ─────────────────────────────────────────────────────────

  let _count = 5;

  function adjustCount(delta) {
    _count = Math.max(1, Math.min(20, _count + delta));
    document.getElementById('post-count-val').textContent = _count;
  }

  // ── Format ───────────────────────────────────────────────────────────────

  let _format = 'text';

  const FORMAT_HINTS = {
    text:    '',
    image:   'Copy is generated first, then AI creates a matching image.',
    graphic: 'Copy is generated first, then AI creates a styled graphic.',
    video:   'Copy is generated first. Upload your video clip in the draft card.',
  };

  function setFormat(fmt) {
    _format = fmt;
    document.querySelectorAll('#format-selector .gen-fmt-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.format === fmt);
    });
    const hint = document.getElementById('gen-format-hint');
    if (hint) {
      const msg = FORMAT_HINTS[fmt] || '';
      hint.textContent = msg;
      hint.style.display = msg ? '' : 'none';
    }
  }

  // ── Tone ─────────────────────────────────────────────────────────────────

  let _tone = 'professional';
  const TONE_LABELS = {
    professional: 'Professional',
    casual:       'Casual & friendly',
    witty:        'Witty & clever',
    inspirational:'Inspirational',
    educational:  'Educational',
  };

  function setTone(tone) {
    _tone = tone;
    document.querySelectorAll('#tone-selector .gen-tone-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tone === tone);
    });
    const lbl = document.getElementById('gen-tone-label');
    if (lbl) lbl.textContent = TONE_LABELS[tone] || tone;
  }

  // ── Generate ─────────────────────────────────────────────────────────────

  async function start() {
    if (_generating) return;
    if (!_ws) { App.toast('No workspace selected', 'error'); return; }

    const topic      = document.getElementById('gen-topic')?.value.trim() || '';
    const channelIds = _selectedChannelIds();

    _posts = [];
    _generating = true;
    _setGeneratingUI(true);

    const resultsEl = document.getElementById('gen-results');
    resultsEl.innerHTML = `
      <div id="gen-progress-bar-wrap" class="gen-progress-wrap">
        <div class="gen-progress-header">
          <div class="spinner" style="width:16px;height:16px;border-width:2px;flex-shrink:0"></div>
          <span id="gen-progress-msg" style="font-size:13px;color:var(--text2);">Starting generation…</span>
          <span id="gen-progress-count" style="font-size:12px;color:var(--text3);margin-left:auto">0 / ${_count}</span>
        </div>
        <div class="progress-track"><div class="progress-bar" id="gen-progress-fill" style="width:0%"></div></div>
      </div>
      <div id="gen-cards-list" class="gen-cards-list"></div>
    `;

    try {
      await api.generatePosts(_ws.id, {
        count: _count,
        format: _format,
        tone: _tone,
        topic,
        channelIds,
      });
    } catch (err) {
      _generating = false;
      _setGeneratingUI(false);
      App.toast(`Generation failed: ${err.message}`, 'error');
      _showGenerationError(err.message);
    }
  }

  // ── IPC callbacks ─────────────────────────────────────────────────────────

  function onProgress(msg) {
    const el = document.getElementById('gen-progress-msg');
    if (el) el.textContent = msg;
  }

  function onPost(post) {
    _posts.push(post);
    const pct   = Math.round((_posts.length / _count) * 90);
    const fill  = document.getElementById('gen-progress-fill');
    const count = document.getElementById('gen-progress-count');
    if (fill)  fill.style.width  = `${pct}%`;
    if (count) count.textContent = `${_posts.length} / ${_count}`;

    const list = document.getElementById('gen-cards-list');
    if (list) {
      const card = document.createElement('div');
      card.id = `gen-card-${post.id}`;
      card.className = 'gen-card-anim';
      card.innerHTML = _postCard(post);
      list.appendChild(card);
      // Trigger animation
      requestAnimationFrame(() => card.classList.add('visible'));
    }
  }

  function onImageDone({ postId, imagePath }) {
    const wrap = document.getElementById(`gen-img-wrap-${postId}`);
    if (!wrap || !imagePath) return;
    wrap.classList.remove('loading', 'error');
    wrap.innerHTML = `
      <img class="gen-post-image" src="file://${imagePath}" alt="Generated image"
        onclick="Generate.viewImage('${imagePath}')" title="Click to view full size">
      <div class="gen-img-actions">
        <button class="gen-img-btn" onclick="Generate.regenerateImage(${postId})" title="Generate a new image">
          <span class="material-symbols-rounded">refresh</span>Regenerate
        </button>
        <button class="gen-img-btn" onclick="Generate.uploadImage(${postId})" title="Upload your own image">
          <span class="material-symbols-rounded">upload</span>Upload
        </button>
      </div>
    `;
  }

  function onImageError({ postId, error }) {
    const wrap = document.getElementById(`gen-img-wrap-${postId}`);
    if (!wrap) return;
    wrap.classList.remove('loading');
    wrap.classList.add('error');
    wrap.innerHTML = `
      <div class="gen-img-error">
        <span class="material-symbols-rounded" style="font-size:20px;color:var(--error)">broken_image</span>
        <div class="gen-img-error-msg">${App._esc((error || 'Image generation failed').substring(0, 120))}</div>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;justify-content:center;">
          <button class="gen-img-btn" onclick="Generate.regenerateImage(${postId})">
            <span class="material-symbols-rounded">refresh</span>Try again
          </button>
          <button class="gen-img-btn" onclick="Generate.uploadImage(${postId})">
            <span class="material-symbols-rounded">upload</span>Upload image
          </button>
        </div>
      </div>
    `;
  }

  let _batchMediaRunning = false;

  function onDone({ count, errors }) {
    _generating = false;
    _setGeneratingUI(false);

    const bar = document.getElementById('gen-progress-bar-wrap');
    if (bar) bar.remove();

    if (errors && errors > 0) {
      App.toast(`Generated ${count} posts (${errors} failed)`, 'warning');
    } else {
      App.toast(`${count} post${count !== 1 ? 's' : ''} copy ready`, 'success');
    }

    if (_posts.length > 0) {
      const list = document.getElementById('gen-cards-list');
      if (!list) return;

      // Remove any existing step2 banner before re-adding (handles regen flow)
      document.getElementById('gen-step2-cta')?.remove();

      // Step 2 banner — only shown when format requires media
      const needsMedia = _format === 'image' || _format === 'graphic' || _format === 'video';
      const mediaLabel  = _format === 'video' ? 'Generate videos (Veo 3)' : `Generate ${_format}s`;
      const mediaIcon   = _format === 'video' ? 'slow_motion_video' : 'auto_awesome';

      const cta = document.createElement('div');
      cta.id = 'gen-step2-cta';
      cta.className = 'gen-step2-banner';
      cta.innerHTML = needsMedia ? `
        <div class="gen-step2-inner">
          <div class="gen-step2-left">
            <span class="gen-step2-badge">Step 2</span>
            <div>
              <div style="font-size:14px;font-weight:600;color:var(--text1)">${_posts.length} post${_posts.length !== 1 ? 's' : ''} ready — now generate media</div>
              <div style="font-size:12px;color:var(--text3);margin-top:2px;">Or generate per-post individually using each card's button.</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-tonal" onclick="App.navigate('queue')">
              <span class="material-symbols-rounded">inbox</span>Skip to Queue
            </button>
            <button class="btn btn-filled" id="gen-batch-media-btn" onclick="Generate.generateAllMedia()">
              <span class="material-symbols-rounded">${mediaIcon}</span>${mediaLabel}
            </button>
          </div>
        </div>
      ` : `
        <div class="gen-step2-inner">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="material-symbols-rounded" style="color:var(--md-success)">check_circle</span>
            <span style="font-size:14px;color:var(--text2)">${_posts.length} post${_posts.length !== 1 ? 's' : ''} ready</span>
          </div>
          <button class="btn btn-tonal" onclick="App.navigate('queue')">
            <span class="material-symbols-rounded">inbox</span>Review in Queue
          </button>
        </div>
      `;
      list.appendChild(cta);
    }
  }

  async function generateAllMedia() {
    if (_batchMediaRunning) return;
    const postsNeedingMedia = _posts.filter(p => !p.image_path);
    if (!postsNeedingMedia.length) {
      App.toast('All posts already have media', 'info'); return;
    }

    _batchMediaRunning = true;
    const btn = document.getElementById('gen-batch-media-btn');
    if (btn) { btn.disabled = true; btn.innerHTML = `<div class="spinner" style="width:14px;height:14px;border-width:2px;"></div> Generating…`; }

    const total   = postsNeedingMedia.length;
    let   done    = 0;
    let   failed  = 0;

    const updateBatchBtn = () => {
      if (btn) btn.innerHTML = `<div class="spinner" style="width:14px;height:14px;border-width:2px;"></div> ${done + failed}/${total}`;
    };

    const isVideo = _format === 'video';

    // Wait for imageDone / videoProgress events per post before moving to the next
    // This prevents rate-limiting (Imagen allows ~3-5 req/min on free tier)
    const waitForMedia = (postId, timeoutMs = 90000) => new Promise((resolve) => {
      const doneH  = (d) => { if (d.postId === postId) { cleanup(); resolve('done'); } };
      const errH   = (d) => { if (d.postId === postId) { cleanup(); resolve('error'); } };
      const timer  = setTimeout(() => { cleanup(); resolve('timeout'); }, timeoutMs);
      const cleanup = () => {
        api.off('generate:imageDone',  doneH);
        api.off('generate:imageError', errH);
        api.off('generate:videoDone',  doneH);
        api.off('generate:videoError', errH);
        clearTimeout(timer);
      };
      api.on('generate:imageDone',  doneH);
      api.on('generate:imageError', errH);
      api.on('generate:videoDone',  doneH);
      api.on('generate:videoError', errH);
    });

    for (let i = 0; i < postsNeedingMedia.length; i++) {
      const post = postsNeedingMedia[i];
      updateBatchBtn();

      // Add a gap between requests to stay under rate limits (except first)
      if (i > 0 && !isVideo) await new Promise(r => setTimeout(r, 4000));

      try {
        if (isVideo) {
          const wrap = document.getElementById(`gen-img-wrap-${post.id}`);
          if (wrap) {
            wrap.className = 'gen-img-wrap loading';
            wrap.innerHTML = `
              <div class="gen-img-placeholder">
                <span class="material-symbols-rounded" style="font-size:22px;color:var(--primary);opacity:0.7">slow_motion_video</span>
                <span style="font-size:13px;">Generating video…</span>
                <span id="gen-vid-progress-${post.id}" style="font-size:11px;color:var(--text3);">Starting…</span>
              </div>`;
          }
          api.generateVideo(post.id).catch(() => {}); // fire async — events handle completion
        } else {
          const wrap = document.getElementById(`gen-img-wrap-${post.id}`);
          if (wrap) {
            wrap.className = 'gen-img-wrap loading';
            wrap.innerHTML = `
              <div class="gen-img-placeholder">
                <div class="spinner" style="width:22px;height:22px;border-width:2px;"></div>
                <span>Generating image…</span>
                <span style="font-size:11px;color:var(--text3);">${i + 1} of ${total}</span>
              </div>`;
          }
          api.generateImage(post.id).catch(() => {});
        }

        // Wait for this post to complete before starting the next (sequential)
        const result = await waitForMedia(post.id, isVideo ? 360000 : 90000);
        if (result === 'done') { done++; post.image_path = '...'; }
        else { failed++; }
      } catch (err) {
        failed++;
        console.warn(`Batch media failed for ${post.id}:`, err.message);
      }
    }

    _batchMediaRunning = false;
    if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-symbols-rounded">check_circle</span> Done (${done}/${total})`; }
    if (failed > 0) App.toast(`Media generated: ${done} succeeded, ${failed} failed`, 'warning');
    else App.toast(`All ${done} media generated ✓`, 'success');
  }

  function onError(err) {
    _generating = false;
    _setGeneratingUI(false);
    App.toast(`Generation error: ${err}`, 'error');
    _showGenerationError(err);
  }

  function _showGenerationError(msg) {
    const bar = document.getElementById('gen-progress-bar-wrap');
    if (bar) {
      bar.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;color:var(--error);font-size:13px;padding:10px 0">
          <span class="material-symbols-rounded">error</span>
          ${App._esc(msg)}
        </div>
      `;
    }
  }

  // ── Media block (shared between image/graphic/video cards) ───────────────

  function _mediaBlock(post, type) {
    const isVid = type === 'video';
    const id    = post.id;

    if (post.image_path) {
      // Media already generated or uploaded
      if (isVid) {
        const fname = post.image_path.split('/').pop();
        return `
          <div class="gen-img-wrap" id="gen-img-wrap-${id}">
            <div style="display:flex;align-items:center;gap:10px;padding:10px 14px;background:var(--surface2);border-radius:8px;">
              <span class="material-symbols-rounded" style="color:var(--primary);font-size:26px">videocam</span>
              <div style="flex:1;min-width:0;">
                <div style="font-size:13px;color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${App._esc(fname)}</div>
                <div style="font-size:11px;color:var(--md-success);">Video ready</div>
              </div>
            </div>
            <div class="gen-img-actions">
              <button class="gen-img-btn" onclick="Generate.generateVideo(${id})"><span class="material-symbols-rounded">refresh</span>Regenerate</button>
              <button class="gen-img-btn" onclick="Generate.uploadVideo(${id})"><span class="material-symbols-rounded">upload</span>Upload</button>
            </div>
          </div>`;
      } else {
        return `
          <div class="gen-img-wrap" id="gen-img-wrap-${id}">
            <img class="gen-post-image" src="file://${post.image_path}" alt="Generated image"
              onclick="Generate.viewImage('${post.image_path}')" title="Click to view">
            <div class="gen-img-actions">
              <button class="gen-img-btn" onclick="Generate.regenerateImage(${id})"><span class="material-symbols-rounded">refresh</span>Regenerate</button>
              <button class="gen-img-btn" onclick="Generate.uploadImage(${id})"><span class="material-symbols-rounded">upload</span>Upload</button>
            </div>
          </div>`;
      }
    }

    // No media yet — show the "Generate" prompt button (not auto-spinning)
    const icon   = isVid ? 'slow_motion_video' : 'auto_awesome';
    const label  = isVid ? 'Generate video (Veo 3)' : 'Generate image';
    const fn     = isVid ? `Generate.generateVideo(${id})` : `Generate.generateImage(${id})`;
    const upFn   = isVid ? `Generate.uploadVideo(${id})` : `Generate.uploadImage(${id})`;
    const upLbl  = isVid ? 'Upload video' : 'Upload image';

    return `
      <div class="gen-media-prompt" id="gen-img-wrap-${id}">
        <button class="gen-media-gen-btn" onclick="${fn}">
          <span class="material-symbols-rounded">${icon}</span>
          ${label}
        </button>
        <button class="gen-media-up-btn" onclick="${upFn}">
          <span class="material-symbols-rounded">upload</span>${upLbl}
        </button>
      </div>`;
  }

  // Triggered per-card from the "Generate image" button
  async function generateImage(postId) {
    const wrap = document.getElementById(`gen-img-wrap-${postId}`);
    if (wrap) {
      wrap.className = 'gen-img-wrap loading';
      wrap.innerHTML = `
        <div class="gen-img-placeholder">
          <div class="spinner" style="width:22px;height:22px;border-width:2px;"></div>
          <span>Generating image…</span>
          <button class="gen-img-btn" style="margin-top:4px;" onclick="Generate.uploadImage(${postId})">
            <span class="material-symbols-rounded">upload</span>Upload instead
          </button>
        </div>`;
    }
    try {
      await api.generateImage(postId);
      // imageDone event will update the card
    } catch (err) {
      onImageError({ postId, error: err.message });
    }
  }

  // ── Post card ─────────────────────────────────────────────────────────────

  function _postCard(post) {
    const hasImage = post.format === 'image' || post.format === 'graphic';
    const isVideo  = post.format === 'video';
    const fmtIcon  = { text: 'text_fields', image: 'image', graphic: 'auto_awesome', video: 'videocam' }[post.format] || 'text_fields';

    // Video format block
    const videoBlock = isVideo ? _mediaBlock(post, 'video') : '';
    // Image/graphic format block — only if no image yet (not auto-generating)
    const imageBlock2 = hasImage ? _mediaBlock(post, 'image') : '';

    const imageBlock = ''; // replaced by imageBlock2 / videoBlock via _mediaBlock

    return `
      <div class="post-card" data-post-id="${post.id}">
        <div class="post-card-header">
          <span class="format-chip format-${post.format}">
            <span class="material-symbols-rounded">${fmtIcon}</span>
            ${post.format}
          </span>
          <span class="status-chip status-draft">Draft</span>
          <div class="post-card-actions" style="margin-left:auto;">
            <button class="btn-icon" onclick="Generate.deletePost(${post.id})" title="Discard">
              <span class="material-symbols-rounded">delete</span>
            </button>
            ${!isVideo && !hasImage ? `
            <button class="btn-icon" onclick="Generate.uploadImage(${post.id})" title="Upload image">
              <span class="material-symbols-rounded">add_photo_alternate</span>
            </button>` : ''}
            <button class="btn btn-ghost btn-sm" onclick="Generate.regeneratePost(${post.id})" title="Regenerate this post">
              <span class="material-symbols-rounded">refresh</span>Retry
            </button>
            <button class="btn btn-tonal btn-sm" onclick="App.navigate('queue')">
              <span class="material-symbols-rounded">edit</span>Review
            </button>
          </div>
        </div>

        ${videoBlock}
        ${imageBlock2}

        <div class="post-card-content">${App._esc(post.content || '')}</div>

        ${post.image_prompt ? `
          <div class="post-card-meta">
            <span class="material-symbols-rounded" style="font-size:14px">image_search</span>
            <span style="color:var(--text3);font-size:12px;font-style:italic">${App._esc(post.image_prompt)}</span>
          </div>
        ` : ''}
      </div>
    `;
  }

  // ── UI state ─────────────────────────────────────────────────────────────

  function _setGeneratingUI(isGenerating) {
    const btn = document.getElementById('gen-start-btn');
    if (!btn) return;
    if (isGenerating) {
      btn.disabled = true;
      btn.innerHTML = `<div class="spinner" style="width:16px;height:16px;border-width:2px;"></div> Generating…`;
    } else {
      btn.disabled = false;
      btn.innerHTML = `<span class="material-symbols-rounded">auto_awesome</span> Generate posts`;
    }
  }

  async function deletePost(id) {
    await api.postsDelete(id);
    const card = document.getElementById(`gen-card-${id}`);
    if (card) card.remove();
    _posts = _posts.filter(p => p.id !== id);
    // If all posts in this batch were deleted, dismiss the Step 2 banner
    if (_posts.length === 0) {
      document.getElementById('gen-step2-cta')?.remove();
    }
  }

  async function regeneratePost(id) {
    if (_generating) { App.toast('Generation already in progress', 'info'); return; }
    const post = _posts.find(p => p.id === id);
    if (!post) return;

    // Show loading state in place of the old card
    const card = document.getElementById(`gen-card-${id}`);
    if (card) {
      card.innerHTML = `
        <div class="post-card" style="min-height:100px;display:flex;align-items:center;justify-content:center;gap:10px;">
          <div class="spinner" style="width:16px;height:16px;border-width:2px;"></div>
          <span style="font-size:13px;color:var(--text2);">Regenerating post…</span>
        </div>`;
    }

    // Delete old post from DB and tracking array
    await api.postsDelete(id);
    _posts = _posts.filter(p => p.id !== id);

    // Remove placeholder card and step2 banner (onDone will re-add it)
    if (card) card.remove();
    document.getElementById('gen-step2-cta')?.remove();

    // Generate one fresh replacement with current settings
    _generating = true;
    const topic      = document.getElementById('gen-topic')?.value.trim() || '';
    const channelIds = _selectedChannelIds();
    try {
      await api.generatePosts(_ws.id, {
        count:      1,
        format:     post.format || _format,
        tone:       _tone,
        topic,
        channelIds,
      });
    } catch (err) {
      _generating = false;
      App.toast(`Regeneration failed: ${err.message}`, 'error');
    }
  }

  async function regenerateImage(postId) {
    const wrap = document.getElementById(`gen-img-wrap-${postId}`);
    if (!wrap) return;
    wrap.classList.remove('error');
    wrap.classList.add('loading');
    wrap.innerHTML = `
      <div class="gen-img-placeholder">
        <div class="spinner" style="width:22px;height:22px;border-width:2px;"></div>
        <span>Generating new image…</span>
      </div>
    `;
    try {
      const imagePath = await api.generateImage(postId);
      if (imagePath) {
        onImageDone({ postId, imagePath });
      } else {
        onImageError({ postId, error: 'No image returned' });
      }
    } catch (err) {
      onImageError({ postId, error: err.message });
    }
  }

  async function uploadImage(postId) {
    try {
      const filePath = await api.openMediaDialog('image');
      if (!filePath) return;
      await api.postsUpdate(postId, { image_path: filePath });
      onImageDone({ postId, imagePath: filePath });
      App.toast('Image updated', 'success');
    } catch (err) {
      App.toast(`Could not load image: ${err.message}`, 'error');
    }
  }

  async function generateVideo(postId) {
    const wrap = document.getElementById(`gen-img-wrap-${postId}`);
    if (wrap) {
      wrap.className = 'gen-img-wrap loading';
      wrap.innerHTML = `
        <div class="gen-img-placeholder" id="gen-vid-placeholder-${postId}">
          <span class="material-symbols-rounded" style="font-size:28px;color:var(--primary);opacity:0.7">slow_motion_video</span>
          <span style="font-size:13px;color:var(--text2);">Generating video with Veo 3…</span>
          <span id="gen-vid-progress-${postId}" style="font-size:11px;color:var(--text3);">Starting…</span>
          <button class="gen-img-btn" style="margin-top:4px;" onclick="Generate.uploadVideo(${postId})">
            <span class="material-symbols-rounded">upload</span>Upload instead
          </button>
        </div>
      `;
    }
    try {
      await api.generateVideo(postId);
      // videoDone event will handle updating the card
    } catch (err) {
      onVideoError({ postId, error: err.message });
    }
  }

  function onVideoProgress({ postId, msg }) {
    const el = document.getElementById(`gen-vid-progress-${postId}`);
    if (el) el.textContent = msg;
  }

  function onVideoDone({ postId, videoPath }) {
    const wrap = document.getElementById(`gen-img-wrap-${postId}`);
    if (!wrap) return;
    wrap.className = 'gen-img-wrap';
    const fname = videoPath.split('/').pop();
    wrap.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;padding:8px 12px;background:var(--surface2);border-radius:8px;">
        <span class="material-symbols-rounded" style="color:var(--primary);font-size:28px">videocam</span>
        <div style="flex:1;min-width:0;">
          <div style="font-size:13px;color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${App._esc(fname)}</div>
          <div style="font-size:11px;color:var(--text3);">Video ready</div>
        </div>
      </div>
      <div class="gen-img-actions">
        <button class="gen-img-btn" onclick="Generate.generateVideo(${postId})">
          <span class="material-symbols-rounded">refresh</span>Regenerate
        </button>
        <button class="gen-img-btn" onclick="Generate.uploadVideo(${postId})">
          <span class="material-symbols-rounded">upload</span>Upload
        </button>
      </div>
    `;
    App.toast('Video generated ✓', 'success');
  }

  function onVideoError({ postId, error }) {
    const wrap = document.getElementById(`gen-img-wrap-${postId}`);
    if (!wrap) return;
    wrap.className = 'gen-img-wrap error';
    const isAccessError = /veo|model|access|403|404|not.*found|enable/i.test(error || '');
    wrap.innerHTML = `
      <div class="gen-img-error">
        <span class="material-symbols-rounded" style="font-size:20px;color:var(--error)">error</span>
        ${isAccessError ? `
          <div class="gen-img-error-msg" style="font-weight:600;">Veo not enabled on this Google API key</div>
          <div style="font-size:11px;color:var(--text3);line-height:1.5;text-align:center;max-width:280px;">
            Veo requires billing + Veo access in Google AI Studio or Vertex AI.
          </div>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;justify-content:center;">
            <button class="gen-img-btn" onclick="Generate.regenerateImage(${postId})">
              <span class="material-symbols-rounded">image</span>Generate image instead
            </button>
            <button class="gen-img-btn" onclick="Generate.uploadVideo(${postId})">
              <span class="material-symbols-rounded">upload</span>Upload video
            </button>
          </div>
        ` : `
          <div class="gen-img-error-msg">${App._esc((error || 'Video generation failed').substring(0, 120))}</div>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;justify-content:center;">
            <button class="gen-img-btn" onclick="Generate.generateVideo(${postId})">
              <span class="material-symbols-rounded">refresh</span>Try again
            </button>
            <button class="gen-img-btn" onclick="Generate.uploadVideo(${postId})">
              <span class="material-symbols-rounded">upload</span>Upload video
            </button>
          </div>
        `}
      </div>
    `;
  }

  async function uploadVideo(postId) {
    try {
      const filePath = await api.openMediaDialog('video');
      if (!filePath) return;
      await api.postsUpdate(postId, { image_path: filePath, format: 'video' });
      // Refresh card
      const wrap = document.getElementById(`gen-img-wrap-${postId}`);
      const fname = filePath.split('/').pop();
      if (wrap) {
        wrap.innerHTML = `
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="material-symbols-rounded" style="color:var(--primary)">videocam</span>
            <span style="font-size:13px;color:var(--text2);">${App._esc(fname)}</span>
          </div>
          <div class="gen-img-actions" style="margin-top:4px;">
            <button class="gen-img-btn" onclick="Generate.uploadVideo(${postId})">
              <span class="material-symbols-rounded">upload</span>Replace video
            </button>
          </div>
        `;
      }
      App.toast('Video attached', 'success');
    } catch (err) {
      App.toast(`Could not attach video: ${err.message}`, 'error');
    }
  }

  function viewImage(imagePath) {
    // Open a simple lightbox overlay
    const existing = document.getElementById('gen-lightbox');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'gen-lightbox';
    overlay.style.cssText = `
      position:fixed;inset:0;z-index:9999;
      background:rgba(0,0,0,0.88);
      display:flex;align-items:center;justify-content:center;
      cursor:zoom-out;
    `;
    overlay.innerHTML = `
      <img src="file://${imagePath}"
        style="max-width:90vw;max-height:90vh;border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,0.6);object-fit:contain;"
        alt="Generated image">
      <button style="position:absolute;top:20px;right:24px;background:rgba(255,255,255,0.12);border:none;color:#fff;width:36px;height:36px;border-radius:50%;cursor:pointer;font-size:20px;display:flex;align-items:center;justify-content:center;"
        onclick="document.getElementById('gen-lightbox').remove()">✕</button>
    `;
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
    document.body.appendChild(overlay);
  }

  // ── Public ────────────────────────────────────────────────────────────────

  return {
    render,
    adjustCount,
    setFormat,
    setTone,
    toggleAllChannels,
    start,
    onProgress,
    onPost,
    onImageDone,
    onImageError,
    onDone,
    onError,
    deletePost,
    regeneratePost,
    generateImage,
    generateAllMedia,
    regenerateImage,
    uploadImage,
    generateVideo,
    onVideoProgress,
    onVideoDone,
    onVideoError,
    uploadVideo,
    viewImage,
    openAgentSetup,
    enableAgent,
    disableAgent,
    setAgentHorizon,
    setAgentTone,
    setAgentTopic,
    agentRunNow,
    _setupHorizon: 30,
    _setupTone: 'professional',
  };

})();
