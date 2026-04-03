/**
 * app.js — v3.0 Main App Controller
 * Workspace switching, navigation, toasts, modals, IPC listeners
 */

const App = (() => {

  // ── State ────────────────────────────────────────────────────────────────────
  let _workspaces  = [];
  let _activeWs    = null;   // current workspace object
  let _section     = 'generate';
  let _toastTimer  = null;

  // ── Appearance ────────────────────────────────────────────────────────────────

  // Preset palette
  const COLOR_PRESETS = [
    { hex: '#FF5722', name: 'Ember'    },
    { hex: '#E91E63', name: 'Rose'     },
    { hex: '#9C27B0', name: 'Purple'   },
    { hex: '#3F51B5', name: 'Indigo'   },
    { hex: '#2196F3', name: 'Ocean'    },
    { hex: '#009688', name: 'Teal'     },
    { hex: '#4CAF50', name: 'Leaf'     },
    { hex: '#FF9800', name: 'Amber'    },
  ];

  const FONT_SCALES = [
    { id: 'sm',  scale: 0.875, label: 'S'  },
    { id: 'md',  scale: 1.0,   label: 'M'  },
    { id: 'lg',  scale: 1.15,  label: 'L'  },
    { id: 'xl',  scale: 1.3,   label: 'XL' },
  ];

  const THEMES = [
    { id: 'dark',  label: 'Dark'  },
    { id: 'light', label: 'Light' },
  ];

  function applyTheme(themeId) {
    document.documentElement.dataset.theme = themeId || 'dark';
  }

  function _hexToRgb(hex) {
    const h = hex.replace('#','');
    return [
      parseInt(h.slice(0,2), 16),
      parseInt(h.slice(2,4), 16),
      parseInt(h.slice(4,6), 16),
    ];
  }

  function _darken(r, g, b, amount = 0.55) {
    const d = v => Math.max(0, Math.min(255, Math.round(v * (1 - amount))));
    return `#${[d(r),d(g),d(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}`;
  }

  function _isDark(r, g, b) {
    // perceived luminance
    const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return l > 0.55;
  }

  function applyAppearance(color, fontScaleId) {
    const r = document.documentElement;

    // Resolve scale
    const scaleObj = FONT_SCALES.find(s => s.id === fontScaleId) || FONT_SCALES[1];
    r.style.setProperty('--font-scale', scaleObj.scale);

    // Apply primary color palette
    const [rc, gc, bc] = _hexToRgb(color);
    r.style.setProperty('--primary',            color);
    r.style.setProperty('--md-primary',         color);
    r.style.setProperty('--md-on-primary',      _isDark(rc, gc, bc) ? '#000000' : '#ffffff');
    r.style.setProperty('--md-primary-container', _darken(rc, gc, bc, 0.6));
    r.style.setProperty('--md-primary-dim',     `rgba(${rc},${gc},${bc},0.15)`);
    r.style.setProperty('--md-primary-glow',    `rgba(${rc},${gc},${bc},0.35)`);
  }

  async function loadAppearance() {
    const color       = await api.settingsGet('appearance_color').catch(() => null) || '#FF5722';
    const fontScaleId = await api.settingsGet('appearance_font_scale').catch(() => null) || 'md';
    const theme       = await api.settingsGet('appearance_theme').catch(() => null) || 'dark';
    applyTheme(theme);
    applyAppearance(color, fontScaleId);
    return { color, fontScaleId, theme };
  }

  async function saveAppearance(color, fontScaleId, theme = 'dark') {
    await Promise.all([
      api.settingsSet('appearance_color', color),
      api.settingsSet('appearance_font_scale', fontScaleId),
      api.settingsSet('appearance_theme', theme),
    ]);
    applyTheme(theme);
    applyAppearance(color, fontScaleId);
    toast('Appearance saved', 'success');
  }

  // ── Boot ─────────────────────────────────────────────────────────────────────

  async function boot() {
    // Apply saved appearance before rendering anything
    await loadAppearance();

    // Load workspaces
    _workspaces = await api.workspacesList();

    // Restore last workspace or pick first
    const lastId = await api.getLastWorkspace();
    _activeWs = _workspaces.find(w => w.id === lastId) || _workspaces[0] || null;

    if (!_activeWs) {
      // No workspaces yet — prompt to create one
      _renderWorkspaceMenu();
      _updateAiPill();
      openNewWorkspace();
      return;
    }

    await _activateWorkspace(_activeWs);

    // First-launch or "show at startup" opt-in: show the help/tour section
    const shouldShow = await Help.shouldShowOnStartup();
    if (shouldShow) {
      navigate('help');
    }

    // IPC events from main (preload strips the event object — first arg IS the data)
    api.on('generate:progress',      (msg)  => Generate.onProgress(msg));
    api.on('generate:post',          (post) => Generate.onPost(post));
    api.on('generate:imageDone',     (data) => Generate.onImageDone(data));
    api.on('generate:imageError',    (data) => Generate.onImageError(data));
    api.on('generate:videoProgress', (data) => Generate.onVideoProgress(data));
    api.on('generate:videoDone',     (data) => Generate.onVideoDone(data));
    api.on('generate:videoError',    (data) => Generate.onVideoError(data));
    api.on('generate:done',          (data) => Generate.onDone(data));
    api.on('generate:error',         (err)  => Generate.onError(err));
    // Background auto-publisher completed a flush — refresh queue once (not per-post)
    api.on('autoPublish:flushComplete', (data) => {
      if (data?.wsId === _activeWs?.id) Queue.silentReload(_activeWs);
    });
  }

  async function _activateWorkspace(ws) {
    _activeWs = ws;
    await api.setLastWorkspace(ws.id);

    _renderWorkspaceMenu();
    _updateWsAvatar(ws);
    _updateAiPill();
    _updateAgentPill();
    _updateApPill();

    // Refresh all sections
    Generate.render(ws);
    Queue.render(ws);
    Library.render(ws);
    Settings.render(ws);
    Help.render(ws);
  }

  // ── Navigation ───────────────────────────────────────────────────────────────

  function navigate(section) {
    _section = section;
    // Standard nav items
    document.querySelectorAll('.nav-item').forEach(el => {
      el.classList.toggle('active', el.dataset.section === section);
    });
    // Help button (separate class)
    const helpBtn = document.querySelector('.nav-help-btn');
    if (helpBtn) helpBtn.classList.toggle('active', section === 'help');
    // Show/hide sections
    document.querySelectorAll('.section').forEach(el => {
      el.classList.toggle('hidden', el.id !== `section-${section}`);
    });

    // Refresh section on visit
    if (!_activeWs) return;
    if (section === 'queue')    Queue.render(_activeWs);
    if (section === 'library')  Library.render(_activeWs);
    if (section === 'settings') Settings.render(_activeWs);
    if (section === 'help')     Help.render(_activeWs);
  }

  // ── Workspace menu ───────────────────────────────────────────────────────────

  function toggleWorkspaceMenu() {
    const menu = document.getElementById('workspace-menu');
    menu.classList.toggle('hidden');
    if (!menu.classList.contains('hidden')) {
      // Close when clicking outside
      setTimeout(() => {
        document.addEventListener('click', _closeWsMenuOutside, { once: true });
      }, 0);
    }
  }

  function _closeWsMenuOutside(e) {
    const menu = document.getElementById('workspace-menu');
    const sel  = document.getElementById('workspace-selector');
    if (!menu.contains(e.target) && !sel.contains(e.target)) {
      menu.classList.add('hidden');
    }
  }

  function _renderWorkspaceMenu() {
    const list = document.getElementById('workspace-menu-list');
    list.innerHTML = _workspaces.map(ws => `
      <button class="ws-menu-item ${ws.id === _activeWs?.id ? 'active' : ''}"
              onclick="App.switchWorkspace(${ws.id})">
        <div class="ws-item-avatar" style="background:${_wsColor(ws.name)}">${_wsInitial(ws.name)}</div>
        <span>${_esc(ws.name)}</span>
        ${ws.id === _activeWs?.id ? '<span class="material-symbols-rounded" style="margin-left:auto;font-size:18px;">check</span>' : ''}
      </button>
    `).join('');
  }

  function _updateWsAvatar(ws) {
    const av = document.getElementById('ws-avatar');
    av.style.background = _wsColor(ws.name);
    av.textContent = _wsInitial(ws.name);
    av.style.display = 'flex';
    av.style.alignItems = 'center';
    av.style.justifyContent = 'center';
    av.style.fontSize = '13px';
    av.style.fontWeight = '700';
    av.style.color = '#fff';
    av.style.borderRadius = '8px';
    av.style.width = '32px';
    av.style.height = '32px';
  }

  async function switchWorkspace(id) {
    document.getElementById('workspace-menu').classList.add('hidden');
    const ws = _workspaces.find(w => w.id === id);
    if (ws) await _activateWorkspace(ws);
  }

  function openNewWorkspace() {
    showModal(`
      <div class="modal-header">
        <h2 class="modal-title">New workspace</h2>
        <p class="modal-subtitle">Each workspace has its own library, posts and Buffer connection.</p>
      </div>
      <div class="form-group">
        <label class="form-label">Workspace name <span style="color:var(--error)">*</span></label>
        <input class="form-input" id="ws-name-input" placeholder="e.g. Acme Corp, Personal Brand…" maxlength="60">
      </div>
      <div class="form-group">
        <label class="form-label">Brand voice <span style="color:var(--text3);font-weight:400">(optional)</span></label>
        <textarea class="form-input" id="ws-voice-input" rows="3"
          placeholder="Describe your brand's tone and style — e.g. Professional yet conversational, with a focus on actionable insights."></textarea>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" onclick="App.createWorkspace()">
          <span class="material-symbols-rounded">add</span>Create workspace
        </button>
      </div>
    `);
    setTimeout(() => document.getElementById('ws-name-input')?.focus(), 50);
  }

  async function createWorkspace() {
    const name  = document.getElementById('ws-name-input')?.value.trim();
    const voice = document.getElementById('ws-voice-input')?.value.trim();
    if (!name) { toast('Enter a workspace name', 'error'); return; }

    const ws = await api.workspacesCreate({ name, brand_voice: voice || '' });
    _workspaces = await api.workspacesList();
    closeModal();
    toast(`Workspace "${name}" created`, 'success');
    await _activateWorkspace(ws);
  }

  async function deleteWorkspace(id) {
    const ws = _workspaces.find(w => w.id === id);
    if (!ws) return;
    if (_workspaces.length === 1) { toast('Cannot delete the only workspace', 'error'); return; }

    showModal(`
      <div class="modal-header modal-confirm-danger">
        <span class="material-symbols-rounded modal-icon">domain_disabled</span>
        <h2 class="modal-title">Delete workspace?</h2>
        <p class="modal-subtitle">
          You're about to permanently delete <strong>${_esc(ws.name)}</strong>.<br><br>
          This will remove <strong>all library items, posts and Buffer connection</strong>
          associated with this workspace. This action cannot be undone.
        </p>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" style="background:var(--error);border-color:var(--error);"
          onclick="App._confirmDeleteWorkspace(${id})">
          <span class="material-symbols-rounded">delete</span>Delete "${_esc(ws.name)}"
        </button>
      </div>
    `);
  }

  async function _confirmDeleteWorkspace(id) {
    await api.workspacesDelete(id);
    _workspaces = await api.workspacesList();
    closeModal();
    toast('Workspace deleted');
    const next = _workspaces[0] || null;
    if (next) await _activateWorkspace(next);
    else { _activeWs = null; _renderWorkspaceMenu(); openNewWorkspace(); }
  }

  // ── Agent status pill ────────────────────────────────────────────────────────

  async function _updateAgentPill() {
    const pill  = document.getElementById('agent-status-pill');
    const icon  = document.getElementById('agent-status-icon');
    const label = document.getElementById('agent-status-label');
    if (!pill || !icon || !label) return;

    if (!_activeWs) {
      pill.classList.remove('agent-on');
      icon.textContent  = 'smart_toy';
      label.textContent = '—';
      return;
    }

    const cfg = await api.agentGet(_activeWs.id).catch(() => null);
    const on  = cfg?.enabled === true;

    pill.classList.toggle('agent-on', on);
    icon.textContent  = on ? 'smart_toy' : 'smart_toy';
    label.textContent = on ? 'AGENT' : 'OFF';
    pill.title        = on
      ? `Agent Mode ON · ${cfg.horizon || 30}-day horizon — click to configure`
      : 'Agent Mode OFF — click to enable';
  }

  // ── Auto-schedule pill ───────────────────────────────────────────────────────

  async function _updateApPill() {
    const pill  = document.getElementById('ap-status-pill');
    const icon  = document.getElementById('ap-status-icon');
    const label = document.getElementById('ap-status-label');
    if (!pill || !icon || !label) return;

    if (!_activeWs) {
      pill.classList.remove('ap-on');
      icon.textContent  = 'schedule';
      label.textContent = '—';
      return;
    }

    const cfg = await api.autoPublishGet(_activeWs.id).catch(() => null);
    const on  = cfg?.enabled === true && cfg?.days?.length > 0 && cfg?.times?.length > 0;

    pill.classList.toggle('ap-on', on);
    icon.textContent  = on ? 'alarm_on' : 'schedule';
    label.textContent = on ? 'AUTO' : 'MANUAL';
    pill.title        = on
      ? `Auto-schedule ON · ${cfg.times.length} time${cfg.times.length !== 1 ? 's' : ''} · ${cfg.days.length} day${cfg.days.length !== 1 ? 's' : ''}`
      : 'Auto-schedule OFF — click to configure';
  }

  // ── AI pill ──────────────────────────────────────────────────────────────────

  async function _updateAiPill() {
    const icon  = document.getElementById('ai-mode-icon');
    const label = document.getElementById('ai-mode-label');
    if (!_activeWs) { label.textContent = '—'; return; }

    const cfg = await api.settingsGetAiConfig(_activeWs.id);
    const mode = cfg?.aiMode || 'cloud';

    const map = {
      cloud:  { icon: 'cloud',           label: 'Cloud' },
      local:  { icon: 'computer',        label: 'Local' },
      hybrid: { icon: 'cloud_sync',      label: 'Hybrid' },
    };
    const m = map[mode] || map.cloud;
    icon.textContent  = m.icon;
    label.textContent = m.label;
  }

  // ── Toast ────────────────────────────────────────────────────────────────────

  function toast(msg, type = 'info', duration = 3500) {
    const container = document.getElementById('toast-container');
    const id = `toast-${Date.now()}`;

    const iconMap = { success: 'check_circle', error: 'error', info: 'info', warning: 'warning' };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.id = id;
    el.innerHTML = `
      <span class="material-symbols-rounded" style="font-size:18px">${iconMap[type] || 'info'}</span>
      <span>${_esc(msg)}</span>
      <button class="toast-close" onclick="document.getElementById('${id}')?.remove()">
        <span class="material-symbols-rounded">close</span>
      </button>
    `;
    container.appendChild(el);
    setTimeout(() => el.remove(), duration);
  }

  // ── Modal ────────────────────────────────────────────────────────────────────

  function showModal(html, opts = {}) {
    const overlay   = document.getElementById('modal-overlay');
    const container = document.getElementById('modal-container');
    container.innerHTML = html;
    // Reset size classes, then apply requested size variant
    container.classList.remove('modal-wide', 'modal-xl');
    if (opts.size === 'wide') container.classList.add('modal-wide');
    if (opts.size === 'xl')   container.classList.add('modal-xl');
    overlay.classList.remove('hidden');
    container.classList.remove('hidden');
    document.addEventListener('keydown', _modalEscHandler);
  }

  function closeModal() {
    const container = document.getElementById('modal-container');
    document.getElementById('modal-overlay').classList.add('hidden');
    container.classList.add('hidden');
    container.classList.remove('modal-wide', 'modal-xl');
    document.removeEventListener('keydown', _modalEscHandler);
  }

  function _modalEscHandler(e) {
    if (e.key === 'Escape') closeModal();
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  function getActiveWorkspace() { return _activeWs; }
  function getWorkspaces()      { return _workspaces; }

  function refreshAiPill()      { _updateAiPill(); }
  function refreshApPill()      { _updateApPill(); }
  function refreshAgentPill()   { _updateAgentPill(); }

  async function reloadWorkspaces() {
    _workspaces = await api.workspacesList();
    if (_activeWs) {
      _activeWs = _workspaces.find(w => w.id === _activeWs.id) || _workspaces[0];
    }
    _renderWorkspaceMenu();
  }

  function _wsInitial(name) {
    return (name || '?').charAt(0).toUpperCase();
  }

  function _wsColor(name) {
    const colors = ['#FF5722','#E91E63','#9C27B0','#3F51B5','#2196F3','#009688','#4CAF50','#FF9800'];
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % colors.length;
    return colors[Math.abs(h)];
  }

  function _esc(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // ── Public API ───────────────────────────────────────────────────────────────

  return {
    boot,
    navigate,
    toggleWorkspaceMenu,
    switchWorkspace,
    openNewWorkspace,
    createWorkspace,
    deleteWorkspace,
    _confirmDeleteWorkspace,
    closeModal,
    showModal,
    toast,
    getActiveWorkspace,
    getWorkspaces,
    refreshAiPill,
    refreshApPill,
    refreshAgentPill,
    reloadWorkspaces,
    // Appearance
    COLOR_PRESETS,
    FONT_SCALES,
    THEMES,
    applyTheme,
    applyAppearance,
    loadAppearance,
    saveAppearance,
    // helpers exposed for sections
    _esc,
    _wsColor,
  };

})();

// Boot on load
document.addEventListener('DOMContentLoaded', () => App.boot());
