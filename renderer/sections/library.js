/**
 * sections/library.js — Library management
 * Two tabs: Content (text/URL/file items) + Photos (image bank)
 */

const Library = (() => {

  let _ws     = null;
  let _items  = [];
  let _photos = [];
  let _tab    = 'content'; // 'content' | 'photos'

  // ── Render ───────────────────────────────────────────────────────────────────

  async function render(ws) {
    _ws = ws;
    const el = document.getElementById('section-library');
    if (!el) return;

    el.innerHTML = `
      <div class="section-header">
        <div>
          <h1 class="section-title">Library</h1>
          <p class="section-subtitle">Knowledge your AI draws from, and your photo bank for posts.</p>
        </div>
        <div id="lib-header-actions" style="display:flex;gap:8px;"></div>
      </div>

      <!-- Tab bar -->
      <div class="lib-tabs">
        <button class="lib-tab ${_tab === 'content' ? 'active' : ''}" onclick="Library.switchTab('content')">
          <span class="material-symbols-rounded">auto_stories</span>Content
          <span class="lib-tab-count" id="lib-content-count"></span>
        </button>
        <button class="lib-tab ${_tab === 'photos' ? 'active' : ''}" onclick="Library.switchTab('photos')">
          <span class="material-symbols-rounded">photo_library</span>Photos
          <span class="lib-tab-count" id="lib-photos-count"></span>
        </button>
      </div>

      <!-- Tab body -->
      <div id="lib-tab-body"></div>
    `;

    await Promise.all([_loadItems(), _loadPhotos()]);
    _renderTab();
  }

  function switchTab(tab) {
    _tab = tab;
    document.querySelectorAll('.lib-tab').forEach(b => {
      b.classList.toggle('active', b.textContent.trim().toLowerCase().startsWith(tab));
    });
    _renderTab();
  }

  function _renderTab() {
    if (_tab === 'content') {
      _renderContentActions();
      _renderList();
    } else {
      _renderPhotoActions();
      _renderPhotos();
    }
  }

  // ── Content tab ──────────────────────────────────────────────────────────────

  function _renderContentActions() {
    const el = document.getElementById('lib-header-actions');
    if (el) el.innerHTML = `
      <button class="btn btn-tonal" onclick="Library.openAddUrl()">
        <span class="material-symbols-rounded">link</span>Add URL
      </button>
      <button class="btn btn-tonal" onclick="Library.openAddFile()">
        <span class="material-symbols-rounded">upload_file</span>Import file
      </button>
      <button class="btn btn-filled" onclick="Library.openAddText()">
        <span class="material-symbols-rounded">add</span>Add text
      </button>
    `;
  }

  async function _loadItems() {
    if (!_ws) return;
    _items = await api.libraryList(_ws.id);
    const count = document.getElementById('lib-content-count');
    if (count) count.textContent = _items.length || '';
  }

  function _renderList() {
    const el = document.getElementById('lib-tab-body');
    if (!el) return;

    if (!_items.length) {
      el.innerHTML = `
        <div class="empty-state">
          <span class="material-symbols-rounded empty-state-icon">auto_stories</span>
          <h3 class="empty-state-title">Library is empty</h3>
          <p class="empty-state-text">Add articles, brand guidelines, tone docs, or any content your AI should learn from.</p>
          <button class="btn btn-filled" onclick="Library.openAddText()">
            <span class="material-symbols-rounded">add</span>Add first item
          </button>
        </div>
      `;
      return;
    }

    el.innerHTML = `<div class="library-list">${_items.map(item => _itemCard(item)).join('')}</div>`;
  }

  function _itemCard(item) {
    const typeIcon  = { text: 'article', url: 'link', file: 'description' }[item.type] || 'article';
    const preview   = (item.content || '').substring(0, 180).replace(/\n+/g, ' ');
    const wordCount = item.word_count ? `${item.word_count.toLocaleString()} words` : '';

    return `
      <div class="library-item ${item.active ? '' : 'inactive'}" id="lib-item-${item.id}">
        <div class="library-item-header">
          <span class="material-symbols-rounded" style="font-size:20px;color:var(--primary);flex-shrink:0">${typeIcon}</span>
          <div class="library-item-meta" style="flex:1;min-width:0;">
            <div class="library-item-title">${App._esc(item.title || 'Untitled')}</div>
            ${item.source_url ? `<div class="library-item-url">${App._esc(item.source_url)}</div>` : ''}
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            ${wordCount ? `<span class="chip chip-ghost">${wordCount}</span>` : ''}
            <button class="btn-icon" onclick="Library.previewItem(${item.id})" title="Preview full content">
              <span class="material-symbols-rounded">visibility</span>
            </button>
            <button class="btn-icon" onclick="Library.editItem(${item.id})" title="Edit">
              <span class="material-symbols-rounded">edit</span>
            </button>
            <label class="toggle-switch" title="${item.active ? 'Deactivate' : 'Activate'}">
              <input type="checkbox" ${item.active ? 'checked' : ''} onchange="Library.toggleItem(${item.id}, this.checked)">
              <span class="toggle-slider"></span>
            </label>
            <button class="btn-icon" onclick="Library.deleteItem(${item.id})" title="Delete">
              <span class="material-symbols-rounded">delete</span>
            </button>
          </div>
        </div>
        ${preview ? `<div class="library-item-preview">${App._esc(preview)}${item.content.length > 180 ? '…' : ''}</div>` : ''}
      </div>
    `;
  }

  // ── Content preview / edit ───────────────────────────────────────────────────

  function previewItem(id) {
    const item = _items.find(i => i.id === id);
    if (!item) return;
    const typeIcon = { text: 'article', url: 'link', file: 'description' }[item.type] || 'article';
    App.showModal(`
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="material-symbols-rounded" style="color:var(--primary)">${typeIcon}</span>
          <div>
            <h2 class="modal-title">${App._esc(item.title)}</h2>
            ${item.word_count ? `<p class="modal-subtitle">${item.word_count.toLocaleString()} words</p>` : ''}
          </div>
        </div>
      </div>
      <div class="lib-preview-body">${App._esc(item.content || '(empty)')}</div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Close</button>
        <button class="btn btn-tonal" onclick="App.closeModal(); Library.editItem(${id})">
          <span class="material-symbols-rounded">edit</span>Edit
        </button>
      </div>
    `);
  }

  function editItem(id) {
    const item = _items.find(i => i.id === id);
    if (!item) return;
    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Edit item</h2>
      </div>
      <div class="form-group">
        <label class="form-label">Title</label>
        <input class="form-input" id="lib-edit-title" value="${App._esc(item.title)}" maxlength="120">
      </div>
      <div class="form-group">
        <label class="form-label">Content</label>
        <textarea class="form-input" id="lib-edit-content" rows="10"
          style="resize:vertical;min-height:200px;font-size:13px;line-height:1.6;">${App._esc(item.content || '')}</textarea>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" onclick="Library._saveEdit(${id})">
          <span class="material-symbols-rounded">save</span>Save
        </button>
      </div>
    `);
  }

  async function _saveEdit(id) {
    const title   = document.getElementById('lib-edit-title')?.value.trim();
    const content = document.getElementById('lib-edit-content')?.value.trim();
    if (!title) { App.toast('Title required', 'error'); return; }
    const words = content ? content.trim().split(/\s+/).length : 0;
    await api.libraryUpdate(id, { title, content, word_count: words });
    App.closeModal();
    App.toast('Saved', 'success');
    await _loadItems();
    _renderList();
  }

  // ── Add text ─────────────────────────────────────────────────────────────────

  function openAddText() {
    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Add text</h2>
        <p class="modal-subtitle">Paste any content: brand guidelines, article, tone document, product info.</p>
      </div>
      <div class="form-group">
        <label class="form-label">Title</label>
        <input class="form-input" id="lib-title" placeholder="e.g. Brand guidelines" maxlength="120" autofocus>
      </div>
      <div class="form-group">
        <label class="form-label">Content</label>
        <textarea class="form-input" id="lib-content" rows="8"
          placeholder="Paste your content here…"
          style="resize:vertical;min-height:160px;font-size:13px;line-height:1.6;"></textarea>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" onclick="Library.addText()">
          <span class="material-symbols-rounded">add</span>Add to library
        </button>
      </div>
    `);
  }

  async function addText() {
    const title   = document.getElementById('lib-title')?.value.trim();
    const content = document.getElementById('lib-content')?.value.trim();
    if (!title)   { App.toast('Enter a title', 'error'); return; }
    if (!content) { App.toast('Enter some content', 'error'); return; }
    await api.libraryAdd(_ws.id, { title, content, type: 'text' });
    App.closeModal();
    App.toast('Added to library', 'success');
    await _loadItems();
    _renderList();
  }

  // ── Add URL ──────────────────────────────────────────────────────────────────

  function openAddUrl() {
    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Add URL</h2>
        <p class="modal-subtitle">Scrape a webpage and import its text content.</p>
      </div>
      <div class="form-group">
        <label class="form-label">URL</label>
        <input class="form-input" id="lib-url" type="url" placeholder="https://example.com/article" autofocus>
      </div>
      <div id="lib-url-status" style="font-size:13px;color:var(--text3);min-height:20px;"></div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" id="lib-url-btn" onclick="Library.scrapeUrl()">
          <span class="material-symbols-rounded">download</span>Scrape & import
        </button>
      </div>
    `);
  }

  async function scrapeUrl() {
    const url = document.getElementById('lib-url')?.value.trim();
    if (!url || !url.startsWith('http')) { App.toast('Enter a valid URL', 'error'); return; }
    const btn    = document.getElementById('lib-url-btn');
    const status = document.getElementById('lib-url-status');
    btn.disabled = true;
    btn.innerHTML = `<div class="spinner" style="width:14px;height:14px;border-width:2px;"></div> Scraping…`;
    status.textContent = 'Fetching page content…';
    try {
      await api.libraryScrapeUrl(_ws.id, url);
      App.closeModal();
      App.toast('URL imported successfully', 'success');
      await _loadItems();
      _renderList();
    } catch (err) {
      status.textContent = `Failed: ${err.message}`;
      status.style.color = 'var(--error)';
      btn.disabled = false;
      btn.innerHTML = `<span class="material-symbols-rounded">download</span> Retry`;
    }
  }

  // ── Import file ──────────────────────────────────────────────────────────────

  async function openAddFile() {
    const filePath = await api.openFileDialog();
    if (!filePath) return;
    App.toast('Importing file…', 'info', 10000);
    try {
      await api.libraryImportFile(_ws.id, filePath);
      App.toast('File imported', 'success');
      await _loadItems();
      _renderList();
    } catch (err) {
      App.toast(`Import failed: ${err.message}`, 'error');
    }
  }

  // ── Toggle / Delete ──────────────────────────────────────────────────────────

  async function toggleItem(id, active) {
    await api.libraryToggle(id, active);
    const item = _items.find(i => i.id === id);
    if (item) {
      item.active = active ? 1 : 0;
      document.getElementById(`lib-item-${id}`)?.classList.toggle('inactive', !active);
    }
  }

  function deleteItem(id) {
    const item = _items.find(i => i.id === id);
    if (!item) return;
    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Delete item?</h2>
        <p class="modal-subtitle">Remove <strong>${App._esc(item.title)}</strong>? This cannot be undone.</p>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" style="background:var(--error);" onclick="Library._confirmDelete(${id})">
          <span class="material-symbols-rounded">delete</span>Delete
        </button>
      </div>
    `);
  }

  async function _confirmDelete(id) {
    await api.libraryDelete(id);
    App.closeModal();
    App.toast('Removed from library');
    await _loadItems();
    _renderList();
  }

  // ── Photos tab ───────────────────────────────────────────────────────────────

  function _renderPhotoActions() {
    const el = document.getElementById('lib-header-actions');
    if (el) el.innerHTML = `
      <button class="btn btn-filled" onclick="Library.addPhotos()">
        <span class="material-symbols-rounded">add_photo_alternate</span>Add photos
      </button>
    `;
  }

  async function _loadPhotos() {
    if (!_ws) return;
    _photos = await api.libraryImageList(_ws.id).catch(() => []);
    const count = document.getElementById('lib-photos-count');
    if (count) count.textContent = _photos.length || '';
  }

  function _renderPhotos() {
    const el = document.getElementById('lib-tab-body');
    if (!el) return;

    if (!_photos.length) {
      el.innerHTML = `
        <div class="lib-photo-drop-zone" onclick="Library.addPhotos()" id="lib-drop-zone">
          <span class="material-symbols-rounded" style="font-size:40px;color:var(--text3)">add_photo_alternate</span>
          <div style="font-size:15px;font-weight:600;color:var(--text2)">Add your photo library</div>
          <div style="font-size:13px;color:var(--text3);margin-top:4px;">Click to browse, or drag & drop images here</div>
          <div style="font-size:12px;color:var(--text3);margin-top:8px;">JPG · PNG · WebP · GIF · HEIC</div>
        </div>
      `;
      _setupDropZone();
      return;
    }

    el.innerHTML = `
      <div class="lib-photo-add-row">
        <div class="lib-photo-drop-mini" onclick="Library.addPhotos()" id="lib-drop-zone">
          <span class="material-symbols-rounded">add_photo_alternate</span>
          <span>Add more photos</span>
        </div>
      </div>
      <div class="lib-photo-grid" id="lib-photo-grid">
        ${_photos.map(p => _photoCard(p)).join('')}
      </div>
    `;
    _setupDropZone();
  }

  function _photoCard(photo) {
    const hasDesc = (photo.description || '').trim().length > 0;
    const tags    = (photo.tags || '').split(',').filter(t => t.trim()).slice(0, 4);

    return `
      <div class="lib-photo-card" id="lib-photo-${photo.id}">
        <div class="lib-photo-thumb" onclick="Library.previewPhoto(${photo.id})">
          <img src="file://${photo.file_path}" alt="${App._esc(photo.title)}" loading="lazy">
          <div class="lib-photo-overlay">
            <span class="material-symbols-rounded" style="font-size:28px">zoom_in</span>
          </div>
        </div>
        <div class="lib-photo-body">
          <div class="lib-photo-title" title="${App._esc(photo.title)}">${App._esc(photo.title)}</div>
          ${hasDesc ? `<div class="lib-photo-desc">${App._esc((photo.description || '').substring(0, 90))}…</div>` : ''}
          ${tags.length ? `
            <div class="lib-photo-tags">
              ${tags.map(t => `<span class="lib-photo-tag">${App._esc(t.trim())}</span>`).join('')}
            </div>
          ` : ''}
        </div>
        <div class="lib-photo-actions">
          <button class="lib-photo-btn" onclick="Library.analyzePhoto(${photo.id})" title="${hasDesc ? 'Re-analyze' : 'Analyze with AI'}">
            <span class="material-symbols-rounded">${hasDesc ? 'auto_awesome' : 'smart_toy'}</span>
            ${hasDesc ? 'Re-analyze' : 'Analyze'}
          </button>
          <button class="lib-photo-btn" onclick="Library.usePhotoInPost(${photo.id})" title="Use in a post">
            <span class="material-symbols-rounded">send</span>
            Use in post
          </button>
          <button class="lib-photo-btn lib-photo-btn-danger" onclick="Library.deletePhoto(${photo.id})" title="Delete">
            <span class="material-symbols-rounded">delete</span>
          </button>
        </div>
      </div>
    `;
  }

  // ── Photo drop zone ──────────────────────────────────────────────────────────

  function _setupDropZone() {
    const zone = document.getElementById('lib-drop-zone');
    if (!zone) return;
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', async e => {
      e.preventDefault();
      zone.classList.remove('dragover');
      const files = [...(e.dataTransfer.files || [])].filter(f => f.type.startsWith('image/')).map(f => f.path);
      if (files.length) await _importPhotos(files);
    });
  }

  async function addPhotos() {
    const paths = await api.openImageDialog().catch(() => []);
    if (!paths || !paths.length) return;
    await _importPhotos(paths);
  }

  async function _importPhotos(paths) {
    App.toast(`Importing ${paths.length} photo${paths.length !== 1 ? 's' : ''}…`, 'info', 5000);
    try {
      const added = await api.libraryImageAdd(_ws.id, paths);
      _photos = [...added, ..._photos];
      const count = document.getElementById('lib-photos-count');
      if (count) count.textContent = _photos.length || '';
      if (_tab === 'photos') _renderPhotos();
      App.toast(`${added.length} photo${added.length !== 1 ? 's' : ''} added`, 'success');
    } catch (err) {
      App.toast(`Import failed: ${err.message}`, 'error');
    }
  }

  // ── Photo preview ────────────────────────────────────────────────────────────

  function previewPhoto(id) {
    const photo = _photos.find(p => p.id === id);
    if (!photo) return;
    const tags = (photo.tags || '').split(',').filter(t => t.trim());

    App.showModal(`
      <div class="modal-header" style="border-bottom:none;padding-bottom:0;">
        <h2 class="modal-title">${App._esc(photo.title)}</h2>
      </div>
      <div style="border-radius:var(--radius-lg);overflow:hidden;margin-bottom:16px;max-height:50vh;background:var(--md-surface-3);">
        <img src="file://${photo.file_path}" style="width:100%;max-height:50vh;object-fit:contain;display:block;" alt="${App._esc(photo.title)}">
      </div>
      <div class="form-group">
        <label class="form-label">Title</label>
        <input class="form-input" id="photo-preview-title" value="${App._esc(photo.title)}">
      </div>
      ${(photo.description || '') ? `
        <div class="form-group">
          <label class="form-label">AI description</label>
          <div style="font-size:13px;color:var(--text2);line-height:1.6;padding:10px 12px;background:var(--md-surface-2);border-radius:var(--radius-md);border:1px solid var(--md-outline-variant);">${App._esc(photo.description)}</div>
        </div>
      ` : ''}
      ${tags.length ? `
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px;">
          ${tags.map(t => `<span class="lib-photo-tag">${App._esc(t.trim())}</span>`).join('')}
        </div>
      ` : ''}
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Close</button>
        <button class="btn btn-tonal" onclick="Library._savePhotoTitle(${id})">
          <span class="material-symbols-rounded">save</span>Save title
        </button>
        <button class="btn btn-tonal" onclick="App.closeModal();Library.analyzePhoto(${id})">
          <span class="material-symbols-rounded">smart_toy</span>Analyze with AI
        </button>
        <button class="btn btn-filled" onclick="App.closeModal();Library.usePhotoInPost(${id})">
          <span class="material-symbols-rounded">send</span>Use in post
        </button>
      </div>
    `);
  }

  async function _savePhotoTitle(id) {
    const title = document.getElementById('photo-preview-title')?.value.trim();
    if (!title) return;
    await api.libraryImageUpdate(id, { title });
    const p = _photos.find(p => p.id === id);
    if (p) p.title = title;
    App.closeModal();
    App.toast('Title saved', 'success');
    if (_tab === 'photos') _renderPhotos();
  }

  // ── AI Analyze ───────────────────────────────────────────────────────────────

  async function analyzePhoto(id) {
    const card = document.getElementById(`lib-photo-${id}`);
    const btn  = card?.querySelector('.lib-photo-btn');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<div class="spinner" style="width:12px;height:12px;border-width:2px;"></div> Analyzing…`;
    }
    App.toast('Analyzing image with AI…', 'info', 10000);
    try {
      const updated = await api.libraryImageAnalyze(id, _ws.id);
      const idx = _photos.findIndex(p => p.id === id);
      if (idx >= 0) _photos[idx] = updated;
      if (_tab === 'photos') _renderPhotos();
      App.toast('Analysis complete', 'success');
    } catch (err) {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<span class="material-symbols-rounded">smart_toy</span> Analyze`;
      }
      App.toast(`Analysis failed: ${err.message}`, 'error');
    }
  }

  // ── Use in post ──────────────────────────────────────────────────────────────

  function usePhotoInPost(photoId) {
    const photo = _photos.find(p => p.id === photoId);
    if (!photo) return;

    // Show a picker of recent drafts to attach the image to
    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Use in post</h2>
        <p class="modal-subtitle">Choose how to use <strong>${App._esc(photo.title)}</strong>.</p>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:8px;">

        <button class="lib-use-option" onclick="Library._applyPhotoToGenerate(${photoId})">
          <span class="material-symbols-rounded" style="font-size:22px;color:var(--primary)">auto_awesome</span>
          <div>
            <div style="font-weight:600;font-size:14px;">Set as current generation image</div>
            <div style="font-size:12px;color:var(--text3);margin-top:2px;">The next post you generate will use this photo instead of AI-generating one</div>
          </div>
        </button>

        <button class="lib-use-option" onclick="Library._copyPhotoPath('${photo.file_path.replace(/'/g, "\\'")}')">
          <span class="material-symbols-rounded" style="font-size:22px;color:var(--info)">content_copy</span>
          <div>
            <div style="font-weight:600;font-size:14px;">Copy file path</div>
            <div style="font-size:12px;color:var(--text3);margin-top:2px;">Copy the local path to paste anywhere</div>
          </div>
        </button>

      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
      </div>
    `);
  }

  function _applyPhotoToGenerate(photoId) {
    const photo = _photos.find(p => p.id === photoId);
    if (!photo) return;
    // Store as pending photo override for the next generation
    window._libraryPhotoOverride = photo;
    App.closeModal();
    App.navigate('generate');
    App.toast(`Photo "${photo.title}" will be used in the next post`, 'success');
  }

  function _copyPhotoPath(filePath) {
    navigator.clipboard.writeText(filePath).then(() => {
      App.closeModal();
      App.toast('File path copied', 'success');
    }).catch(() => App.toast('Could not copy', 'error'));
  }

  // ── Delete photo ─────────────────────────────────────────────────────────────

  function deletePhoto(id) {
    const photo = _photos.find(p => p.id === id);
    if (!photo) return;
    App.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Delete photo?</h2>
        <p class="modal-subtitle">Remove <strong>${App._esc(photo.title)}</strong> from your library? The file will be deleted.</p>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-filled" style="background:var(--error);" onclick="Library._confirmDeletePhoto(${id})">
          <span class="material-symbols-rounded">delete</span>Delete
        </button>
      </div>
    `);
  }

  async function _confirmDeletePhoto(id) {
    await api.libraryImageDelete(id);
    _photos = _photos.filter(p => p.id !== id);
    App.closeModal();
    App.toast('Photo deleted');
    const count = document.getElementById('lib-photos-count');
    if (count) count.textContent = _photos.length || '';
    if (_tab === 'photos') _renderPhotos();
  }

  // ── Public ───────────────────────────────────────────────────────────────────

  return {
    render,
    switchTab,
    openAddText, addText,
    openAddUrl, scrapeUrl,
    openAddFile,
    toggleItem,
    deleteItem, _confirmDelete,
    previewItem, editItem, _saveEdit,
    addPhotos,
    previewPhoto, _savePhotoTitle,
    analyzePhoto,
    usePhotoInPost, _applyPhotoToGenerate, _copyPhotoPath,
    deletePhoto, _confirmDeletePhoto,
  };

})();
