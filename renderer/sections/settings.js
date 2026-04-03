/**
 * sections/settings.js — Settings
 * Sidebar navigation + full-width stacked fields layout
 */

const Settings = (() => {

  // ── Module state ─────────────────────────────────────────────────────────────
  let _ws             = null;
  let _wsData         = null;
  let _cfg            = null;
  let _ollamaStatus   = null;
  let _bufferConnected  = false;
  let _channels         = [];
  let _savedChannelIds  = null; // null = all selected; array = specific subset
  let _apConfig         = { enabled: false, days: [], times: [] }; // auto-publish config
  let _activeSection  = 'appearance';
  let _savedColor     = '#FF5722';
  let _savedFontScale = 'md';

  // Pending AI changes survive section navigation
  let _pendingColor      = null;
  let _pendingFontScale  = null;
  let _pendingTheme      = null;
  let _savedTheme        = 'dark';
  let _pendingMode       = null;
  let _pendingTextProv   = null;
  let _pendingImgProv    = null;
  let _pendingVideoProv  = null;
  let _pendingModel      = null;   // text model

  const NAV = [
    { id: 'appearance', icon: 'palette',      label: 'Appearance'  },
    { id: 'workspace',  icon: 'apartment',    label: 'Workspace'   },
    { id: 'buffer',     icon: 'share',        label: 'Buffer'      },
    { id: 'ai',         icon: 'auto_awesome', label: 'AI & Models' },
    { id: 'ollama',     icon: 'computer',     label: 'Ollama'      },
    { id: 'workspaces', icon: 'workspaces',   label: 'Workspaces'  },
  ];

  // ── Shell ─────────────────────────────────────────────────────────────────────

  async function render(ws) {
    _ws = ws;
    const el = document.getElementById('section-settings');
    if (!el) return;

    el.innerHTML = `
      <div class="settings-shell">
        <nav class="settings-sidebar">
          <div class="settings-sidebar-label">Settings</div>
          ${NAV.map(n => `
            <button class="settings-nav-item ${n.id === _activeSection ? 'active' : ''}"
              data-section="${n.id}" onclick="Settings.navigateTo('${n.id}')">
              <span class="material-symbols-rounded">${n.icon}</span>
              <span>${n.label}</span>
            </button>
          `).join('')}
        </nav>
        <div class="settings-content" id="settings-content">
          <div class="spinner-center"><div class="spinner"></div></div>
        </div>
      </div>
    `;

    await _loadData();
    _renderSection(_activeSection);
  }

  async function _loadData() {
    if (!_ws) return;
    const [wsData, cfg, ollamaStatus, bufferConnected, savedColor, savedFontScale, savedTheme] = await Promise.all([
      api.workspacesGet(_ws.id),
      api.settingsGetAiConfig(_ws.id),
      api.ollamaStatus().catch(() => ({ running: false, models: [] })),
      api.bufferIsConnected(_ws.id).catch(() => false),
      api.settingsGet('appearance_color').catch(() => null),
      api.settingsGet('appearance_font_scale').catch(() => null),
      api.settingsGet('appearance_theme').catch(() => null),
    ]);
    _wsData          = wsData;
    _cfg             = cfg;
    _ollamaStatus    = ollamaStatus;
    _bufferConnected = bufferConnected;
    _savedColor      = savedColor     || '#FF5722';
    _savedFontScale  = savedFontScale || 'md';
    _savedTheme      = savedTheme     || 'dark';

    if (_bufferConnected) {
      // Use locally-saved channels (fast, no API call) — Refresh button fetches fresh from API
      _channels        = await api.bufferGetSavedChannels(_ws.id).catch(() => []);
      _savedChannelIds = await api.bufferGetSelectedIds(_ws.id).catch(() => null);
      _apConfig        = await api.autoPublishGet(_ws.id).catch(() => ({ enabled: false, days: [], times: [] }));
    } else {
      _channels        = [];
      _savedChannelIds = null;
      _apConfig        = { enabled: false, days: [], times: [] };
    }
  }

  function navigateTo(section) {
    _activeSection = section;
    document.querySelectorAll('.settings-nav-item').forEach(el => {
      el.classList.toggle('active', el.dataset.section === section);
    });
    _renderSection(section);
    const content = document.getElementById('settings-content');
    if (content) content.scrollTop = 0;
  }

  function _renderSection(section) {
    const content = document.getElementById('settings-content');
    if (!content) return;
    const map = {
      appearance: _secAppearance,
      workspace:  _secWorkspace,
      buffer:     _secBuffer,
      ai:         _secAi,
      ollama:     _secOllama,
      workspaces: _secWorkspaces,
    };
    content.innerHTML = (map[section] || map.appearance)();
    // Auto-expand textareas to show full content without scrolling
    requestAnimationFrame(() => {
      content.querySelectorAll('textarea.form-input').forEach(ta => {
        ta.style.overflow = 'hidden';
        ta.style.resize   = 'none';
        ta.style.height   = 'auto';
        ta.style.height   = ta.scrollHeight + 'px';
      });
    });
  }

  function _autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  }

  // ── SECTION: Appearance ───────────────────────────────────────────────────────

  function _secAppearance() {
    const color     = _pendingColor     || _savedColor;
    const scaleId   = _pendingFontScale || _savedFontScale;
    const theme     = _pendingTheme     || _savedTheme;

    return `
      <div class="sec-head">
        <h2 class="sec-title">Appearance</h2>
        <p class="sec-desc">Personalise the look and feel of the interface.</p>
      </div>

      <div class="sec-body">

        <!-- Theme -->
        <div class="sec-field">
          <label class="sec-field-label">Theme</label>
          <p class="sec-field-desc">Switch between Dark and Light mode.</p>
          <div class="theme-btns" style="margin-top:10px;">
            <button class="theme-btn ${theme === 'dark' ? 'active' : ''}" onclick="Settings.pickTheme('dark')">
              <div class="theme-btn-preview" style="background:#131110;">
                <div class="theme-btn-preview-bar" style="background:#2C2720;"></div>
                <div class="theme-btn-preview-bar" style="background:#FF5722;width:60%;"></div>
                <div class="theme-btn-preview-bar" style="background:#201D19;"></div>
              </div>
              Dark
            </button>
            <button class="theme-btn ${theme === 'light' ? 'active' : ''}" onclick="Settings.pickTheme('light')">
              <div class="theme-btn-preview" style="background:#FFFFFF;border-color:#D0CBC4;">
                <div class="theme-btn-preview-bar" style="background:#EAE7E3;"></div>
                <div class="theme-btn-preview-bar" style="background:#FF5722;width:60%;"></div>
                <div class="theme-btn-preview-bar" style="background:#F2EFEC;"></div>
              </div>
              Light
            </button>
          </div>
        </div>

        <div class="sec-divider"></div>

        <div class="sec-field">
          <label class="sec-field-label">Accent color</label>
          <p class="sec-field-desc">The primary color used for buttons, active states and highlights.</p>
          <div class="color-swatches" style="margin-top:10px">
            ${App.COLOR_PRESETS.map(p => `
              <button class="color-swatch ${p.hex.toLowerCase() === color.toLowerCase() ? 'active' : ''}"
                style="background:${p.hex}" title="${p.name}"
                onclick="Settings.pickColor('${p.hex}')">
                <span class="color-swatch-check material-symbols-rounded">check</span>
              </button>
            `).join('')}
          </div>
          <div class="custom-color-row" style="margin-top:12px;">
            <input type="color" id="custom-color-input" value="${color}"
              oninput="Settings.pickColor(this.value)">
            <input class="form-input" id="custom-color-hex" value="${color}"
              maxlength="7" placeholder="#FF5722"
              style="max-width:110px;font-family:monospace;font-size:13px;"
              oninput="Settings.onHexInput(this.value)">
            <span class="sec-field-desc" style="margin:0">Custom hex</span>
          </div>
        </div>

        <div class="sec-divider"></div>

        <div class="sec-field">
          <label class="sec-field-label">Text size</label>
          <p class="sec-field-desc">Scales all text across the interface. Changes apply immediately as a preview.</p>
          <div class="font-size-btns" style="margin-top:10px">
            ${App.FONT_SCALES.map(s => `
              <button class="font-size-btn ${s.id === scaleId ? 'active' : ''}"
                data-scale="${s.id}"
                style="font-size:${Math.round(14 * s.scale)}px"
                onclick="Settings.pickFontScale('${s.id}')">
                ${s.label}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="sec-divider"></div>

        <div class="sec-field">
          <label class="sec-field-label">Preview</label>
          <div class="appearance-preview">
            <div class="appearance-preview-dot"></div>
            <span class="appearance-preview-text">Your interface with the selected color and text size.</span>
            <button class="appearance-preview-btn">Sample button</button>
          </div>
        </div>

        <div class="sec-actions">
          <button class="btn btn-filled" onclick="Settings.saveAppearance()">
            <span class="material-symbols-rounded">palette</span>Save appearance
          </button>
        </div>
      </div>
    `;
  }

  // ── SECTION: Workspace ────────────────────────────────────────────────────────

  function _secWorkspace() {
    return `
      <div class="sec-head">
        <h2 class="sec-title">Workspace</h2>
        <p class="sec-desc">Configure how the AI writes and illustrates for this workspace.</p>
      </div>

      <div class="sec-body">
        <div class="sec-field">
          <label class="sec-field-label" for="ws-name-val">Name</label>
          <input class="form-input" id="ws-name-val"
            value="${App._esc(_wsData?.name || '')}" maxlength="60">
        </div>

        <div class="sec-field">
          <label class="sec-field-label" for="ws-voice-val">Brand voice</label>
          <p class="sec-field-desc">Describe your tone and writing style. The AI uses this as a persona when generating posts.</p>
          <textarea class="form-input" id="ws-voice-val" rows="6"
            oninput="Settings._autoGrow(this)"
            placeholder="e.g. Professional yet conversational — lead with a bold insight, back it with evidence, close with an actionable takeaway. No jargon.">${App._esc(_wsData?.brand_voice || '')}</textarea>
        </div>

        <div class="sec-field">
          <label class="sec-field-label" for="ws-imgstyle-val">Image style</label>
          <p class="sec-field-desc">Describe the visual aesthetic for AI-generated images. Used as a style suffix on every image prompt.</p>
          <textarea class="form-input" id="ws-imgstyle-val" rows="4"
            oninput="Settings._autoGrow(this)"
            placeholder="e.g. Cinematic dark photography, warm amber tones, shallow depth-of-field, minimal text overlays.">${App._esc(_wsData?.image_style || '')}</textarea>
        </div>

        <div class="sec-divider"></div>

        <div class="sec-field">
          <label class="sec-field-label" for="ws-directives-val">
            <span class="material-symbols-rounded" style="font-size:15px;vertical-align:-2px;margin-right:4px;color:var(--primary)">rule</span>
            Agent directives
          </label>
          <p class="sec-field-desc">Mandatory rules the AI must <strong>always</strong> follow when generating posts. These override everything else — use them for hard constraints like legal disclaimers, banned phrases, required CTAs, or formatting rules.</p>
          <textarea class="form-input" id="ws-directives-val" rows="6"
            oninput="Settings._autoGrow(this)"
            style="font-size:13px;line-height:1.6"
            placeholder="Examples:
• Always end with a CTA (e.g. 'Book a consultation →')
• Never mention competitor names
• Always use metric units, never imperial
• Keep posts under 280 characters for Twitter
• Never use emojis
• Always include the brand hashtag #YourBrand">${App._esc(_wsData?.agent_directives || '')}</textarea>
          <div class="ws-directives-hint">
            <span class="material-symbols-rounded" style="font-size:13px">info</span>
            <span>Write one rule per line. These are injected verbatim into every generation prompt.</span>
          </div>
        </div>

        <div class="sec-actions">
          <button class="btn btn-filled" onclick="Settings.saveWorkspace()">
            <span class="material-symbols-rounded">save</span>Save workspace
          </button>
          <button class="btn btn-ghost" style="color:var(--error);"
            onclick="App.deleteWorkspace(${_ws?.id})">
            <span class="material-symbols-rounded">delete</span>Delete workspace
          </button>
        </div>
      </div>
    `;
  }

  // ── SECTION: Buffer ───────────────────────────────────────────────────────────

  // Platform icon + color class
  const _svcIcon  = { linkedin:'work', twitter:'alternate_email', instagram:'photo_camera', facebook:'group', pinterest:'push_pin', threads:'tag', tiktok:'music_note' };
  const _svcClass = svc => ['linkedin','twitter','instagram','facebook','pinterest','threads','tiktok'].includes(svc) ? `svc-${svc}` : 'svc-default';

  function _secBuffer() {
    if (_bufferConnected) {
      // Get saved channel IDs from the stored creds (loaded via _channels which comes from bufferGetChannels)
      // All channels default to checked on first connect
      const savedIds = _savedChannelIds !== null ? _savedChannelIds : _channels.map(c => c.id);

      return `
        <div class="sec-head">
          <h2 class="sec-title">Buffer</h2>
          <p class="sec-desc">Manage your Buffer connection and choose which channels receive your posts.</p>
        </div>

        <div class="sec-body">
          <!-- Status bar -->
          <div class="buffer-connected-banner">
            <span class="material-symbols-rounded" style="color:var(--success);font-size:22px">check_circle</span>
            <div>
              <div style="font-weight:600;font-size:14px;color:var(--text1)">Buffer connected</div>
              <div style="font-size:12px;color:var(--text3);margin-top:1px">${_channels.length} channel${_channels.length !== 1 ? 's' : ''} available</div>
            </div>
            <div style="margin-left:auto;display:flex;gap:8px;">
              <button class="btn btn-ghost btn-sm" onclick="Settings.refreshChannels()">
                <span class="material-symbols-rounded">refresh</span>Refresh
              </button>
              <button class="btn btn-ghost btn-sm" style="color:var(--error);" onclick="Settings.disconnectBuffer()">
                <span class="material-symbols-rounded">link_off</span>Disconnect
              </button>
            </div>
          </div>

          <!-- Channel list -->
          <div class="sec-field" style="margin-top:24px;">
            <label class="sec-field-label">Default channels</label>
            <p class="sec-field-desc">Posts are pushed to all selected channels by default. You can override per-post in the Queue.</p>
            <div id="buffer-channels-list" style="margin-top:12px;">
              ${_channels.length ? `
                <div class="channel-list">
                  <div class="channel-list-header">
                    <span class="channel-list-header-label">${_channels.length} channel${_channels.length !== 1 ? 's' : ''}</span>
                    <button class="channel-list-select-all" onclick="Settings.toggleAllChannels()">
                      Select / deselect all
                    </button>
                  </div>
                  ${_channels.map(ch => {
                    const checked = savedIds.includes(ch.id);
                    const svc     = (ch.service || 'buffer').toLowerCase();
                    return `
                      <label class="channel-row ${checked ? 'active' : ''}">
                        <input type="checkbox" class="buf-ch-cb" value="${ch.id}" ${checked ? 'checked' : ''}
                          onchange="this.closest('.channel-row').classList.toggle('active',this.checked)">
                        <div class="ch-row-icon-wrap ${_svcClass(svc)}">
                          <span class="material-symbols-rounded">${_svcIcon[svc] || 'share'}</span>
                        </div>
                        <div class="ch-row-info">
                          <div class="ch-row-name">${App._esc(ch.name)}</div>
                          <div class="ch-row-svc">${svc}</div>
                        </div>
                        <div class="ch-row-toggle">
                          <span class="material-symbols-rounded" style="font-size:14px">check</span>
                        </div>
                      </label>
                    `;
                  }).join('')}
                </div>
              ` : `<p style="color:var(--text3);font-size:13px;padding:16px 0;">No channels found — click Refresh above.</p>`}
            </div>
          </div>

          <div class="sec-actions">
            <button class="btn btn-filled" onclick="Settings.saveChannels()">
              <span class="material-symbols-rounded">save</span>Save channels
            </button>
          </div>

          <div class="sec-divider"></div>

          <!-- Auto-publish per schedule -->
          <div class="sec-field">
            <div class="autopub-row">
              <div class="autopub-info">
                <div class="autopub-label">
                  <span class="material-symbols-rounded" style="font-size:18px;color:var(--primary);vertical-align:-3px;">bolt</span>
                  Auto-publish per schedule
                </div>
                <p class="sec-field-desc" style="margin:4px 0 0;">
                  When <strong>ON</strong>, the AI generates posts and pushes them directly to Buffer on your defined schedule — no manual approval needed.
                  When <strong>OFF</strong>, posts stay in the queue for your review before you push them.
                </p>
              </div>
              <label class="toggle-switch">
                <input type="checkbox" id="ap-enabled-cb" ${_apConfig.enabled ? 'checked' : ''}
                  onchange="Settings.toggleAutoPublish(this.checked)">
                <span class="toggle-track"><span class="toggle-thumb"></span></span>
              </label>
            </div>

            <div id="ap-schedule-section" style="margin-top:18px;">
              <div class="sec-divider" style="margin:0 0 16px;"></div>

              <label class="sec-field-label" style="margin-bottom:10px;display:block;">
                <span class="material-symbols-rounded" style="font-size:15px;vertical-align:-2px;margin-right:4px;">calendar_month</span>
                Posting schedule
              </label>

              <!-- Days of week -->
              <div style="margin-bottom:14px;">
                <p class="sec-field-desc" style="margin:0 0 8px;">Days to post</p>
                <div class="day-picker">
                  ${['mon','tue','wed','thu','fri','sat','sun'].map(d => {
                    const label = d.charAt(0).toUpperCase() + d.slice(1);
                    const active = (_apConfig.days || ['mon','tue','wed','thu','fri']).includes(d);
                    return `<button class="day-btn ${active ? 'active' : ''}" data-day="${d}"
                      onclick="Settings.toggleDay('${d}', this)">${label}</button>`;
                  }).join('')}
                </div>
              </div>

              <!-- Time slots -->
              <div>
                <p class="sec-field-desc" style="margin:0 0 10px;">Post times <span style="color:var(--text3)">(local time)</span></p>
                <div id="ap-times-list" class="ap-times-list">
                  ${(_apConfig.times?.length ? _apConfig.times : ['09:00']).map((t, i) => _renderTimePicker(t, i)).join('')}
                </div>
                <button class="btn btn-ghost btn-sm" style="margin-top:10px;" onclick="Settings.addTime()">
                  <span class="material-symbols-rounded">add</span>Add time slot
                </button>
              </div>

              <div class="sec-actions" style="padding-top:16px;">
                <button class="btn btn-filled btn-sm" onclick="Settings.saveAutoPublish()">
                  <span class="material-symbols-rounded">save</span>Save schedule
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    // Not connected
    return `
      <div class="sec-head">
        <h2 class="sec-title">Buffer</h2>
        <p class="sec-desc">Connect Buffer to push approved posts to your social channels.</p>
      </div>

      <div class="sec-body">
        <div class="buffer-howto-card">
          <div class="buffer-howto-steps">
            <div class="buffer-howto-step">
              <div class="buffer-howto-num">1</div>
              <div>Go to <a href="#" onclick="Settings.openBufferTokenLink()" style="color:var(--primary)">buffer.com/developers</a> → log in → <strong>Create an App</strong>.</div>
            </div>
            <div class="buffer-howto-step">
              <div class="buffer-howto-num">2</div>
              <div>Fill in any name/URL, submit, then copy the <strong>Access Token</strong> from the app page.</div>
            </div>
            <div class="buffer-howto-step">
              <div class="buffer-howto-num">3</div>
              <div>Paste it below and click <strong>Connect</strong>. If auto-detection fails, use <em>Save & enter channels manually</em>.</div>
            </div>
          </div>
        </div>

        <div class="sec-field" style="margin-top:24px;">
          <label class="sec-field-label" for="buffer-token-input">Access token</label>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
            <input class="form-input" id="buffer-token-input" type="password"
              placeholder="Paste your Buffer access token…"
              onfocus="this.type='text'" onblur="if(!this.value)this.type='password'"
              onkeydown="if(event.key==='Enter')Settings.connectBuffer()"
              style="flex:1;min-width:260px;max-width:420px;font-family:monospace;font-size:13px;">
            <button class="btn btn-filled" id="buffer-connect-btn" onclick="Settings.connectBuffer()">
              <span class="material-symbols-rounded">link</span>Connect
            </button>
            <button class="btn btn-tonal btn-sm" id="buffer-manual-btn" onclick="Settings.connectBufferManual()" title="Save token and enter channel IDs manually">
              <span class="material-symbols-rounded">tune</span>Manual
            </button>
          </div>
          <div id="buffer-connect-status" style="font-size:12px;margin-top:8px;min-height:18px;line-height:1.5;white-space:pre-wrap;color:var(--error);"></div>
        </div>

        <!-- Manual channel ID entry (hidden by default) -->
        <div id="buffer-manual-section" style="display:none;">
          <div class="sec-field">
            <label class="sec-field-label">Channel IDs <span style="font-weight:400;color:var(--text3)">(manual)</span></label>
            <p class="sec-field-desc">
              Find your Buffer profile IDs at
              <a href="#" onclick="Settings.openBufferTokenLink()" style="color:var(--primary)">buffer.com/developers/api</a>
              → Profiles endpoint, or from your Buffer app URL. Enter one per line.
            </p>
            <textarea class="form-input" id="buffer-manual-ids" rows="4"
              placeholder="Enter Buffer profile IDs, one per line&#10;e.g. 5a9e3f2b9f0b5e001012a3b4"
              style="font-family:monospace;font-size:13px;margin-top:6px;"></textarea>
          </div>
          <div class="sec-actions" style="padding-top:0;">
            <button class="btn btn-filled" onclick="Settings.saveManualChannels()">
              <span class="material-symbols-rounded">save</span>Save token & channels
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // ── SECTION: AI & Models ──────────────────────────────────────────────────────

  function _secAi() {
    const aiMode       = _pendingMode      || _cfg?.aiMode         || 'cloud';
    const textProv     = _pendingTextProv  || _cfg?.provider       || 'claude';
    const imgProv      = _pendingImgProv   || _cfg?.imageProvider  || 'gemini';
    const videoProv    = _pendingVideoProv || _cfg?.videoProvider  || 'none';
    const currentModel = _pendingModel || _cfg?.[`model_${textProv}`] || _cfg?.model || null;

    const aiModes = [
      { id:'cloud',  icon:'cloud',      title:'Cloud AI',  desc:'Claude, GPT-4o or Gemini via API.' },
      { id:'local',  icon:'computer',   title:'Local AI',  desc:'Ollama models on your machine.' },
      { id:'hybrid', icon:'cloud_sync', title:'Hybrid',    desc:'Prefer Ollama, fall back to Cloud.' },
    ];

    return `
      <div class="sec-head">
        <h2 class="sec-title">AI & Models</h2>
        <p class="sec-desc">Choose how content is generated and which API keys to use.</p>
      </div>

      <div class="sec-body">

        <!-- AI Mode -->
        <div class="sec-field">
          <label class="sec-field-label">AI mode</label>
          <p class="sec-field-desc">Determines whether generation uses cloud APIs, a local Ollama instance, or both.</p>
          <div class="ai-mode-cards" id="ai-mode-cards" style="margin-top:12px;">
            ${aiModes.map(m => `
              <button class="ai-mode-card ${m.id === aiMode ? 'active' : ''}"
                onclick="Settings.selectAiMode('${m.id}')">
                <span class="material-symbols-rounded ai-mode-card-icon">${m.icon}</span>
                <div class="ai-mode-card-title">${m.title}</div>
                <div class="ai-mode-card-desc">${m.desc}</div>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="sec-divider"></div>

        <!-- Text AI provider -->
        <div id="cloud-ai-fields" ${aiMode === 'local' ? 'style="display:none"' : ''}>
          <div class="sec-field">
            <label class="sec-field-label">Text AI provider</label>
            <p class="sec-field-desc">Which cloud AI writes your post copy.</p>
            <div class="segmented-btn" id="text-provider-seg" style="margin-top:10px;width:fit-content;">
              <button class="seg-btn ${textProv==='claude'?'active':''}" data-prov="claude" onclick="Settings.setTextProvider('claude')">Claude</button>
              <button class="seg-btn ${textProv==='openai'?'active':''}" data-prov="openai" onclick="Settings.setTextProvider('openai')">OpenAI</button>
              <button class="seg-btn ${textProv==='gemini'?'active':''}" data-prov="gemini" onclick="Settings.setTextProvider('gemini')">Gemini</button>
            </div>
          </div>

          <!-- Claude key + model -->
          <div class="sec-field" id="key-row-claude" ${textProv !== 'claude' ? 'style="display:none"' : ''}>
            <label class="sec-field-label">Anthropic API key</label>
            ${_keyField('anthropic_key', 'sk-ant-api03-…', 'anthropic')}
            ${_modelSelector('claude', currentModel)}
          </div>

          <!-- OpenAI key + model -->
          <div class="sec-field" id="key-row-openai" ${textProv !== 'openai' ? 'style="display:none"' : ''}>
            <label class="sec-field-label">OpenAI API key</label>
            ${_keyField('openai_key', 'sk-proj-…', 'openai')}
            ${_modelSelector('openai', currentModel)}
          </div>

          <!-- Gemini key + model -->
          <div class="sec-field" id="key-row-gemini" ${textProv !== 'gemini' ? 'style="display:none"' : ''}>
            <label class="sec-field-label">Google API key</label>
            ${_keyField('google_key', 'AIzaSy…', 'google')}
            ${_modelSelector('gemini', currentModel)}
          </div>

          <div class="sec-divider"></div>
        </div>

        <!-- Image AI -->
        <div class="sec-field">
          <label class="sec-field-label">Image AI provider</label>
          <p class="sec-field-desc">Used when generating Image or Graphic format posts.</p>
          <div class="segmented-btn" id="img-provider-seg" style="margin-top:10px;width:fit-content;">
            <button class="seg-btn ${imgProv==='gemini'?'active':''}" data-prov="gemini" onclick="Settings.setImgProvider('gemini')">Gemini</button>
            <button class="seg-btn ${imgProv==='dalle'?'active':''}"  data-prov="dalle"  onclick="Settings.setImgProvider('dalle')">DALL-E 3</button>
          </div>
        </div>

        <!-- Gemini image key (use -img suffix to avoid ID collision with text key) -->
        <div class="sec-field" id="img-key-row-gemini" ${imgProv !== 'gemini' ? 'style="display:none"' : ''}>
          <label class="sec-field-label">Google API key <span style="font-weight:400;color:var(--text3)">(for images)</span></label>
          ${_keyField('google_key', 'AIzaSy…', 'google', '-img')}
          <p class="sec-field-desc" style="margin-top:6px;">Uses Gemini 2.0 Flash image generation (auto-selects best available model).</p>
        </div>

        <!-- DALL-E image key -->
        <div class="sec-field" id="img-key-row-dalle" ${imgProv !== 'dalle' ? 'style="display:none"' : ''}>
          <label class="sec-field-label">OpenAI API key <span style="font-weight:400;color:var(--text3)">(for images)</span></label>
          ${_keyField('openai_key', 'sk-proj-…', 'openai', '-img')}
          <p class="sec-field-desc" style="margin-top:6px;">Uses DALL-E 3 at 1024×1024.</p>
        </div>

        <!-- Test image generation -->
        <div class="sec-field">
          <label class="sec-field-label">Test image generation</label>
          <p class="sec-field-desc">Generates a small test image to verify your image API key and model are working correctly.</p>
          <div style="display:flex;align-items:center;gap:10px;margin-top:8px;">
            <button class="btn btn-tonal btn-sm" id="img-test-btn" onclick="Settings.testImageGen()">
              <span class="material-symbols-rounded">image_search</span>
              Generate test image
            </button>
            <span id="img-test-status" style="font-size:13px;"></span>
          </div>
          <div id="img-test-preview" style="margin-top:10px;display:none;">
            <img id="img-test-img" style="max-width:180px;border-radius:8px;border:1px solid var(--md-outline);" alt="Test image">
          </div>
        </div>

        <div class="sec-divider"></div>

        <!-- Video AI -->
        <div class="sec-field">
          <label class="sec-field-label">Video AI provider</label>
          <p class="sec-field-desc">Used for AI video generation. Veo 3 requires your Google API key and billing to be enabled.</p>
          <div class="segmented-btn" id="vid-provider-seg" style="margin-top:10px;width:fit-content;">
            <button class="seg-btn ${videoProv==='none'?'active':''}" data-prov="none" onclick="Settings.setVideoProvider('none')">None</button>
            <button class="seg-btn ${videoProv==='veo'?'active':''}"  data-prov="veo"  onclick="Settings.setVideoProvider('veo')">Veo 3</button>
          </div>
        </div>

        <div class="sec-field" id="vid-key-row-veo" ${videoProv !== 'veo' ? 'style="display:none"' : ''}>
          <label class="sec-field-label">Google API key <span style="font-weight:400;color:var(--text3)">(for video)</span></label>
          ${_keyField('google_key', 'AIzaSy…', 'google', '-vid')}
          <p class="sec-field-desc" style="margin-top:6px;">Generates 8-second 16:9 videos via Veo 3. Generation takes 1–3 minutes.</p>
        </div>

        <div class="sec-actions">
          <button class="btn btn-filled" onclick="Settings.saveAiSettings()">
            <span class="material-symbols-rounded">save</span>Save AI settings
          </button>
        </div>

      </div>
    `;
  }

  // ── SECTION: Ollama ───────────────────────────────────────────────────────────

  // Recommend best installed model based on available RAM
  function _ollamaRecommend(models, system) {
    if (!system || !models.length) return null;
    const { totalRamGB, isAppleSilicon } = system;
    // Apple Silicon: unified memory — model can use ~65% of total RAM
    // x86: CPU inference — model can use ~55% of total RAM
    const usableBytes = (isAppleSilicon ? totalRamGB * 0.65 : totalRamGB * 0.55) * 1073741824;
    // Exclude embedding/special models
    const textModels = models.filter(m => !(m.family || '').toLowerCase().includes('bert') && !(m.family || '').toLowerCase().includes('nomic'));
    const fitting    = textModels.filter(m => !m.size || m.size <= usableBytes);
    if (!fitting.length) return textModels[0]?.name || null; // recommend first even if large
    // Best = largest that fits (most capable within RAM constraints)
    return fitting.reduce((best, m) => (m.size || 0) > (best.size || 0) ? m : best).name;
  }

  // Suggest pull commands tailored to available RAM
  function _ollamaPullSuggestions(system) {
    if (!system) return [
      { cmd: 'ollama pull llama3.1:8b', label: 'Llama 3.1 8B — general purpose', rec: false },
      { cmd: 'ollama pull mistral:7b',  label: 'Mistral 7B — fast & efficient',  rec: false },
      { cmd: 'ollama pull gemma3:4b',   label: 'Gemma 3 4B — lightweight',        rec: false },
    ];
    const { totalRamGB, isAppleSilicon } = system;
    const usableGB = isAppleSilicon ? totalRamGB * 0.65 : totalRamGB * 0.55;

    if (usableGB >= 35) return [
      { cmd: 'ollama pull qwen2.5:32b', label: 'Qwen 2.5 32B — best for your RAM',   rec: true  },
      { cmd: 'ollama pull phi4:14b',    label: 'Phi-4 14B — excellent reasoning',     rec: false },
      { cmd: 'ollama pull llama3.1:8b', label: 'Llama 3.1 8B — fast fallback',       rec: false },
    ];
    if (usableGB >= 16) return [
      { cmd: 'ollama pull phi4:14b',    label: 'Phi-4 14B — best for your RAM',      rec: true  },
      { cmd: 'ollama pull qwen2.5:14b', label: 'Qwen 2.5 14B — strong writer',       rec: false },
      { cmd: 'ollama pull llama3.1:8b', label: 'Llama 3.1 8B — reliable & fast',     rec: false },
    ];
    if (usableGB >= 8) return [
      { cmd: 'ollama pull llama3.1:8b', label: 'Llama 3.1 8B — best for your RAM',  rec: true  },
      { cmd: 'ollama pull mistral:7b',  label: 'Mistral 7B — fast & efficient',      rec: false },
      { cmd: 'ollama pull gemma3:4b',   label: 'Gemma 3 4B — lightweight option',    rec: false },
    ];
    if (usableGB >= 4) return [
      { cmd: 'ollama pull gemma3:4b',   label: 'Gemma 3 4B — best for your RAM',    rec: true  },
      { cmd: 'ollama pull llama3.2:3b', label: 'Llama 3.2 3B — ultra-fast',          rec: false },
      { cmd: 'ollama pull phi3:mini',   label: 'Phi-3 Mini — very capable at 3.8B',  rec: false },
    ];
    return [
      { cmd: 'ollama pull llama3.2:1b', label: 'Llama 3.2 1B — fits in limited RAM', rec: true  },
      { cmd: 'ollama pull gemma3:1b',   label: 'Gemma 3 1B — smallest option',       rec: false },
    ];
  }

  function _secOllama() {
    const running  = _ollamaStatus?.running || false;
    const models   = _ollamaStatus?.models  || [];
    const system   = _ollamaStatus?.system  || null;
    const selModel = _cfg?.ollamaModel || '';

    // System info bar
    const sysBar = system ? `
      <div class="ollama-sys-bar">
        <span class="material-symbols-rounded" style="font-size:16px;color:var(--text3)">memory</span>
        <span>${system.cpuBrand}</span>
        <span class="ollama-sys-sep">·</span>
        <span>${system.totalRamGB} GB ${system.isAppleSilicon ? 'unified memory' : 'RAM'}</span>
        <span class="ollama-sys-sep">·</span>
        <span style="color:var(--text3)">~${Math.round((system.isAppleSilicon ? system.totalRamGB * 0.65 : system.totalRamGB * 0.55))} GB usable for models</span>
      </div>
    ` : '';

    const statusCard = `
      <div class="ollama-status-card ${running ? 'running' : 'stopped'}">
        <div class="ollama-status-dot"></div>
        <div class="ollama-status-info">
          <div class="ollama-status-title">${running ? 'Ollama is running' : 'Ollama is not running'}</div>
          <div class="ollama-status-sub">
            ${running
              ? `${models.length} model${models.length !== 1 ? 's' : ''} available · localhost:11434`
              : 'Start Ollama to use local AI generation'}
          </div>
        </div>
        <button class="btn btn-ghost btn-sm" onclick="Settings.refreshOllama()" id="ollama-refresh-btn">
          <span class="material-symbols-rounded">refresh</span>Refresh
        </button>
      </div>
      ${sysBar}
    `;

    const pullSuggestions = _ollamaPullSuggestions(system);

    let modelsContent;
    if (!running) {
      modelsContent = `
        <div class="ollama-not-running">
          <p style="font-weight:600;color:var(--text2);margin-bottom:8px;">How to start Ollama</p>
          <p>Download from <a href="#" onclick="Settings._openUrl('https://ollama.ai')" style="color:var(--primary)">ollama.ai</a>, install it, then run:</p>
          <div class="ollama-pull-cmd" style="margin-top:10px;">
            <span class="material-symbols-rounded" style="font-size:16px;color:var(--text3)">terminal</span>
            <span>ollama serve</span>
          </div>
          <p style="margin-top:10px;">Then click <strong>Refresh</strong> above.</p>
        </div>
      `;
    } else if (!models.length) {
      modelsContent = `
        <div class="ollama-no-models">
          <p><strong>No models installed.</strong> Based on your system, we recommend:</p>
          ${pullSuggestions.map(r => `
            <div class="ollama-pull-cmd" style="cursor:pointer" onclick="Settings._copyCmd('${r.cmd}')" title="Click to copy">
              <span class="material-symbols-rounded" style="font-size:15px;color:var(--text3)">content_copy</span>
              <span style="flex:1;font-family:monospace">${r.cmd}</span>
              ${r.rec ? `<span class="ollama-rec-chip">Best fit</span>` : `<span style="font-size:11px;color:var(--text3)">${r.label.split('—')[1]?.trim() || ''}</span>`}
            </div>
          `).join('')}
          <p style="margin-top:8px;color:var(--text3);font-size:13px">Click a command to copy, then paste in your terminal. Refresh after pulling.</p>
        </div>
      `;
    } else {
      const recommendedName = _ollamaRecommend(models, system);

      // Separate text-generation models from embedding models
      const isEmbedModel = m => {
        const f = (m.family || '').toLowerCase();
        const n = (m.name  || '').toLowerCase();
        return f.includes('bert') || f.includes('nomic') || n.includes('embed') || n.includes('nomic-embed');
      };
      const textModels  = models.filter(m => !isEmbedModel(m));
      const embedModels = models.filter(m =>  isEmbedModel(m));

      modelsContent = `
        <div class="sec-field">
          <label class="sec-field-label">Select active model</label>
          <p class="sec-field-desc">Click a card to select. <strong>Recommended</strong> is the best model for your ${system ? system.totalRamGB + ' GB' : ''} system.</p>
          <div class="ollama-models-grid" id="ollama-models-grid" style="margin-top:14px;">
            ${textModels.map(m => {
              const active    = m.name === selModel || (!selModel && m.name === recommendedName);
              const isRec     = m.name === recommendedName;
              const sizeGb    = m.size ? (m.size / 1073741824).toFixed(1) + ' GB' : '';
              const usableGB  = system ? (system.isAppleSilicon ? system.totalRamGB * 0.65 : system.totalRamGB * 0.55) : 999;
              const sizeGB    = m.size ? m.size / 1073741824 : 0;
              const tooLarge  = sizeGB > 0 && sizeGB > usableGB;
              return `
                <button class="ollama-model-card ${active ? 'active' : ''} ${tooLarge ? 'too-large' : ''}"
                  data-model="${App._esc(m.name)}"
                  onclick="Settings.selectOllamaModel('${App._esc(m.name)}')">
                  <div class="ollama-model-check">
                    <span class="material-symbols-rounded">check</span>
                  </div>
                  <div class="ollama-card-top">
                    ${isRec    ? `<span class="ollama-rec-badge"><span class="material-symbols-rounded" style="font-size:11px">star</span> Recommended</span>` : '<span></span>'}
                    ${tooLarge ? `<span class="ollama-warn-badge">May be slow</span>` : ''}
                  </div>
                  <div class="ollama-model-name">${App._esc(m.name)}</div>
                  <div class="ollama-model-tags">
                    ${m.paramSize    ? `<span class="ollama-model-tag">${m.paramSize}</span>`    : ''}
                    ${m.quantization ? `<span class="ollama-model-tag">${m.quantization}</span>` : ''}
                    ${m.family       ? `<span class="ollama-model-tag">${m.family.toUpperCase()}</span>` : ''}
                  </div>
                  ${sizeGb ? `<div class="ollama-model-size">${sizeGb}</div>` : ''}
                </button>
              `;
            }).join('')}
          </div>
          ${embedModels.length ? `
            <p style="font-size:12px;color:var(--text3);margin-top:12px;">
              <span class="material-symbols-rounded" style="font-size:13px;vertical-align:-2px">info</span>
              ${embedModels.length} embedding model${embedModels.length > 1 ? 's' : ''} installed (${embedModels.map(m => m.name).join(', ')}) — not shown above, embedding-only models can't generate text.
            </p>
          ` : ''}
        </div>

        <div class="sec-field">
          <label class="sec-field-label">Pull more models</label>
          <p class="sec-field-desc">Tailored to your ${system ? system.totalRamGB + ' GB ' + (system.isAppleSilicon ? 'Apple Silicon' : 'RAM') : 'system'}. Click to copy, paste in Terminal, then Refresh.</p>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
            ${pullSuggestions.map(r => `
              <div class="ollama-pull-cmd ${r.rec ? 'rec' : ''}" style="cursor:pointer" onclick="Settings._copyCmd('${r.cmd}')" title="Click to copy">
                <span class="material-symbols-rounded" style="font-size:15px;color:var(--text3)">content_copy</span>
                <span style="flex:1;font-family:monospace">${r.cmd}</span>
                ${r.rec ? `<span class="ollama-rec-chip">Best fit</span>` : `<span style="font-size:11px;color:var(--text3)">${r.label.split('—')[1]?.trim() || ''}</span>`}
              </div>
            `).join('')}
          </div>
        </div>

        <div class="sec-actions">
          <button class="btn btn-filled" onclick="Settings.saveOllamaModel()">
            <span class="material-symbols-rounded">save</span>Save model selection
          </button>
        </div>
      `;
    }

    return `
      <div class="sec-head">
        <h2 class="sec-title">Ollama</h2>
        <p class="sec-desc">Run AI models locally on your machine — no API keys required.</p>
      </div>
      <div class="sec-body">
        ${statusCard}
        <div id="ollama-models-section" style="margin-top:20px;">
          ${modelsContent}
        </div>
      </div>
    `;
  }

  // ── SECTION: Workspaces ───────────────────────────────────────────────────────

  function _secWorkspaces() {
    const workspaces = App.getWorkspaces();
    return `
      <div class="sec-head">
        <h2 class="sec-title">Workspaces</h2>
        <p class="sec-desc">Each workspace has its own library, posts, Buffer connection and AI config.</p>
      </div>
      <div class="sec-body">
        <div class="workspace-cards-list">
          ${workspaces.map(ws => `
            <div class="workspace-list-card ${ws.id === _ws?.id ? 'active' : ''}">
              <div class="workspace-list-dot" style="background:${App._wsColor(ws.name)}"></div>
              <div class="workspace-list-info">
                <div class="workspace-list-name">${App._esc(ws.name)}</div>
                ${ws.id === _ws?.id ? '<div class="workspace-list-badge">Current</div>' : ''}
              </div>
              <div style="margin-left:auto;display:flex;gap:6px;">
                ${ws.id !== _ws?.id ? `
                  <button class="btn btn-ghost btn-sm" onclick="App.switchWorkspace(${ws.id})">
                    Switch
                  </button>
                ` : ''}
                ${workspaces.length > 1 ? `
                  <button class="btn btn-ghost btn-sm" style="color:var(--error);"
                    onclick="App.deleteWorkspace(${ws.id})">
                    <span class="material-symbols-rounded">delete</span>
                  </button>
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>
        <div class="sec-actions">
          <button class="btn btn-filled" onclick="App.openNewWorkspace()">
            <span class="material-symbols-rounded">add</span>New workspace
          </button>
        </div>
      </div>
    `;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────────

  // suffix distinguishes image-row inputs from text-row inputs when both are visible
  function _keyField(name, placeholder, testProvider = null, suffix = '') {
    const fid = name + suffix;
    return `
      <div style="margin-top:6px;">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <input class="form-input" type="password" id="key-${fid}"
            placeholder="${placeholder}"
            onfocus="this.type='text'" onblur="if(!this.value||this.value.length<8)this.type='password'"
            style="max-width:440px;font-family:monospace;font-size:13px;letter-spacing:0.5px;">
          <button class="btn btn-tonal btn-sm" onclick="Settings.loadKey('${name}','${suffix}')">
            <span class="material-symbols-rounded">download</span>Load saved
          </button>
          ${testProvider ? `
            <button class="btn btn-tonal btn-sm" id="test-btn-${fid}"
              onclick="Settings.testApiKey('${fid}','${testProvider}')">
              <span class="material-symbols-rounded">check_circle</span>Test
            </button>
          ` : ''}
        </div>
        ${testProvider ? `<div id="key-test-status-${fid}" style="font-size:12px;margin-top:5px;min-height:16px;"></div>` : ''}
      </div>
    `;
  }

  function _modelSelector(provider, current) {
    const modelLists = {
      claude: [
        { id: 'claude-haiku-4-5-20251001',  label: 'Haiku 4.5',  tier: 'NANO',    desc: 'Fastest, lowest cost',   rec: true  },
        { id: 'claude-sonnet-4-6',          label: 'Sonnet 4.6', tier: 'BALANCE', desc: 'Speed & quality',        rec: false },
        { id: 'claude-opus-4-6',            label: 'Opus 4.6',   tier: 'PRO',     desc: 'Most powerful',          rec: false },
      ],
      openai: [
        { id: 'gpt-4o-mini', label: 'GPT-4o mini', tier: 'NANO',    desc: 'Fastest, lowest cost',   rec: true  },
        { id: 'gpt-4o',      label: 'GPT-4o',      tier: 'BALANCE', desc: 'Speed & quality',        rec: false },
        { id: 'gpt-4.1',     label: 'GPT-4.1',     tier: 'PRO',     desc: 'Most capable',           rec: false },
      ],
      gemini: [
        { id: 'gemini-2.0-flash-lite', label: 'Flash Lite', tier: 'NANO',    desc: 'Fastest, lowest cost',   rec: true  },
        { id: 'gemini-2.0-flash',      label: 'Flash 2.0',  tier: 'BALANCE', desc: 'Speed & quality',        rec: false },
        { id: 'gemini-2.5-flash-preview-04-17', label: '2.5 Flash', tier: 'NANO',    desc: 'Fastest, low cost',      rec: false },
        { id: 'gemini-2.5-pro-preview-03-25',  label: '2.5 Pro',   tier: 'PRO',     desc: 'Most capable',           rec: false },
      ],
    };
    const defaults = { claude: 'claude-haiku-4-5-20251001', openai: 'gpt-4o-mini', gemini: 'gemini-2.0-flash' };
    const active   = _pendingModel || current || defaults[provider];
    return `
      <div style="margin-top:16px;">
        <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--text3);margin-bottom:10px;">Model</div>
        <div class="model-selector" id="model-selector-${provider}">
          ${(modelLists[provider] || []).map(m => `
            <button class="model-btn ${m.id === active ? 'active' : ''}"
              data-model="${m.id}" data-provider="${provider}"
              onclick="Settings.setTextModel('${m.id}')">
              <div class="model-btn-top">
                <span class="model-btn-tier model-tier-${m.tier.toLowerCase()}">${m.tier}</span>
                ${m.rec ? `<span class="model-rec-badge">★ Recommended</span>` : ''}
              </div>
              <div class="model-btn-name">${m.label}</div>
              <div class="model-btn-desc">${m.desc}</div>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  // ── Workspace save ────────────────────────────────────────────────────────────

  async function saveWorkspace() {
    const name             = document.getElementById('ws-name-val')?.value.trim();
    const brandVoice       = document.getElementById('ws-voice-val')?.value.trim();
    const imageStyle       = document.getElementById('ws-imgstyle-val')?.value.trim();
    const agentDirectives  = document.getElementById('ws-directives-val')?.value.trim();
    if (!name) { App.toast('Workspace name is required', 'error'); return; }
    await api.workspacesUpdate(_ws.id, {
      name,
      brand_voice:       brandVoice,
      image_style:       imageStyle,
      agent_directives:  agentDirectives,
    });
    _wsData = await api.workspacesGet(_ws.id);
    await App.reloadWorkspaces();
    App.toast('Workspace saved', 'success');
  }

  // ── Buffer ────────────────────────────────────────────────────────────────────

  async function connectBuffer() {
    const token = document.getElementById('buffer-token-input')?.value.trim();
    if (!token) { App.toast('Paste your Buffer access token', 'error'); return; }

    const btn    = document.getElementById('buffer-connect-btn');
    const status = document.getElementById('buffer-connect-status');
    btn.disabled = true;
    btn.innerHTML = `<div class="spinner" style="width:14px;height:14px;border-width:2px;"></div> Connecting…`;
    if (status) status.textContent = '';

    try {
      // Save token, then immediately fetch channels to validate
      await api.bufferSave(_ws.id, token, []);
      const channels = await api.bufferGetChannels(_ws.id);
      // Save full channel objects (includes service info for platform filtering)
      await api.bufferSave(_ws.id, token, channels);

      _bufferConnected = true;
      _channels = channels;
      App.toast(`Connected — ${channels.length} channel${channels.length !== 1 ? 's' : ''} found`, 'success');
      await _loadData();
      _renderSection('buffer');
    } catch (err) {
      // Token didn't work — remove it
      await api.bufferDisconnect(_ws.id).catch(() => {});
      _bufferConnected = false;
      if (status) {
        status.textContent = err.message;
        status.style.color = 'var(--error)';
      }
      btn.disabled = false;
      btn.innerHTML = `<span class="material-symbols-rounded">link</span> Connect`;
    }
  }

  function disconnectBuffer() {
    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Disconnect Buffer?</h2>
        <p class="modal-subtitle">Your access token will be removed. Posts already in Buffer are unaffected.</p>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" style="background:var(--error);" onclick="Settings._doDisconnect()">
          <span class="material-symbols-rounded">link_off</span>Disconnect
        </button>
      </div>
    `);
  }

  async function _doDisconnect() {
    await api.bufferDisconnect(_ws.id);
    _bufferConnected = false;
    _channels = [];
    App.closeModal();
    App.toast('Buffer disconnected');
    _renderSection('buffer');
  }

  function toggleAllChannels() {
    const cbs      = [...document.querySelectorAll('.buf-ch-cb')];
    const allOn    = cbs.every(cb => cb.checked);
    cbs.forEach(cb => {
      cb.checked = !allOn;
      cb.closest('.channel-row')?.classList.toggle('active', !allOn);
    });
  }

  async function saveChannels() {
    const ids     = [...document.querySelectorAll('.buf-ch-cb:checked')].map(cb => cb.value);
    const token   = await api.bufferGetToken(_ws.id);
    if (!token) { App.toast('Buffer not connected', 'error'); return; }
    // Save full channel objects for checked channels (preserves service info)
    const selected = _channels.filter(c => ids.includes(c.id));
    await api.bufferSave(_ws.id, token, selected.length ? selected : ids);
    App.toast(`${ids.length} channel${ids.length !== 1 ? 's' : ''} saved`, 'success');
  }

  function toggleAutoPublish(checked) {
    _apConfig.enabled = checked;
    saveAutoPublish();
  }

  function toggleDay(day, btn) {
    const days = _apConfig.days || ['mon','tue','wed','thu','fri'];
    const idx = days.indexOf(day);
    if (idx >= 0) days.splice(idx, 1);
    else days.push(day);
    _apConfig.days = days;
    if (btn) btn.classList.toggle('active', days.includes(day));
  }

  // ── Custom MD3 time picker ───────────────────────────────────────────────────

  function _renderTimePicker(timeStr, idx) {
    const [hhStr, mmStr] = (timeStr || '09:00').split(':');
    const hh24 = parseInt(hhStr, 10) || 9;
    const mm   = parseInt(mmStr,  10) || 0;
    const isPM = hh24 >= 12;
    const hh12 = hh24 === 0 ? 12 : hh24 > 12 ? hh24 - 12 : hh24;

    const hours   = Array.from({ length: 12 }, (_, i) => i + 1);
    const minutes = [0, 15, 30, 45];

    return `
      <div class="md3-time-row" data-idx="${idx}">
        <div class="md3-time-pill">
          <!-- Hour -->
          <select class="md3-time-seg md3-hour" aria-label="Hour"
            onchange="Settings.onTimeChange(${idx}, this.closest('.md3-time-pill'))">
            ${hours.map(h => `<option value="${h}" ${h === hh12 ? 'selected' : ''}>${h}</option>`).join('')}
          </select>
          <span class="md3-time-colon">:</span>
          <!-- Minute -->
          <select class="md3-time-seg md3-min" aria-label="Minute"
            onchange="Settings.onTimeChange(${idx}, this.closest('.md3-time-pill'))">
            ${minutes.map(m => `<option value="${m}" ${m === mm ? 'selected' : ''}>${String(m).padStart(2,'0')}</option>`).join('')}
          </select>
          <!-- AM / PM -->
          <div class="md3-ampm">
            <button class="md3-ampm-btn ${!isPM ? 'active' : ''}" type="button"
              onclick="Settings.toggleAmpm(${idx}, 'AM', this.closest('.md3-time-pill'))">AM</button>
            <button class="md3-ampm-btn ${isPM  ? 'active' : ''}" type="button"
              onclick="Settings.toggleAmpm(${idx}, 'PM', this.closest('.md3-time-pill'))">PM</button>
          </div>
        </div>
        <button class="btn-icon md3-time-remove" onclick="Settings.removeTime(${idx})" title="Remove time slot">
          <span class="material-symbols-rounded">close</span>
        </button>
      </div>
    `;
  }

  function onTimeChange(idx, pillEl) {
    if (!pillEl) return;
    const h    = parseInt(pillEl.querySelector('.md3-hour').value, 10);
    const m    = parseInt(pillEl.querySelector('.md3-min').value, 10);
    const ampm = pillEl.querySelector('.md3-ampm-btn.active')?.textContent?.trim();
    let hh24   = h;
    if (ampm === 'PM' && h < 12) hh24 = h + 12;
    if (ampm === 'AM' && h === 12) hh24 = 0;
    if (!_apConfig.times) _apConfig.times = ['09:00'];
    _apConfig.times[idx] = `${String(hh24).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
  }

  function toggleAmpm(idx, val, pillEl) {
    if (!pillEl) return;
    pillEl.querySelectorAll('.md3-ampm-btn').forEach(b =>
      b.classList.toggle('active', b.textContent.trim() === val)
    );
    onTimeChange(idx, pillEl);
  }

  function updateTime(idx, val) {
    if (!_apConfig.times) _apConfig.times = ['09:00'];
    _apConfig.times[idx] = val;
  }

  function addTime() {
    if (!_apConfig.times) _apConfig.times = [];
    _apConfig.times.push('12:00');
    _renderSection('buffer');
  }

  function removeTime(idx) {
    if (!_apConfig.times || _apConfig.times.length <= 1) {
      App.toast('Keep at least one time slot', 'warning'); return;
    }
    _apConfig.times.splice(idx, 1);
    _renderSection('buffer');
  }

  async function saveAutoPublish() {
    // Ensure defaults
    if (!_apConfig.days?.length) _apConfig.days = ['mon','tue','wed','thu','fri'];
    if (!_apConfig.times?.length) _apConfig.times = ['09:00'];
    // autoPublish:set also triggers reassignAllSlots server-side
    await api.autoPublishSet(_ws.id, _apConfig);
    // Also request explicit reassign so existing queue posts get new slots
    const count = await api.scheduleReassign(_ws.id).catch(() => 0);
    const timeStr = _apConfig.times.map(t => {
      const [hh, mm] = t.split(':').map(Number);
      const d = new Date(); d.setHours(hh, mm, 0, 0);
      return d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' });
    }).join(' & ');
    const slotMsg = count > 0 ? `${count} posts re-slotted` : 'queue up to date';
    App.toast(
      _apConfig.enabled
        ? `Schedule saved · ${slotMsg}`
        : `Schedule saved (auto off) · ${slotMsg}`,
      'success', 4000
    );
    // Refresh the nav pill so it reflects the new on/off state immediately
    App.refreshApPill();
  }

  async function refreshChannels() {
    const btn = document.querySelector('#buffer-channels-list')?.closest('.sec-body')?.querySelector('.btn');
    try {
      _channels = await api.bufferGetChannels(_ws.id);
      _renderSection('buffer');
      App.toast(`${_channels.length} channels loaded`);
    } catch (err) {
      App.toast(`Refresh failed: ${err.message}`, 'error');
    }
  }

  function connectBufferManual() {
    const manualSection = document.getElementById('buffer-manual-section');
    if (manualSection) {
      manualSection.style.display = manualSection.style.display === 'none' ? '' : 'none';
    }
  }

  async function saveManualChannels() {
    const token = document.getElementById('buffer-token-input')?.value.trim();
    if (!token) { App.toast('Paste your Buffer access token first', 'error'); return; }

    const rawIds = document.getElementById('buffer-manual-ids')?.value || '';
    const ids    = rawIds.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    if (!ids.length) { App.toast('Enter at least one channel ID', 'error'); return; }

    await api.bufferSave(_ws.id, token, ids);

    // Build synthetic channel list from manual IDs
    _channels = ids.map(id => ({ id, service: 'buffer', name: id, avatar: null, orgId: null }));
    _bufferConnected = true;

    App.toast(`Saved — ${ids.length} channel${ids.length !== 1 ? 's' : ''} configured manually`, 'success');
    await _loadData();
    _renderSection('buffer');
  }

  function openBufferTokenLink() {
    App.toast('Visit: buffer.com/developers → Create App → Access Token', 'info', 6000);
  }

  // ── AI ────────────────────────────────────────────────────────────────────────

  async function _autoSaveCfg(patch) {
    if (!_ws) return;
    // Read the raw stored JSON (not the resolved _cfg which merges in API keys etc.)
    const raw     = await api.settingsGet(`ai_config_${_ws.id}`).catch(() => null);
    const current = raw ? (() => { try { return JSON.parse(raw); } catch { return {}; } })() : {};
    Object.assign(current, patch);
    await api.settingsSet(`ai_config_${_ws.id}`, JSON.stringify(current));
    _cfg = await api.settingsGetAiConfig(_ws.id);
  }

  function selectAiMode(mode) {
    _pendingMode = mode;
    document.querySelectorAll('#ai-mode-cards .ai-mode-card').forEach(c => {
      c.classList.toggle('active', c.querySelector('.ai-mode-card-title')?.textContent.toLowerCase().includes(mode === 'cloud' ? 'cloud' : mode === 'local' ? 'local' : 'hybrid'));
    });
    const cloudFields = document.getElementById('cloud-ai-fields');
    if (cloudFields) cloudFields.style.display = mode === 'local' ? 'none' : '';
    _autoSaveCfg({ aiMode: mode });
    App.refreshAiPill();
  }

  function setTextProvider(prov) {
    _pendingTextProv = prov;
    document.querySelectorAll('#text-provider-seg .seg-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.prov === prov);
    });
    ['claude','openai','gemini'].forEach(p => {
      const row = document.getElementById(`key-row-${p}`);
      if (row) row.style.display = p === prov ? '' : 'none';
    });
    _autoSaveCfg({ provider: prov });
  }

  function setImgProvider(prov) {
    _pendingImgProv = prov;
    document.querySelectorAll('#img-provider-seg .seg-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.prov === prov);
    });
    ['gemini','dalle'].forEach(p => {
      const row = document.getElementById(`img-key-row-${p}`);
      if (row) row.style.display = p === prov ? '' : 'none';
    });
    _autoSaveCfg({ imageProvider: prov });
  }

  function setVideoProvider(prov) {
    _pendingVideoProv = prov;
    document.querySelectorAll('#vid-provider-seg .seg-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.prov === prov);
    });
    const row = document.getElementById('vid-key-row-veo');
    if (row) row.style.display = prov === 'veo' ? '' : 'none';
    _autoSaveCfg({ videoProvider: prov });
  }

  async function loadKey(name, suffix = '') {
    const val   = await api.settingsGetKey(name);
    const input = document.getElementById(`key-${name}${suffix}`);
    if (input && val) {
      input.value = val;
      input.type  = 'text';
      setTimeout(() => { if (input) input.type = 'password'; }, 3000);
      App.toast('Key loaded', 'success');
    } else {
      App.toast('No saved key found', 'info');
    }
  }

  async function testApiKey(fieldId, provider) {
    const input = document.getElementById(`key-${fieldId}`);
    let key = input?.value?.trim();

    // If field is empty, try loading the saved key (strip any -img suffix)
    if (!key) {
      const baseName = fieldId.replace(/-img$/, '');
      key = await api.settingsGetKey(baseName).catch(() => null);
      if (!key) { App.toast('Enter or load a key first', 'error'); return; }
      if (input) { input.value = key; input.type = 'text'; setTimeout(() => { if(input) input.type = 'password'; }, 3000); }
    }

    const btn    = document.getElementById(`test-btn-${fieldId}`);
    const status = document.getElementById(`key-test-status-${fieldId}`);
    if (btn) { btn.disabled = true; btn.innerHTML = `<div class="spinner" style="width:12px;height:12px;border-width:2px;"></div>Testing`; }
    if (status) status.innerHTML = '';

    try {
      await api.settingsTestKey(provider, key);
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-symbols-rounded">check_circle</span>Test`; }
      if (status) status.innerHTML = `<span class="key-test-ok"><span class="material-symbols-rounded" style="font-size:13px;vertical-align:-2px">check_circle</span> Key is valid and working</span>`;
      App.toast(`${provider} API key verified ✓`, 'success');
    } catch (err) {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-symbols-rounded">check_circle</span>Test`; }
      if (status) status.innerHTML = `<span class="key-test-err"><span class="material-symbols-rounded" style="font-size:13px;vertical-align:-2px">error</span> ${App._esc(err.message)}</span>`;
    }
  }

  async function testImageGen() {
    const btn    = document.getElementById('img-test-btn');
    const status = document.getElementById('img-test-status');
    const preview = document.getElementById('img-test-preview');
    const img    = document.getElementById('img-test-img');

    if (btn) { btn.disabled = true; btn.innerHTML = `<div class="spinner" style="width:12px;height:12px;border-width:2px;"></div> Generating…`; }
    if (status) status.innerHTML = '';
    if (preview) preview.style.display = 'none';

    try {
      const result = await api.settingsTestImageGen(_ws?.id);
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-symbols-rounded">image_search</span> Generate test image`; }
      if (status) status.innerHTML = `<span class="key-test-ok"><span class="material-symbols-rounded" style="font-size:13px;vertical-align:-2px">check_circle</span> Image generated successfully (${result.provider})</span>`;
      App.toast('Image generation working ✓', 'success');
    } catch (err) {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-symbols-rounded">image_search</span> Generate test image`; }
      if (status) status.innerHTML = `<span class="key-test-err"><span class="material-symbols-rounded" style="font-size:13px;vertical-align:-2px">error</span> ${App._esc(err.message)}</span>`;
    }
  }

  async function setTextModel(model) {
    _pendingModel = model;
    document.querySelectorAll('.model-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.model === model);
    });
    const prov = _pendingTextProv || _cfg?.provider || 'claude';
    await _autoSaveCfg({ model, [`model_${prov}`]: model });
  }

  async function saveAiSettings() {
    const mode      = _pendingMode      || _cfg?.aiMode         || 'cloud';
    const textProv  = _pendingTextProv  || _cfg?.provider       || 'claude';
    const imgProv   = _pendingImgProv   || _cfg?.imageProvider  || 'gemini';
    const videoProv = _pendingVideoProv || _cfg?.videoProvider  || 'none';
    const model     = _pendingModel     || _cfg?.model          || null;

    // Save text-row keys
    for (const keyName of ['anthropic_key', 'openai_key', 'google_key']) {
      const v = document.getElementById(`key-${keyName}`)?.value?.trim();
      if (v && v.length > 8) await api.settingsSetKey(keyName, v);
    }
    // Save image-row keys (suffixed with -img)
    for (const keyName of ['google_key', 'openai_key']) {
      const v = document.getElementById(`key-${keyName}-img`)?.value?.trim();
      if (v && v.length > 8) await api.settingsSetKey(keyName, v);
    }
    // Save video-row key
    const vk = document.getElementById('key-google_key-vid')?.value?.trim();
    if (vk && vk.length > 8) await api.settingsSetKey('google_key', vk);

    const modelDefaults = { claude: 'claude-haiku-4-5-20251001', openai: 'gpt-4o-mini', gemini: 'gemini-2.0-flash' };
    const resolvedModel = model || modelDefaults[textProv] || '';
    const cfg = {
      aiMode: mode, provider: textProv, imageProvider: imgProv,
      videoProvider: videoProv,
      model: resolvedModel,
      [`model_${textProv}`]: resolvedModel,  // per-provider key prevents cross-contamination
      ollamaModel: _cfg?.ollamaModel || '',
    };

    await api.settingsSet(`ai_config_${_ws.id}`, JSON.stringify(cfg));
    _cfg = await api.settingsGetAiConfig(_ws.id);
    App.toast('AI settings saved', 'success');
    App.refreshAiPill();
    _pendingMode = _pendingTextProv = _pendingImgProv = _pendingVideoProv = _pendingModel = null;
  }

  // ── Ollama ────────────────────────────────────────────────────────────────────

  async function selectOllamaModel(name) {
    document.querySelectorAll('.ollama-model-card').forEach(c => {
      c.classList.toggle('active', c.dataset.model === name);
    });
    // Auto-save immediately
    await _autoSaveCfg({ ollamaModel: name });
    App.toast(`Ollama model set to ${name}`, 'success');
  }

  async function saveOllamaModel() {
    const active = document.querySelector('.ollama-model-card.active');
    if (!active) { App.toast('Select a model first', 'error'); return; }
    await selectOllamaModel(active.dataset.model);
  }

  async function refreshOllama() {
    const btn = document.getElementById('ollama-refresh-btn');
    if (btn) { btn.disabled = true; btn.innerHTML = `<div class="spinner" style="width:14px;height:14px;border-width:2px;"></div>`; }

    _ollamaStatus = await api.ollamaStatus().catch(() => ({ running: false, models: [] }));
    _renderSection('ollama');
    App.toast(
      _ollamaStatus.running
        ? `Ollama running — ${_ollamaStatus.models?.length || 0} models`
        : 'Ollama is not running',
      _ollamaStatus.running ? 'success' : 'warning'
    );
  }

  function _openUrl(url) {
    App.toast(`Open in browser: ${url}`, 'info', 5000);
  }

  function _copyCmd(cmd) {
    navigator.clipboard.writeText(cmd).then(() => App.toast(`Copied: ${cmd}`, 'success'));
  }

  // ── Appearance ────────────────────────────────────────────────────────────────

  function pickTheme(themeId) {
    _pendingTheme = themeId;
    document.querySelectorAll('.theme-btn').forEach(el => {
      const onclick = el.getAttribute('onclick') || '';
      el.classList.toggle('active', onclick.includes(`'${themeId}'`));
    });
    App.applyTheme(themeId);
  }

  function pickColor(hex) {
    hex = hex.trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    _pendingColor = hex;
    document.querySelectorAll('.color-swatch').forEach(el => {
      const onclickHex = (el.getAttribute('onclick') || '').match(/'(#[0-9a-fA-F]{6})'/i)?.[1]?.toLowerCase();
      el.classList.toggle('active', onclickHex === hex.toLowerCase());
    });
    const hexInput   = document.getElementById('custom-color-hex');
    const colorInput = document.getElementById('custom-color-input');
    if (hexInput)   hexInput.value   = hex;
    if (colorInput) colorInput.value = hex;
    App.applyAppearance(hex, _pendingFontScale || _savedFontScale || 'md');
  }

  function onHexInput(value) {
    const hex = value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(hex)) pickColor(hex);
  }

  function pickFontScale(scaleId) {
    _pendingFontScale = scaleId;
    document.querySelectorAll('.font-size-btn').forEach(el => {
      el.classList.toggle('active', el.dataset.scale === scaleId);
    });
    App.applyAppearance(_pendingColor || _savedColor, scaleId);
  }

  async function saveAppearance() {
    const color   = _pendingColor     || _savedColor;
    const scaleId = _pendingFontScale || _savedFontScale;
    const theme   = _pendingTheme     || _savedTheme;
    await App.saveAppearance(color, scaleId, theme);
    _savedColor     = color;
    _savedFontScale = scaleId;
    _savedTheme     = theme;
    _pendingColor = _pendingFontScale = _pendingTheme = null;
  }

  // ── Public ────────────────────────────────────────────────────────────────────

  return {
    render,
    navigateTo,
    saveWorkspace,
    connectBuffer,
    connectBufferManual,
    saveManualChannels,
    disconnectBuffer,
    _doDisconnect,
    toggleAllChannels,
    saveChannels,
    refreshChannels,
    toggleAutoPublish,
    toggleDay,
    onTimeChange,
    toggleAmpm,
    updateTime,
    addTime,
    removeTime,
    saveAutoPublish,
    openBufferTokenLink,
    selectAiMode,
    setTextProvider,
    setImgProvider,
    setVideoProvider,
    setTextModel,
    testApiKey,
    testImageGen,
    loadKey,
    saveAiSettings,
    selectOllamaModel,
    saveOllamaModel,
    refreshOllama,
    pickTheme,
    pickColor,
    onHexInput,
    pickFontScale,
    saveAppearance,
    _openUrl,
    _copyCmd,
    _autoGrow,
  };

})();
