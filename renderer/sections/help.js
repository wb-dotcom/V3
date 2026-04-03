/**
 * sections/help.js — Onboarding tour & help center
 * Auto-shows on first launch. Re-accessible via the ? nav button.
 * Includes a live setup checklist + feature guides for every section.
 */

const Help = (() => {

  let _ws     = null;
  let _status = {}; // setup checklist status

  // ── Render ───────────────────────────────────────────────────────────────────

  async function render(ws) {
    _ws = ws;
    const el = document.getElementById('section-help');
    if (!el) return;

    el.innerHTML = `
      <div class="help-page">

        <!-- Hero -->
        <div class="help-hero">
          <div class="help-hero-content">
            <div class="help-hero-badge">
              <span class="material-symbols-rounded">waving_hand</span>
              Welcome to v3 Social
            </div>
            <h1 class="help-hero-title">Your AI-powered<br>content engine</h1>
            <p class="help-hero-sub">Generate, schedule and publish social posts across every platform — automatically or with your approval. This guide walks you through everything.</p>
            <div class="help-hero-actions">
              <button class="btn btn-filled" onclick="App.navigate('generate')">
                <span class="material-symbols-rounded">auto_awesome</span>Start generating
              </button>
              <button class="btn btn-ghost" onclick="App.navigate('settings')">
                <span class="material-symbols-rounded">settings</span>Settings
              </button>
            </div>
          </div>
          <div class="help-hero-visual">
            <div class="help-hero-card">
              <span class="material-symbols-rounded" style="font-size:48px;color:var(--md-primary);opacity:0.9">smart_toy</span>
              <div style="font-size:13px;font-weight:600;color:var(--text1);margin-top:8px;">Agent running</div>
              <div style="font-size:11px;color:var(--text3);margin-top:2px;">12/18 slots filled</div>
            </div>
          </div>
        </div>

        <!-- Setup Checklist -->
        <div class="help-section">
          <div class="help-section-header">
            <span class="material-symbols-rounded">checklist</span>
            <div>
              <div class="help-section-title">Setup checklist</div>
              <div class="help-section-sub">Complete these steps to unlock the full system</div>
            </div>
          </div>
          <div class="help-checklist" id="help-checklist">
            <div class="help-checklist-loading">
              <div class="spinner" style="width:16px;height:16px;border-width:2px;"></div>
              Checking your setup…
            </div>
          </div>
        </div>

        <!-- How it works -->
        <div class="help-section">
          <div class="help-section-header">
            <span class="material-symbols-rounded">route</span>
            <div>
              <div class="help-section-title">How it works</div>
              <div class="help-section-sub">The three-step content workflow</div>
            </div>
          </div>
          <div class="help-flow">
            <div class="help-flow-step">
              <div class="help-flow-num">1</div>
              <div class="help-flow-icon"><span class="material-symbols-rounded">auto_awesome</span></div>
              <div class="help-flow-label">Generate</div>
              <div class="help-flow-desc">AI writes posts drawn from your content library and brand voice</div>
            </div>
            <div class="help-flow-arrow"><span class="material-symbols-rounded">arrow_forward</span></div>
            <div class="help-flow-step">
              <div class="help-flow-num">2</div>
              <div class="help-flow-icon"><span class="material-symbols-rounded">inbox</span></div>
              <div class="help-flow-label">Review</div>
              <div class="help-flow-desc">Edit, approve, add media — or let the agent handle it automatically</div>
            </div>
            <div class="help-flow-arrow"><span class="material-symbols-rounded">arrow_forward</span></div>
            <div class="help-flow-step">
              <div class="help-flow-num">3</div>
              <div class="help-flow-icon"><span class="material-symbols-rounded">send</span></div>
              <div class="help-flow-label">Publish</div>
              <div class="help-flow-desc">Posts push to Buffer on your schedule across all connected platforms</div>
            </div>
          </div>
        </div>

        <!-- Feature guides -->
        <div class="help-section">
          <div class="help-section-header">
            <span class="material-symbols-rounded">menu_book</span>
            <div>
              <div class="help-section-title">Feature guides</div>
              <div class="help-section-sub">Click any section to jump straight there</div>
            </div>
          </div>
          <div class="help-guides-grid">

            ${_guideCard({
              icon: 'auto_stories',
              color: '#10b981',
              title: 'Content Library',
              section: 'library',
              steps: [
                'Add your IP — blog posts, whitepapers, case studies, talking points',
                'Paste text directly or import a URL to scrape the content automatically',
                'The AI reads your library before every generation — it quotes your ideas, not generic ones',
                'Toggle items active/inactive to control what the AI can reference',
              ],
              tip: 'The richer your library, the more original and on-brand your posts will be.',
            })}

            ${_guideCard({
              icon: 'settings',
              color: '#6366f1',
              title: 'Workspace Settings',
              section: 'settings',
              steps: [
                'Set your Brand Voice — describe how you write, your values, who you\'re talking to',
                'Write Agent Instructions — rules for post length, format preferences, phrases to avoid',
                'Add Image Style — describe the visual aesthetic for AI-generated images',
                'Connect Buffer — paste your Buffer Access Token to link social channels',
                'Set your posting schedule — which days and times posts should go live',
              ],
              tip: 'Brand Voice and Agent Instructions are the most impactful settings. Spend time here.',
            })}

            ${_guideCard({
              icon: 'auto_awesome',
              color: 'var(--md-primary)',
              title: 'Generate Posts',
              section: 'generate',
              steps: [
                'Choose how many posts and what format: text, image, or AI graphic',
                'Pick a tone — Professional, Casual, Witty, Inspirational, or Educational',
                'Add an optional focus topic to direct the AI to a specific subject',
                'Hit Generate — posts stream in one by one as they\'re crafted',
                'Each post draws from your library and avoids repeating previous topics',
              ],
              tip: 'Use the focus topic field to run a content sprint on a specific theme or product.',
            })}

            ${_guideCard({
              icon: 'inbox',
              color: '#f59e0b',
              title: 'Queue & Review',
              section: 'queue',
              steps: [
                'Drafts land in "To Review" — read, edit inline, or regenerate with one click',
                'Choose media for each post: No media / AI Image / AI Graphic / Upload your own',
                'Approve posts to move them to "Publish" — they hold their scheduled slot',
                'Push approved posts to Buffer — now, on schedule, or pick an exact date',
                'History tab shows everything that\'s been published or pushed',
              ],
              tip: 'Use the ↻ refresh button on any card to regenerate the post content without losing its schedule slot.',
            })}

            ${_guideCard({
              icon: 'smart_toy',
              color: '#ec4899',
              title: 'Agent Mode',
              section: 'generate',
              steps: [
                'Enable Agent Mode to let the AI autonomously fill your content calendar',
                'Set a planning horizon (30/60/90 days) — the agent fills open slots in that window',
                'Choose a default tone and optional focus topic for all agent-generated content',
                'With auto-publish ON: posts go straight to Buffer without review',
                'With auto-publish OFF: posts land in queue for your approval, with media picker',
                'The agent runs every 30 minutes and fills gaps as they appear',
              ],
              tip: 'Start with auto-publish OFF to review the agent\'s output. Once you\'re confident in the quality, switch it ON for fully hands-off publishing.',
            })}

            ${_guideCard({
              icon: 'schedule',
              color: '#14b8a6',
              title: 'Auto-Publish Schedule',
              section: 'settings',
              steps: [
                'Go to Settings → Buffer & Publishing to set your schedule',
                'Choose which days of the week to post (Mon–Sun)',
                'Set one or more posting times per day (e.g. 9:00 AM, 12:00 PM, 5:00 PM)',
                'Toggle Auto-Publish ON to have approved posts push to Buffer automatically',
                'Toggle OFF to keep manual control — schedule slots are still assigned, just awaiting approval',
              ],
              tip: 'Posting 3–5x per week at consistent times drives better algorithmic reach than irregular high-volume publishing.',
            })}

            ${_guideCard({
              icon: 'image',
              color: '#8b5cf6',
              title: 'AI Images & Graphics',
              section: 'generate',
              steps: [
                'Generate posts with format "Image" to create AI-generated photos',
                'Format "Graphic" produces styled social graphics with visual impact',
                'In queue, use the media picker to add images to text posts at any time',
                'Regenerate any image that doesn\'t look right with the Regenerate button',
                'Upload your own images to override AI generation on any post',
                'Set your Image Style in Settings to guide the visual aesthetic',
              ],
              tip: 'Describe your image style in Settings as specifically as possible — e.g. "Clean flat design, warm tones, minimal text overlays, brand orange accents."',
            })}

            ${_guideCard({
              icon: 'hub',
              color: '#06b6d4',
              title: 'Buffer Integration',
              section: 'settings',
              steps: [
                'Go to Settings → Buffer & Publishing',
                'Get your Buffer Access Token from buffer.com/app/account/apps',
                'Paste the token and click Connect — your channels load automatically',
                'Select which social channels to post to (LinkedIn, Twitter, Instagram, etc.)',
                'Each post can be targeted to specific channels individually in the queue',
              ],
              tip: 'Buffer\'s free plan supports 3 channels. Pro supports more. The app works with any Buffer plan.',
            })}

          </div>
        </div>

        <!-- Tips & shortcuts -->
        <div class="help-section">
          <div class="help-section-header">
            <span class="material-symbols-rounded">tips_and_updates</span>
            <div>
              <div class="help-section-title">Tips & keyboard shortcuts</div>
              <div class="help-section-sub">Work faster with these</div>
            </div>
          </div>
          <div class="help-tips-grid">
            <div class="help-tip-row">
              <div class="help-kbd-group">
                <kbd>⌘</kbd><kbd>Enter</kbd>
              </div>
              <span>Save while editing a post</span>
            </div>
            <div class="help-tip-row">
              <div class="help-kbd-group">
                <kbd>Esc</kbd>
              </div>
              <span>Close any modal or dialog</span>
            </div>
            <div class="help-tip-row">
              <span class="material-symbols-rounded" style="font-size:16px;color:var(--md-primary)">refresh</span>
              <span>↻ on any queue card regenerates the post content in-place</span>
            </div>
            <div class="help-tip-row">
              <span class="material-symbols-rounded" style="font-size:16px;color:var(--md-primary)">bolt</span>
              <span>⚡ Now on an approved post publishes immediately to Buffer</span>
            </div>
            <div class="help-tip-row">
              <span class="material-symbols-rounded" style="font-size:16px;color:var(--md-primary)">check_box</span>
              <span>Select All to bulk-approve or bulk-push multiple posts at once</span>
            </div>
            <div class="help-tip-row">
              <span class="material-symbols-rounded" style="font-size:16px;color:var(--md-primary)">smart_toy</span>
              <span>The agent status pill in the sidebar shows live running state — click to go to Generate</span>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="help-footer">
          <label class="help-startup-toggle" id="help-startup-label">
            <div class="toggle-switch" id="help-startup-switch" onclick="Help.toggleStartup(this)">
              <div class="toggle-thumb"></div>
            </div>
            <span>Show this guide on startup</span>
          </label>
          <button class="btn btn-tonal" onclick="App.navigate('generate')">
            <span class="material-symbols-rounded">arrow_forward</span>Start using v3
          </button>
        </div>

      </div>
    `;

    // Load checklist + set startup toggle state asynchronously
    _loadChecklist();
    _initStartupToggle();
  }

  // ── Setup checklist ───────────────────────────────────────────────────────────

  async function _loadChecklist() {
    if (!_ws) return;
    const el = document.getElementById('help-checklist');
    if (!el) return;

    try {
      const [aiConfig, bufferOk, library, apConfig, wsData] = await Promise.all([
        api.settingsGetAiConfig(_ws.id).catch(() => null),
        api.bufferIsConnected(_ws.id).catch(() => false),
        api.libraryList(_ws.id).catch(() => []),
        api.autoPublishGet(_ws.id).catch(() => null),
        api.workspacesGet(_ws.id).catch(() => null),
      ]);

      const hasAiKey    = !!(aiConfig?.claudeKey || aiConfig?.openaiKey || aiConfig?.geminiKey);
      const hasBuffer   = !!bufferOk;
      const hasBrandVoice = !!(wsData?.brand_voice && wsData.brand_voice.trim().length > 20);
      const hasLibrary  = (library?.filter(i => i.active)?.length || 0) >= 1;
      const hasSchedule = !!(apConfig?.days?.length && apConfig?.times?.length);
      const autoOn      = hasSchedule && apConfig?.enabled === true;

      const items = [
        {
          done: hasAiKey,
          icon: 'key',
          label: 'Add an AI API key',
          desc: hasAiKey ? 'AI key configured ✓' : 'Required to generate any content — Claude, OpenAI, or Gemini',
          action: "App.navigate('settings')",
          actionLabel: 'Go to Settings',
        },
        {
          done: hasBuffer,
          icon: 'hub',
          label: 'Connect Buffer',
          desc: hasBuffer ? 'Buffer connected ✓' : 'Required to push posts to your social channels',
          action: "App.navigate('settings')",
          actionLabel: 'Connect now',
        },
        {
          done: hasBrandVoice,
          icon: 'record_voice_over',
          label: 'Write your brand voice',
          desc: hasBrandVoice ? 'Brand voice saved ✓' : 'Tell the AI how you write — tone, audience, values',
          action: "App.navigate('settings')",
          actionLabel: 'Open Settings',
        },
        {
          done: hasLibrary,
          icon: 'auto_stories',
          label: 'Add content to your library',
          desc: hasLibrary ? `${library.filter(i => i.active).length} active item${library.filter(i => i.active).length !== 1 ? 's' : ''} in library ✓` : 'Add your IP so the AI references real content, not generic ideas',
          action: "App.navigate('library')",
          actionLabel: 'Open Library',
        },
        {
          done: hasSchedule,
          icon: 'calendar_month',
          label: 'Set your posting schedule',
          desc: hasSchedule ? `Schedule set: ${apConfig.days.length} days/week, ${apConfig.times.length} time${apConfig.times.length !== 1 ? 's' : ''}/day ✓` : 'Pick which days and times to publish — required for queue scheduling',
          action: "App.navigate('settings')",
          actionLabel: 'Set schedule',
        },
        {
          done: autoOn,
          icon: 'smart_toy',
          label: 'Enable Agent Mode (optional)',
          desc: autoOn ? 'Agent + auto-publish active ✓' : 'Let the AI fill your calendar autonomously on your schedule',
          action: "App.navigate('generate')",
          actionLabel: 'Enable Agent',
          optional: true,
        },
      ];

      const doneCount = items.filter(i => i.done).length;
      const total     = items.length;
      const pct       = Math.round((doneCount / total) * 100);

      el.innerHTML = `
        <div class="help-checklist-progress">
          <div class="help-checklist-progress-bar">
            <div class="help-checklist-progress-fill" style="width:${pct}%"></div>
          </div>
          <span class="help-checklist-progress-label">${doneCount} of ${total} complete</span>
        </div>
        ${items.map(item => `
          <div class="help-check-item ${item.done ? 'done' : ''}">
            <div class="help-check-icon ${item.done ? 'done' : ''}">
              <span class="material-symbols-rounded">${item.done ? 'check_circle' : item.icon}</span>
            </div>
            <div class="help-check-body">
              <div class="help-check-label">
                ${item.label}
                ${item.optional ? `<span class="help-check-optional">optional</span>` : ''}
              </div>
              <div class="help-check-desc">${item.desc}</div>
            </div>
            ${!item.done ? `
              <button class="btn btn-ghost btn-sm help-check-action" onclick="${item.action}">
                ${item.actionLabel}
                <span class="material-symbols-rounded">arrow_forward</span>
              </button>
            ` : ''}
          </div>
        `).join('')}
      `;
    } catch (_) {
      el.innerHTML = `<div class="help-checklist-loading">Could not load setup status</div>`;
    }
  }

  // ── Guide card builder ────────────────────────────────────────────────────────

  function _guideCard({ icon, color, title, section, steps, tip }) {
    return `
      <div class="help-guide-card">
        <div class="help-guide-card-header" style="--guide-color:${color}">
          <div class="help-guide-icon">
            <span class="material-symbols-rounded">${icon}</span>
          </div>
          <div class="help-guide-title">${title}</div>
          <button class="btn btn-ghost btn-sm help-guide-jump" onclick="App.navigate('${section}')">
            Open <span class="material-symbols-rounded">arrow_forward</span>
          </button>
        </div>
        <div class="help-guide-steps">
          ${steps.map((s, i) => `
            <div class="help-guide-step">
              <span class="help-guide-step-num">${i + 1}</span>
              <span>${s}</span>
            </div>
          `).join('')}
        </div>
        <div class="help-guide-tip">
          <span class="material-symbols-rounded">lightbulb</span>
          <span>${tip}</span>
        </div>
      </div>
    `;
  }

  // ── Startup logic ─────────────────────────────────────────────────────────────

  /**
   * Returns true if the guide should auto-open on this startup.
   * Two cases: (1) never been seen before, (2) user opted into "show at startup".
   * Also marks first-seen immediately so it never auto-shows again unless opted in.
   */
  async function shouldShowOnStartup() {
    try {
      const seen    = await api.settingsGet('tour_seen');
      const startup = await api.settingsGet('tour_startup'); // '1' = show every time
      if (!seen) {
        // First ever launch — mark seen now so it won't repeat unless opted in
        await api.settingsSet('tour_seen', '1').catch(() => {});
        return true;
      }
      return startup === '1';
    } catch (_) {
      return false;
    }
  }

  /** Reads saved startup pref and reflects it in the toggle switch */
  async function _initStartupToggle() {
    try {
      const startup = await api.settingsGet('tour_startup');
      const sw = document.getElementById('help-startup-switch');
      if (sw) sw.classList.toggle('on', startup === '1');
    } catch (_) {}
  }

  /** Called when user flips the "Show at startup" toggle */
  async function toggleStartup(el) {
    const isOn = !el.classList.contains('on');
    el.classList.toggle('on', isOn);
    await api.settingsSet('tour_startup', isOn ? '1' : '0').catch(() => {});
    App.toast(isOn ? 'Guide will open on every startup' : 'Guide will not open on startup', 'success', 2500);
  }

  // ── Public ───────────────────────────────────────────────────────────────────

  return { render, shouldShowOnStartup, toggleStartup };

})();
