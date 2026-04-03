/**
 * sections/queue.js — Post review, approval, and Buffer push
 * Filter tabs, bulk actions, inline editing, channel selector
 */

const Queue = (() => {

  let _ws           = null;
  let _posts        = [];
  let _channels     = [];
  let _apConfig     = { enabled: false, days: [], times: [] };
  let _filter       = 'draft';   // draft | approved | history
  let _selected     = new Set(); // selected post IDs for bulk actions
  let _lastFlushAt  = 0;         // timestamp of last successful autoPublishFlush call
  const FLUSH_COOLDOWN_MS = 90_000; // don't flush more than once per 90 seconds

  // ── Render ───────────────────────────────────────────────────────────────────

  async function render(ws) {
    _ws = ws;
    _selected.clear();

    const el = document.getElementById('section-queue');
    if (!el) return;

    el.innerHTML = `
      <div class="section-header">
        <div>
          <h1 class="section-title">Queue</h1>
          <p class="section-subtitle">Review, edit and approve posts before pushing to Buffer.</p>
        </div>
        <div id="queue-bulk-actions" style="display:flex;gap:8px;" class="hidden">
          <button class="btn btn-ghost" onclick="Queue.clearSelection()">
            <span class="material-symbols-rounded">close</span>Clear selection
          </button>
          <button class="btn btn-ghost" style="color:var(--error);" onclick="Queue.deleteSelected()">
            <span class="material-symbols-rounded">delete</span>Delete selected
          </button>
          <button class="btn btn-tonal" onclick="Queue.approveSelected()">
            <span class="material-symbols-rounded">check_circle</span>Approve selected
          </button>
          <button class="btn btn-filled" onclick="Queue.pushSelected()">
            <span class="material-symbols-rounded">send</span>Push to Buffer
          </button>
        </div>
      </div>

      <!-- Filter tabs -->
      <div class="filter-tabs" id="queue-tabs" style="display:flex;align-items:center;">
        <button class="filter-tab active" data-filter="draft"    onclick="Queue.setFilter('draft')">
          To Review
          <span class="tab-badge" id="tab-badge-draft"></span>
        </button>
        <button class="filter-tab"        data-filter="approved" onclick="Queue.setFilter('approved')">
          Publish
          <span class="tab-badge" id="tab-badge-approved"></span>
        </button>
        <button class="filter-tab"        data-filter="history"  onclick="Queue.setFilter('history')">
          History
          <span class="tab-badge" id="tab-badge-history"></span>
        </button>
        <button id="queue-select-all-btn" class="queue-select-all-btn" onclick="Queue.toggleSelectAll(this)">
          <span class="material-symbols-rounded" id="queue-select-all-icon">check_box_outline_blank</span>
          Select all
        </button>
      </div>

      <div id="queue-list" class="queue-list"></div>
    `;

    await _loadData();
  }

  const _socialServices = new Set(['linkedin','twitter','instagram','facebook','threads','tiktok','pinterest','youtube']);

  async function _loadData() {
    if (!_ws) return;
    try {
      const isConnected = await api.bufferIsConnected(_ws.id);
      if (isConnected) {
        const all = await api.bufferGetSavedChannels(_ws.id).catch(() => []);
        _channels = all.filter(ch => _socialServices.has((ch.service || '').toLowerCase()));
        _apConfig = await api.autoPublishGet(_ws.id).catch(() => ({ enabled: false, days: [], times: [] }));
      } else {
        _channels = [];
        _apConfig = { enabled: false, days: [], times: [] };
      }
    } catch (_) { _channels = []; }

    _posts = await api.postsList(_ws.id);

    if (_apConfig?.enabled && _apConfig?.days?.length && _apConfig?.times?.length) {
      // Auto-publish is ON — flush queued posts to Buffer, but respect the cooldown
      // so navigating between tabs doesn't trigger dozens of concurrent pushes.
      const now = Date.now();
      if (now - _lastFlushAt >= FLUSH_COOLDOWN_MS) {
        _lastFlushAt = now; // set before await to block rapid re-entry
        const result = await api.autoPublishFlush(_ws.id).catch(() => null);
        if (result?.pushed > 0) {
          _posts = await api.postsList(_ws.id);
          App.toast(`${result.pushed} post${result.pushed !== 1 ? 's' : ''} scheduled in Buffer`, 'success');
        }
        if (result?.failed > 0) {
          App.toast(`${result.failed} post${result.failed !== 1 ? 's' : ''} failed — check Publish tab`, 'error');
        }
      }
    } else if (_apConfig?.days?.length && _apConfig?.times?.length) {
      // Schedule exists but auto-publish OFF — just fill missing slots
      const unscheduled = _posts.filter(p => (p.status === 'draft' || p.status === 'approved') && !p.scheduled_at);
      if (unscheduled.length > 0) {
        await api.scheduleAssign(_ws.id).catch(() => {});
        _posts = await api.postsList(_ws.id);
      }
    }

    _renderList();
    _updateBadge();
  }

  function _filtered() {
    if (_filter === 'history') return _posts.filter(p => p.status === 'in_buffer' || p.status === 'published');
    return _posts.filter(p => p.status === _filter);
  }

  function _renderList() {
    const el = document.getElementById('queue-list');
    if (!el) return;

    _updateTabBadges();

    const list = _filtered();

    if (!list.length) {
      const msgs = {
        draft:    'No drafts. Generate posts to get started.',
        approved: 'No approved posts. Approve drafts to move them here.',
        history:  'Nothing published yet. Push approved posts to Buffer.',
      };
      el.innerHTML = `
        <div class="empty-state">
          <span class="material-symbols-rounded empty-state-icon">inbox</span>
          <h3 class="empty-state-title">Queue is empty</h3>
          <p class="empty-state-text">${msgs[_filter] || ''}</p>
          ${_filter === 'draft' ? `<button class="btn btn-filled" onclick="App.navigate('generate')">
            <span class="material-symbols-rounded">auto_awesome</span>Generate posts
          </button>` : ''}
        </div>
      `;
      return;
    }

    if (_filter === 'history') {
      el.innerHTML = `<div class="history-list">${list.map(post => _historyRow(post)).join('')}</div>`;
    } else {
      el.innerHTML = list.map(post => _postCard(post)).join('');
    }
  }

  function _updateTabBadges() {
    const counts = { draft: 0, approved: 0, history: 0 };
    _posts.forEach(p => {
      if (p.status === 'draft')    counts.draft++;
      else if (p.status === 'approved') counts.approved++;
      else if (p.status === 'in_buffer' || p.status === 'published') counts.history++;
    });
    ['draft','approved','history'].forEach(key => {
      const el = document.getElementById(`tab-badge-${key}`);
      if (!el) return;
      const n = counts[key];
      el.textContent = n > 99 ? '99+' : n;
      el.classList.toggle('hidden', n === 0);
    });
  }

  // ── History row (compact, read-only) ─────────────────────────────────────────

  function _historyRow(post) {
    const snippet   = (post.content || '').replace(/\s+/g, ' ').slice(0, 120);
    const hasImg    = !!post.image_path;
    const isVideo   = post.format === 'video';
    const statusLbl = post.status === 'in_buffer' ? 'In Buffer' : 'Published';
    const statusCls = post.status === 'in_buffer' ? 'status-in_buffer' : 'status-published';
    const fmtIcon   = { text:'text_fields', image:'image', graphic:'auto_awesome', video:'videocam' }[post.format] || 'text_fields';
    const dateStr   = (post.pushed_at || post.created_at)
      ? new Date(post.pushed_at || post.created_at).toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' })
      : '';

    return `
      <div class="history-row" id="queue-card-${post.id}">
        ${hasImg && !isVideo ? `
          <img class="history-thumb" src="file://${post.image_path}" alt=""
            onclick="Queue.previewImage('${post.image_path.replace(/'/g,"\\'")}')">
        ` : `
          <div class="history-thumb history-thumb-placeholder">
            <span class="material-symbols-rounded">${isVideo ? 'videocam' : fmtIcon}</span>
          </div>
        `}
        <div class="history-row-body">
          <p class="history-snippet">${App._esc(snippet)}${post.content?.length > 120 ? '…' : ''}</p>
          <div class="history-row-meta">
            <span class="status-chip ${statusCls}" style="font-size:10px;padding:2px 8px;">${statusLbl}</span>
            <span class="format-chip format-${post.format}" style="font-size:10px;padding:2px 8px;">
              <span class="material-symbols-rounded" style="font-size:11px">${fmtIcon}</span>${post.format}
            </span>
            ${dateStr ? `<span style="font-size:11px;color:var(--text3);">${dateStr}</span>` : ''}
          </div>
        </div>
        <button class="btn-icon" onclick="Queue.deletePost(${post.id})" title="Delete">
          <span class="material-symbols-rounded">delete</span>
        </button>
      </div>
    `;
  }

  // ── Post card ─────────────────────────────────────────────────────────────────

  function _postCard(post) {
    const fmtIcon = { text:'text_fields', image:'image', graphic:'auto_awesome' }[post.format] || 'text_fields';
    const isSelected = _selected.has(post.id);
    const canApprove = post.status === 'draft';
    const canPush    = post.status === 'approved';
    const canEdit    = post.status === 'draft' || post.status === 'approved';
    const inBuffer   = post.status === 'in_buffer';

    const svcIcon = { twitter:'alternate_email', linkedin:'work', facebook:'group', instagram:'photo_camera', pinterest:'push_pin' };

    // Channel chips
    let channelChips = '';
    if (_channels.length && !inBuffer) {
      channelChips = `
        <div class="post-channels-row">
          <span style="font-size:12px;color:var(--text3);margin-right:4px">Push to:</span>
          ${_channels.map(ch => {
            const target = _getTargetChannels(post);
            const active = !target || target.includes(ch.id);
            return `
              <button class="channel-chip ${active ? 'active' : ''}"
                title="${App._esc(ch.name)}"
                onclick="Queue.toggleChannel(${post.id}, '${ch.id}', this)">
                <span class="material-symbols-rounded" style="font-size:12px">${svcIcon[ch.service]||'share'}</span>
                ${App._esc(ch.name)}
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    // Image / video thumbnail
    let imageThumbnail = '';
    const isVideo        = post.format === 'video';
    const hasMedia       = !!post.image_path;
    const canRegenImage  = (post.format === 'image' || post.format === 'graphic') && canEdit;
    const canUploadMedia = canEdit;

    // ── Persistent media picker (auto-publish OFF, non-video, editable posts) ──
    // Always visible so the user can change their selection at any time.
    // Active tile = current format state of the post.
    const showPicker = !_apConfig?.enabled && canEdit && !isVideo;

    if (showPicker) {
      // Determine which tile is currently active
      const pickerActive = post.format === 'image'   ? 'image'
                         : post.format === 'graphic' ? 'graphic'
                         : (post.format === 'text' && hasMedia) ? 'upload'
                         : 'none';

      const tiles = [
        { type: 'none',    icon: 'text_fields',       label: 'No media',    sub: 'Text only'      },
        { type: 'image',   icon: 'add_photo_alternate',label: 'AI Image',   sub: 'Generate photo' },
        { type: 'graphic', icon: 'auto_awesome',       label: 'AI Graphic', sub: 'Styled visual'  },
        { type: 'upload',  icon: 'upload',             label: 'Upload own', sub: 'From your files' },
      ];

      imageThumbnail += `
        <div class="media-picker">
          <div class="media-picker-label">Media type</div>
          <div class="media-picker-grid">
            ${tiles.map(t => `
              <button class="media-picker-tile ${pickerActive === t.type ? 'active' : ''}"
                onclick="Queue.pickMedia(${post.id},'${t.type}')">
                <span class="material-symbols-rounded">${t.icon}</span>
                <span class="media-picker-tile-label">${t.label}</span>
                <span class="media-picker-tile-sub">${t.sub}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    }

    // ── Thumbnail / no-image content ─────────────────────────────────────────
    if (hasMedia && isVideo) {
      const vname = (post.image_path || '').split('/').pop();
      imageThumbnail += `
        <div class="post-card-thumb-wrap" style="display:flex;align-items:center;gap:10px;padding:8px 0;">
          <span class="material-symbols-rounded" style="font-size:28px;color:var(--primary)">videocam</span>
          <span style="font-size:13px;color:var(--text2);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${App._esc(vname)}</span>
          ${canEdit ? `
            <button class="btn btn-ghost btn-sm" onclick="Queue.uploadMedia(${post.id},'video')">
              <span class="material-symbols-rounded">upload</span>Replace
            </button>` : ''}
        </div>
      `;
    } else if (hasMedia) {
      const escapedPath = post.image_path.replace(/'/g, "\\'");
      imageThumbnail += `
        <div class="post-card-thumb-wrap" style="position:relative;">
          <img class="post-card-thumb" src="file://${post.image_path}" alt=""
            onclick="Queue.previewImage('${escapedPath}')" style="cursor:zoom-in;">
        </div>
        <div class="img-action-bar">
          <button class="img-action-btn" onclick="Queue.previewImage('${escapedPath}')">
            <span class="material-symbols-rounded">zoom_in</span>Enlarge
          </button>
          ${canRegenImage ? `
          <button class="img-action-btn" onclick="Queue.regenImage(${post.id})" id="img-regen-btn-${post.id}">
            <span class="material-symbols-rounded">refresh</span>Regenerate
          </button>` : ''}
          ${canEdit ? `
          <button class="img-action-btn" onclick="Queue.uploadMedia(${post.id},'image')">
            <span class="material-symbols-rounded">upload</span>Replace
          </button>` : ''}
        </div>
      `;
    } else if (!showPicker && (canRegenImage || canUploadMedia)) {
      // Fallback: auto-publish ON or video — old-style buttons
      imageThumbnail += `
        <div class="post-card-no-image">
          ${canRegenImage ? `
            <button class="btn btn-ghost btn-sm" onclick="Queue.regenImage(${post.id})">
              <span class="material-symbols-rounded">add_photo_alternate</span>Generate image
            </button>` : ''}
          ${canUploadMedia && !isVideo ? `
            <button class="btn btn-ghost btn-sm" onclick="Queue.uploadMedia(${post.id},'image')">
              <span class="material-symbols-rounded">upload</span>Upload image
            </button>` : ''}
          ${isVideo ? `
            <button class="btn btn-ghost btn-sm" onclick="Queue.regenVideo(${post.id})">
              <span class="material-symbols-rounded">slow_motion_video</span>Generate video
            </button>
            <button class="btn btn-ghost btn-sm" onclick="Queue.uploadMedia(${post.id},'video')">
              <span class="material-symbols-rounded">upload</span>Upload video
            </button>` : ''}
        </div>
      `;
    }

    return `
      <div class="post-card ${isSelected ? 'selected' : ''}" id="queue-card-${post.id}">
        <div class="post-card-header">
          <label class="post-select-cb" title="Select">
            <input type="checkbox" ${isSelected ? 'checked' : ''}
              onchange="Queue.toggleSelect(${post.id}, this.checked)">
          </label>
          <span class="format-chip format-${post.format}">
            <span class="material-symbols-rounded">${fmtIcon}</span>${post.format}
          </span>
          <span class="status-chip status-${post.status}">${_statusLabel(post.status)}</span>
          <div style="margin-left:auto;display:flex;gap:6px;align-items:center;">
            ${canEdit ? `
              <button class="btn-icon" onclick="Queue.openEdit(${post.id})" title="Edit">
                <span class="material-symbols-rounded">edit</span>
              </button>
              <button class="btn-icon" id="regen-post-btn-${post.id}" onclick="Queue.regenPost(${post.id})" title="Regenerate post content">
                <span class="material-symbols-rounded">refresh</span>
              </button>
            ` : ''}
            <button class="btn-icon" onclick="Queue.deletePost(${post.id})" title="Delete">
              <span class="material-symbols-rounded">delete</span>
            </button>
            ${canApprove ? `
              <button class="btn btn-tonal btn-sm" onclick="Queue.approvePost(${post.id})">
                <span class="material-symbols-rounded">check</span>Approve
              </button>
            ` : ''}
            ${canPush ? `
              <button class="btn btn-tonal btn-sm" onclick="Queue.publishNow(${post.id})" title="Publish immediately to Buffer">
                <span class="material-symbols-rounded">bolt</span>Now
              </button>
              <button class="btn btn-filled btn-sm" onclick="Queue.pushPost(${post.id})">
                <span class="material-symbols-rounded">send</span>Push to Buffer
              </button>
            ` : ''}
            ${inBuffer ? `
              <span style="font-size:12px;color:var(--text3);display:flex;align-items:center;gap:4px;">
                <span class="material-symbols-rounded" style="font-size:14px;color:var(--secondary)">check_circle</span>
                In Buffer
              </span>
            ` : ''}
          </div>
        </div>

        ${imageThumbnail}
        <div class="post-card-content" id="qc-content-${post.id}">${App._esc(post.content || '')}</div>

        ${post.topic ? `
          <div class="post-card-meta">
            <span class="material-symbols-rounded" style="font-size:14px">label</span>
            <span>${App._esc(post.topic)}</span>
          </div>
        ` : ''}

        ${_slotBadge(post)}

        ${channelChips}
      </div>
    `;
  }

  // ── Card footer: schedule + media status ─────────────────────────────────────

  function _cardFooter(post) {
    const parts = [];

    // Schedule slot
    if (post.scheduled_at) {
      const d   = new Date(post.scheduled_at);
      const now = new Date();
      const isPast = d < now;
      const isToday = d.toDateString() === now.toDateString();
      const isTomorrow = (() => {
        const t = new Date(now); t.setDate(t.getDate() + 1);
        return d.toDateString() === t.toDateString();
      })();
      const timeStr = d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' });
      const dateStr = isToday ? 'Today' : isTomorrow ? 'Tomorrow'
        : d.toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' });

      if (isPast) {
        parts.push(`
          <div class="card-footer-slot slot-overdue">
            <span class="material-symbols-rounded">warning</span>
            <span>Overdue: <strong>${dateStr} at ${timeStr}</strong></span>
          </div>`);
      } else {
        parts.push(`
          <div class="card-footer-slot">
            <span class="material-symbols-rounded">event</span>
            <span>Scheduled: <strong>${dateStr} at ${timeStr}</strong></span>
          </div>`);
      }
    }

    // Media needed warning (image/graphic format with prompt but no image)
    const needsMedia = (post.format === 'image' || post.format === 'graphic')
      && post.image_prompt && !post.image_path
      && (post.status === 'draft' || post.status === 'approved');
    if (needsMedia) {
      parts.push(`
        <div class="card-footer-media-warn">
          <span class="material-symbols-rounded">image_not_supported</span>
          <span>No image yet</span>
        </div>`);
    }

    if (!parts.length) return '';
    return `<div class="card-footer">${parts.join('')}</div>`;
  }

  // Keep _slotBadge as alias for history rows (compact)
  function _slotBadge(post) { return _cardFooter(post); }

  function _getTargetChannels(post) {
    if (!post.target_channels) return null;
    try { return JSON.parse(post.target_channels); } catch (_) { return null; }
  }

  function _statusLabel(status) {
    return { draft:'Draft', approved:'Approved', in_buffer:'In Buffer', published:'Published' }[status] || status;
  }

  // ── Filter tabs ──────────────────────────────────────────────────────────────

  function setFilter(f) {
    _filter = f;
    _selected.clear();
    _updateBulkBar();
    document.querySelectorAll('#queue-tabs .filter-tab').forEach(el => {
      el.classList.toggle('active', el.dataset.filter === f);
    });
    _renderList();
  }

  // ── Selection ─────────────────────────────────────────────────────────────────

  function toggleSelect(id, checked) {
    if (checked) _selected.add(id);
    else _selected.delete(id);
    const card = document.getElementById(`queue-card-${id}`);
    if (card) card.classList.toggle('selected', checked);
    _updateBulkBar();
  }

  function clearSelection() {
    _selected.clear();
    _updateBulkBar();
    document.querySelectorAll('.post-select-cb input').forEach(cb => cb.checked = false);
    document.querySelectorAll('.post-card').forEach(c => c.classList.remove('selected'));
    const saBtn  = document.getElementById('queue-select-all-btn');
    const saIcon = document.getElementById('queue-select-all-icon');
    if (saBtn)  saBtn.classList.remove('active');
    if (saIcon) saIcon.textContent = 'check_box_outline_blank';
  }

  function toggleSelectAll(btn) {
    const icon    = document.getElementById('queue-select-all-icon');
    const allSel  = _filtered().every(p => _selected.has(p.id));
    const checked = !allSel; // toggle

    _filtered().forEach(p => {
      if (checked) _selected.add(p.id);
      else _selected.delete(p.id);
      const card = document.getElementById(`queue-card-${p.id}`);
      if (card) {
        card.classList.toggle('selected', checked);
        const cb = card.querySelector('.post-select-cb input');
        if (cb) cb.checked = checked;
      }
    });

    if (icon) icon.textContent = checked ? 'check_box' : 'check_box_outline_blank';
    if (btn)  btn.classList.toggle('active', checked);
    _updateBulkBar();
  }

  function _updateBulkBar() {
    const bar = document.getElementById('queue-bulk-actions');
    if (!bar) return;
    bar.classList.toggle('hidden', _selected.size === 0);
  }

  // ── Approve ──────────────────────────────────────────────────────────────────

  async function approvePost(id) {
    await api.postsApprove(id);
    const post = _posts.find(p => p.id === id);
    if (post) post.status = 'approved';
    _renderList();
    _updateBadge();

    // Auto-trigger image generation if the post needs media and has a prompt
    const needsMedia = post && (post.format === 'image' || post.format === 'graphic') && post.image_prompt && !post.image_path;
    if (needsMedia) {
      App.toast('Post approved — generating image…', 'info', 3000);
      try {
        await api.generateImage(id);
        const updated = await api.postsList(_ws.id);
        _posts = updated;
        _renderList();
        App.toast('Post approved ✓ Image generated', 'success');
      } catch (_) {
        App.toast('Approved — image generation failed (retry from card)', 'warning', 4000);
      }
    } else {
      App.toast('Post approved ✓');
    }
  }

  async function approveSelected() {
    const ids = [..._selected].filter(id => {
      const p = _posts.find(pp => pp.id === id);
      return p && p.status === 'draft';
    });
    if (!ids.length) { App.toast('No drafts in selection', 'warning'); return; }

    for (const id of ids) {
      await api.postsApprove(id);
      const p = _posts.find(pp => pp.id === id);
      if (p) p.status = 'approved';
    }
    clearSelection();
    _renderList();
    _updateBadge();
    App.toast(`${ids.length} post${ids.length !== 1 ? 's' : ''} approved`);
  }

  function deleteSelected() {
    const ids = [..._selected];
    if (!ids.length) return;
    const n = ids.length;
    App.showModal(`
      <div class="modal-header modal-confirm-danger">
        <span class="material-symbols-rounded modal-icon">delete_forever</span>
        <h2 class="modal-title">Delete ${n} post${n !== 1 ? 's' : ''}?</h2>
        <p class="modal-subtitle">
          You're about to permanently delete <strong>${n} post${n !== 1 ? 's' : ''}</strong>.
          This action cannot be undone and the content will be lost.
        </p>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" style="background:var(--error);border-color:var(--error);"
          onclick="Queue._confirmDeleteSelected()">
          <span class="material-symbols-rounded">delete</span>Delete ${n} post${n !== 1 ? 's' : ''}
        </button>
      </div>
    `);
  }

  async function _confirmDeleteSelected() {
    const ids = [..._selected];
    for (const id of ids) {
      await api.postsDelete(id);
    }
    _posts = _posts.filter(p => !ids.includes(p.id));
    App.closeModal();
    clearSelection();
    _renderList();
    _updateBadge();
    App.toast(`${ids.length} post${ids.length !== 1 ? 's' : ''} deleted`);
  }

  // ── Push to Buffer ────────────────────────────────────────────────────────────

  function pushPost(id) { _showPushModal([id]); }

  async function publishNow(id) {
    const post = _posts.find(p => p.id === id);
    if (!post) return;
    App.toast('Publishing now…', 'info', 3000);
    try {
      await api.postsPushToBuffer([id], { mode: 'shareNow' });
      post.status = 'in_buffer';
      _renderList();
      _updateBadge();
      App.toast('Published to Buffer ✓', 'success');
    } catch (err) {
      App.toast(`Publish failed: ${err?.message || err}`, 'error');
    }
  }

  function pushSelected() {
    const ids = [..._selected].filter(id => {
      const p = _posts.find(pp => pp.id === id);
      return p && p.status === 'approved';
    });
    if (!ids.length) { App.toast('Select approved posts to push', 'warning'); return; }
    _showPushModal(ids);
  }

  function _showPushModal(ids) {
    const isBulk    = ids.length > 1;
    const postLabel = isBulk ? `${ids.length} posts` : 'this post';

    // Compute next scheduled slot if a schedule is configured
    const hasSchedule = _apConfig?.days?.length && _apConfig?.times?.length;
    let nextSlotLabel = '';
    if (hasSchedule) {
      const slot = _computeNextSlot(_apConfig, new Date());
      if (slot) {
        const d = new Date(slot);
        nextSlotLabel = d.toLocaleString('en-US', { weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit' });
      }
    }

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    const defaultDate = tomorrow.toISOString().slice(0, 10);

    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Push to Buffer</h2>
        <p class="modal-subtitle">How do you want to send ${postLabel}?</p>
      </div>

      <div class="push-mode-grid" style="grid-template-columns:repeat(2,1fr);">
        <label class="push-mode-card active" onclick="Queue._selectMode(this,'shareNow')">
          <input type="radio" name="push-mode" value="shareNow" checked style="display:none">
          <span class="material-symbols-rounded push-mode-icon">bolt</span>
          <div class="push-mode-label">Publish Now</div>
          <div class="push-mode-sub">Goes live immediately</div>
        </label>
        <label class="push-mode-card" onclick="Queue._selectMode(this,'customScheduled')">
          <input type="radio" name="push-mode" value="customScheduled" style="display:none">
          <span class="material-symbols-rounded push-mode-icon">schedule</span>
          <div class="push-mode-label">Schedule</div>
          <div class="push-mode-sub">Pick exact date & time</div>
        </label>
      </div>

      <div id="push-schedule-picker" style="display:none;margin-top:16px;">
        ${hasSchedule && nextSlotLabel ? `
          <button class="btn btn-tonal btn-sm" style="margin-bottom:12px;width:100%;"
            onclick="Queue._useNextSlot()">
            <span class="material-symbols-rounded">event</span>
            Use next scheduled slot — ${nextSlotLabel}
          </button>
        ` : ''}
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <div class="form-group" style="margin:0;flex:1;min-width:130px;">
            <label class="form-label">Date</label>
            <input type="date" class="form-input" id="push-date" value="${defaultDate}"
              min="${new Date().toISOString().slice(0,10)}">
          </div>
          <div class="form-group" style="margin:0;flex:1;min-width:110px;">
            <label class="form-label">Time</label>
            <input type="time" class="form-input" id="push-time" value="09:00">
          </div>
        </div>
        ${isBulk ? `
          <div class="form-group" style="margin-top:12px;margin-bottom:0;">
            <label class="form-label">Space posts apart</label>
            <select class="form-input" id="push-spacing">
              <option value="0">Same time</option>
              <option value="60">1 hour apart</option>
              <option value="120" selected>2 hours apart</option>
              <option value="240">4 hours apart</option>
              <option value="1440">1 day apart</option>
            </select>
          </div>
        ` : ''}
      </div>

      <div class="modal-actions" style="margin-top:20px;">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" id="push-confirm-btn"
          onclick="Queue._executePush(${JSON.stringify(ids)})">
          <span class="material-symbols-rounded">send</span>Publish Now
        </button>
      </div>
    `);
  }

  function _computeNextSlot(schedule, afterDate) {
    const DAY = ['sun','mon','tue','wed','thu','fri','sat'];
    const days  = schedule.days?.length  ? schedule.days  : ['mon','tue','wed','thu','fri'];
    const times = schedule.times?.length ? [...schedule.times].sort() : ['09:00'];
    const d = new Date(afterDate);
    for (let attempt = 0; attempt < 30; attempt++) {
      const dayName = DAY[d.getDay()];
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
    return null;
  }

  function _useNextSlot() {
    const slot = _computeNextSlot(_apConfig, new Date());
    if (!slot) return;
    const d = new Date(slot);
    const dateVal = d.toISOString().slice(0, 10);
    const timeVal = `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    const dateEl = document.getElementById('push-date');
    const timeEl = document.getElementById('push-time');
    if (dateEl) dateEl.value = dateVal;
    if (timeEl) timeEl.value = timeVal;
  }

  function _selectMode(card, mode) {
    document.querySelectorAll('.push-mode-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    card.querySelector('input[type=radio]').checked = true;

    const picker = document.getElementById('push-schedule-picker');
    if (picker) picker.style.display = mode === 'customScheduled' ? '' : 'none';

    const btn = document.getElementById('push-confirm-btn');
    if (btn) {
      btn.innerHTML = mode === 'customScheduled'
        ? `<span class="material-symbols-rounded">schedule</span>Schedule`
        : `<span class="material-symbols-rounded">send</span>Publish Now`;
    }
  }

  async function _executePush(ids) {
    const modeEl = document.querySelector('input[name="push-mode"]:checked');
    const mode   = modeEl?.value || 'shareNow';
    let dueAt    = null;
    const spacingMin = parseInt(document.getElementById('push-spacing')?.value || '0', 10);

    if (mode === 'customScheduled') {
      const date = document.getElementById('push-date')?.value;
      const time = document.getElementById('push-time')?.value || '09:00';
      if (!date) { App.toast('Please pick a date', 'error'); return; }
      dueAt = new Date(`${date}T${time}`).toISOString();
      if (new Date(dueAt) <= new Date()) { App.toast('Scheduled time must be in the future', 'error'); return; }
    }

    App.closeModal();

    const modeLabel = { shareNow:'Publishing…', addToQueue:'Adding to Buffer queue…', customScheduled:'Scheduling…' }[mode];
    App.toast(modeLabel, 'info', 3000);

    let succeeded = 0, failed = 0;
    const errors  = [];

    for (let i = 0; i < ids.length; i++) {
      const id   = ids[i];
      const post = _posts.find(p => p.id === id);
      if (!post) continue;

      let postDueAt = dueAt;
      if (dueAt && spacingMin > 0 && i > 0) {
        postDueAt = new Date(new Date(dueAt).getTime() + i * spacingMin * 60000).toISOString();
      }

      try {
        const results = await api.postsPushToBuffer([id], { mode, dueAt: postDueAt });
        const r = Array.isArray(results) ? results[0] : null;
        if (r && !r.ok) {
          failed++;
          errors.push(r.error);
        } else {
          succeeded++;
          if (r?.warning) App.toast(r.warning, 'warning', 6000);
          if (post) post.status = 'in_buffer';
        }
      } catch (err) {
        failed++;
        errors.push(err.message.replace(/^Error invoking remote method '[^']+': /, ''));
      }
    }

    _renderList();
    _updateBadge();
    clearSelection();

    const doneLabel = {
      shareNow:        `Published to Buffer ✓`,
      addToQueue:      `Added to Buffer queue ✓`,
      customScheduled: `Scheduled in Buffer ✓`,
    }[mode] || 'Pushed ✓';

    if (failed === 0) {
      App.toast(`${doneLabel} (${succeeded} post${succeeded !== 1 ? 's' : ''})`, 'success');
    } else if (succeeded > 0) {
      App.toast(`${succeeded} sent, ${failed} failed: ${errors[0]}`, 'warning', 8000);
    } else {
      App.toast(`Push failed: ${errors[0]}`, 'error', 8000);
    }
  }

  // ── Edit ─────────────────────────────────────────────────────────────────────

  function openEdit(id) {
    const post = _posts.find(p => p.id === id);
    if (!post) return;

    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Edit post</h2>
        <p class="modal-subtitle">Make changes to the content below. Use Cmd+Enter to save.</p>
      </div>
      <div class="form-group">
        <label class="form-label">Content</label>
        <textarea class="form-input edit-post-textarea" id="edit-content"
          onkeydown="if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){Queue.saveEdit(${id});}"
        >${App._esc(post.content || '')}</textarea>
      </div>
      ${post.image_prompt ? `
        <div class="form-group">
          <label class="form-label">Image prompt</label>
          <input class="form-input" id="edit-img-prompt" value="${App._esc(post.image_prompt || '')}" style="font-size:13px;">
        </div>
      ` : ''}
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" onclick="Queue.saveEdit(${id})">
          <span class="material-symbols-rounded">save</span>Save
        </button>
      </div>
    `, { size: 'wide' });
  }

  async function saveEdit(id) {
    const content     = document.getElementById('edit-content')?.value.trim();
    const imagePrompt = document.getElementById('edit-img-prompt')?.value.trim();
    if (!content) { App.toast('Content cannot be empty', 'error'); return; }

    const updates = { content };
    if (imagePrompt !== undefined) updates.image_prompt = imagePrompt;

    await api.postsUpdate(id, updates);
    const post = _posts.find(p => p.id === id);
    if (post) Object.assign(post, updates);
    App.closeModal();
    App.toast('Post updated');
    _renderList();
  }

  // ── Delete ────────────────────────────────────────────────────────────────────

  function deletePost(id) {
    const post    = _posts.find(p => p.id === id);
    const snippet = post ? (post.content || '').replace(/\s+/g,' ').slice(0, 80) : '';
    App.showModal(`
      <div class="modal-header modal-confirm-danger">
        <span class="material-symbols-rounded modal-icon">delete_forever</span>
        <h2 class="modal-title">Delete this post?</h2>
        <p class="modal-subtitle">
          This post will be <strong>permanently deleted</strong> and cannot be recovered.
          ${snippet ? `<br><br><em style="color:var(--text2);font-size:12px;">"${App._esc(snippet)}${snippet.length === 80 ? '…' : ''}"</em>` : ''}
        </p>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" style="background:var(--error);border-color:var(--error);"
          onclick="Queue._confirmDelete(${id})">
          <span class="material-symbols-rounded">delete</span>Delete post
        </button>
      </div>
    `);
  }

  async function _confirmDelete(id) {
    await api.postsDelete(id);
    _posts = _posts.filter(p => p.id !== id);
    App.closeModal();
    _renderList();
    _updateBadge();
  }

  // ── Image preview / regen ────────────────────────────────────────────────────

  function previewImage(path) {
    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Image preview</h2>
        <p class="modal-subtitle">Click outside or press Esc to close.</p>
      </div>
      <div style="text-align:center;padding:0 0 4px;">
        <img src="file://${path}"
          style="max-width:100%;max-height:60vh;border-radius:var(--radius-lg);display:block;margin:0 auto;box-shadow:var(--shadow-2);">
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Close</button>
      </div>
    `);
  }

  async function regenVideo(id) {
    const post = _posts.find(p => p.id === id);
    if (!post) return;

    // Show inline progress on the card
    const _showProgress = (msg) => {
      const el = document.getElementById(`queue-vid-progress-${id}`);
      if (el) el.textContent = msg;
    };
    const _showGenerating = () => {
      const noImg = document.querySelector(`#queue-card-${id} .post-card-no-image`);
      if (noImg) noImg.innerHTML = `
        <div class="spinner" style="width:14px;height:14px;border-width:2px;flex-shrink:0"></div>
        <span style="font-size:13px;color:var(--text2)" id="queue-vid-progress-${id}">Starting Veo 3…</span>
      `;
    };

    _showGenerating();

    const onProgress = (data) => { if (data.postId === id) _showProgress(data.msg); };
    const onDone = (data) => {
      if (data.postId !== id) return;
      _cleanup();
      const p = _posts.find(pp => pp.id === id);
      if (p) p.image_path = data.videoPath;
      _renderList();
      App.toast('Video generated ✓', 'success');
    };
    const onErr = (data) => {
      if (data.postId !== id) return;
      _cleanup();
      _showVideoError(id, data.error);
    };
    const _cleanup = () => {
      api.off('generate:videoProgress', onProgress);
      api.off('generate:videoDone',     onDone);
      api.off('generate:videoError',    onErr);
    };

    api.on('generate:videoProgress', onProgress);
    api.on('generate:videoDone',     onDone);
    api.on('generate:videoError',    onErr);

    try {
      await api.generateVideo(id);
    } catch (err) {
      _cleanup();
      _showVideoError(id, err.message);
    }
  }

  function _showVideoError(id, errMsg) {
    const isAccessError = /veo|model|access|403|404|not.*found|enable/i.test(errMsg);
    _renderList(); // reset card first

    const noImg = document.querySelector(`#queue-card-${id} .post-card-no-image`);
    if (noImg) {
      noImg.innerHTML = isAccessError ? `
        <div style="display:flex;flex-direction:column;gap:8px;padding:4px 0;width:100%;">
          <div style="display:flex;align-items:center;gap:6px;color:var(--error);font-size:13px;">
            <span class="material-symbols-rounded" style="font-size:16px">error</span>
            Veo not enabled on this Google API key
          </div>
          <div style="font-size:12px;color:var(--text3);line-height:1.5;">
            Veo requires <strong>Gemini API billing</strong> and Veo access enabled in Google AI Studio or Vertex AI.
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:2px;">
            <button class="btn btn-ghost btn-sm" onclick="Queue.regenImage(${id})">
              <span class="material-symbols-rounded">image</span>Generate image instead
            </button>
            <button class="btn btn-ghost btn-sm" onclick="Queue.uploadMedia(${id},'video')">
              <span class="material-symbols-rounded">upload</span>Upload video
            </button>
          </div>
        </div>
      ` : `
        <div style="display:flex;flex-direction:column;gap:6px;width:100%;">
          <div style="color:var(--error);font-size:12px;">${App._esc(errMsg.substring(0, 120))}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-ghost btn-sm" onclick="Queue.regenVideo(${id})">
              <span class="material-symbols-rounded">refresh</span>Retry
            </button>
            <button class="btn btn-ghost btn-sm" onclick="Queue.uploadMedia(${id},'video')">
              <span class="material-symbols-rounded">upload</span>Upload video
            </button>
          </div>
        </div>
      `;
    }
  }

  async function uploadMedia(id, type) {
    try {
      const isVideo = type === 'video';
      const filters = isVideo
        ? [{ name: 'Videos', extensions: ['mp4','mov','avi','webm','mkv'] }]
        : [{ name: 'Images', extensions: ['jpg','jpeg','png','gif','webp'] }];
      const filePath = await api.openMediaDialog(type);
      if (!filePath) return;
      const updates = { image_path: filePath };
      if (isVideo) updates.format = 'video';
      await api.postsUpdate(id, updates);
      const post = _posts.find(p => p.id === id);
      if (post) Object.assign(post, updates);
      _renderList();
      App.toast(isVideo ? 'Video attached ✓' : 'Image updated ✓', 'success');
    } catch (err) {
      App.toast(`Upload failed: ${err.message}`, 'error');
    }
  }

  async function regenImage(id) {
    const post = _posts.find(p => p.id === id);
    if (!post) return;

    // Show inline loading on the card
    const noImg = document.querySelector(`#queue-card-${id} .post-card-no-image`);
    const thumb = document.querySelector(`#queue-card-${id} .post-thumb-regen`);
    if (noImg) noImg.innerHTML = `
      <div class="spinner" style="width:14px;height:14px;border-width:2px;flex-shrink:0;"></div>
      <span style="font-size:13px;color:var(--text2);">Generating image…</span>
    `;
    if (thumb) { thumb.disabled = true; thumb.innerHTML = `<div class="spinner" style="width:14px;height:14px;border-width:2px;"></div>`; }

    try {
      await api.generateImage(id);
      // Wait for imageDone event which updates DB; then refresh list
      const updated = await api.postsList(_ws.id);
      _posts = updated;
      _renderList();
      App.toast('Image generated ✓', 'success');
    } catch (err) {
      // Strip Electron's IPC wrapper from the message
      const clean = (err.message || '').replace(/^Error invoking remote method '[^']+': /, '');
      const isRate = /429|quota|rate.?limit|resource.?exhaust/i.test(clean);

      _renderList(); // reset the card
      const noImgReset = document.querySelector(`#queue-card-${id} .post-card-no-image`);
      if (noImgReset) {
        noImgReset.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:6px;width:100%;">
            <div style="color:var(--error);font-size:12px;">
              ${isRate ? '⚠ Rate limited — wait a moment and try again' : App._esc(clean.substring(0, 120))}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-ghost btn-sm" onclick="Queue.regenImage(${id})">
                <span class="material-symbols-rounded">refresh</span>Retry
              </button>
              <button class="btn btn-ghost btn-sm" onclick="Queue.uploadMedia(${id},'image')">
                <span class="material-symbols-rounded">upload</span>Upload image
              </button>
            </div>
          </div>`;
      }
    }
  }

  // ── Regenerate post content ───────────────────────────────────────────────────

  async function regenPost(id) {
    const post = _posts.find(p => p.id === id);
    if (!post) return;

    // Show spinner on the refresh button
    const btn = document.getElementById(`regen-post-btn-${id}`);
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<div class="spinner" style="width:14px;height:14px;border-width:2px;"></div>`;
    }

    // Also show regenerating state in the content area
    const contentEl = document.getElementById(`qc-content-${id}`);
    if (contentEl) {
      contentEl.style.opacity = '0.4';
      contentEl.style.pointerEvents = 'none';
    }

    App.toast('Regenerating post…', 'info', 3000);

    try {
      const updated = await api.postsRegenerate(id);
      Object.assign(post, updated);
      // Also clear from noMedia set so picker can show again if format changed
      _noMediaPosts.delete(id);
      _renderList();
      App.toast('Post regenerated ✓', 'success');
    } catch (err) {
      const clean = (err.message || '').replace(/^Error invoking remote method '[^']+': /, '');
      App.toast(`Regeneration failed: ${clean.substring(0, 80)}`, 'error', 6000);
      // Restore button
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<span class="material-symbols-rounded">refresh</span>`;
      }
      if (contentEl) {
        contentEl.style.opacity = '';
        contentEl.style.pointerEvents = '';
      }
    }
  }

  // ── Media picker (shown on text posts when auto-publish is OFF) ──────────────

  async function pickMedia(id, type) {
    const post = _posts.find(p => p.id === id);
    if (!post) return;

    // Determine what's currently active so we can detect same-tile taps
    const currentActive = post.format === 'image'   ? 'image'
                        : post.format === 'graphic' ? 'graphic'
                        : (post.format === 'text' && post.image_path) ? 'upload'
                        : 'none';

    if (type === currentActive) return; // already selected — no-op

    if (type === 'none') {
      // Clear any existing media and reset to plain text
      await api.postsUpdate(id, { format: 'text', image_path: null, image_prompt: null });
      Object.assign(post, { format: 'text', image_path: null, image_prompt: null });
      _renderList();
      return;
    }

    if (type === 'upload') {
      // If switching from a generated image format, reset format to text first
      if (post.format !== 'text') {
        await api.postsUpdate(id, { format: 'text', image_path: null, image_prompt: null });
        Object.assign(post, { format: 'text', image_path: null, image_prompt: null });
        _renderList();
      }
      await uploadMedia(id, 'image');
      return;
    }

    // type = 'image' or 'graphic' — clear any existing media, set new format, generate
    await api.postsUpdate(id, { format: type, image_path: null, image_prompt: null });
    Object.assign(post, { format: type, image_path: null, image_prompt: null });
    _renderList();
    await regenImage(id);
  }

  // ── Channel toggle ────────────────────────────────────────────────────────────

  async function toggleChannel(postId, channelId, btn) {
    const post    = _posts.find(p => p.id === postId);
    if (!post) return;

    let targets = _getTargetChannels(post);
    if (!targets) targets = _channels.map(c => c.id); // all = default

    const idx = targets.indexOf(channelId);
    if (idx >= 0) {
      targets.splice(idx, 1);
      btn?.classList.remove('active');
    } else {
      targets.push(channelId);
      btn?.classList.add('active');
    }

    // If all channels selected, store null (= all)
    const finalTargets = targets.length === _channels.length ? null : targets;
    post.target_channels = finalTargets ? JSON.stringify(finalTargets) : null;
    await api.postsUpdate(postId, { target_channels: post.target_channels });
  }

  // ── Badge ─────────────────────────────────────────────────────────────────────

  function _updateBadge() {
    const badge = document.getElementById('queue-badge');
    if (!badge) return;
    // Sidebar badge = only actionable items (drafts + approved, NOT in_buffer/published)
    const count = _posts.filter(p => p.status === 'draft' || p.status === 'approved').length;
    badge.textContent = count > 99 ? '99+' : count;
    badge.classList.toggle('hidden', count === 0);
    _updateTabBadges();
  }

  /**
   * Reload posts from DB and re-render WITHOUT triggering another auto-publish flush.
   * Called by app.js when the background loop emits autoPublish:flushComplete.
   */
  async function silentReload(ws) {
    if (ws) _ws = ws;
    if (!_ws) return;
    _posts = await api.postsList(_ws.id).catch(() => _posts);
    _renderList();
    _updateBadge();
  }

  // ── Public ────────────────────────────────────────────────────────────────────

  return {
    render,
    silentReload,
    setFilter,
    toggleSelect,
    clearSelection,
    approvePost,
    approveSelected,
    pushPost,
    publishNow,
    pushSelected,
    _showPushModal,
    _computeNextSlot,
    _useNextSlot,
    _selectMode,
    _executePush,
    openEdit,
    saveEdit,
    deletePost,
    _confirmDelete,
    deleteSelected,
    _confirmDeleteSelected,
    toggleSelectAll,
    previewImage,
    regenImage,
    regenPost,
    regenVideo,
    uploadMedia,
    pickMedia,
    toggleChannel,
  };

})();
