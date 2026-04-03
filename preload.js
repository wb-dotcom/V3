const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {

  // ── Workspaces ──────────────────────────────────────────────────────────────
  workspacesList:   ()        => ipcRenderer.invoke('workspaces:list'),
  workspacesGet:    (id)      => ipcRenderer.invoke('workspaces:get', id),
  workspacesCreate: (data)    => ipcRenderer.invoke('workspaces:create', data),
  workspacesUpdate: (id, data)=> ipcRenderer.invoke('workspaces:update', id, data),
  workspacesDelete: (id)      => ipcRenderer.invoke('workspaces:delete', id),

  // ── Library ─────────────────────────────────────────────────────────────────
  libraryList:   (wsId)           => ipcRenderer.invoke('library:list', wsId),
  libraryAdd:    (wsId, data)     => ipcRenderer.invoke('library:add', wsId, data),
  libraryUpdate: (id, data)       => ipcRenderer.invoke('library:update', id, data),
  libraryDelete: (id)             => ipcRenderer.invoke('library:delete', id),
  libraryToggle: (id, active)     => ipcRenderer.invoke('library:toggle', id, active),
  libraryImportFile: (wsId, path) => ipcRenderer.invoke('library:importFile', wsId, path),
  libraryScrapeUrl:  (wsId, url)  => ipcRenderer.invoke('library:scrapeUrl', wsId, url),

  // ── Posts ───────────────────────────────────────────────────────────────────
  postsList:    (wsId, status) => ipcRenderer.invoke('posts:list', wsId, status),
  postsCreate:  (data)         => ipcRenderer.invoke('posts:create', data),
  postsUpdate:  (id, data)     => ipcRenderer.invoke('posts:update', id, data),
  postsDelete:  (id)           => ipcRenderer.invoke('posts:delete', id),
  postsApprove: (id)           => ipcRenderer.invoke('posts:approve', id),
  postsPushToBuffer: (ids, opts) => ipcRenderer.invoke('posts:pushToBuffer', ids, opts),

  // ── Generate ────────────────────────────────────────────────────────────────
  generatePosts:      (wsId, opts) => ipcRenderer.invoke('generate:posts', wsId, opts),
  generateImage:      (postId)     => ipcRenderer.invoke('generate:image', postId),
  generateVideo:      (postId)     => ipcRenderer.invoke('generate:video', postId),
  postsRegenerate:    (postId)     => ipcRenderer.invoke('posts:regenerate', postId),

  // ── Buffer ──────────────────────────────────────────────────────────────────
  bufferTest:           (token)                   => ipcRenderer.invoke('buffer:test', token),
  bufferGetChannels:    (wsId)                    => ipcRenderer.invoke('buffer:getChannels', wsId),
  bufferGetSavedChannels:(wsId)                   => ipcRenderer.invoke('buffer:getSavedChannels', wsId),
  bufferGetSelectedIds: (wsId)                    => ipcRenderer.invoke('buffer:getSelectedIds', wsId),
  bufferSave:           (wsId, token, channelIds) => ipcRenderer.invoke('buffer:save', wsId, token, channelIds),
  bufferDisconnect:     (wsId)                    => ipcRenderer.invoke('buffer:disconnect', wsId),
  bufferIsConnected:    (wsId)                    => ipcRenderer.invoke('buffer:isConnected', wsId),
  bufferGetToken:       (wsId)                    => ipcRenderer.invoke('buffer:getToken', wsId),

  // ── Settings (AI keys) ──────────────────────────────────────────────────────
  settingsGetKey:     (name)           => ipcRenderer.invoke('settings:getKey', name),
  settingsSetKey:     (name, value)    => ipcRenderer.invoke('settings:setKey', name, value),
  settingsGet:        (key)            => ipcRenderer.invoke('settings:get', key),
  settingsSet:        (key, value)     => ipcRenderer.invoke('settings:set', key, value),
  settingsGetAiConfig:(wsId)           => ipcRenderer.invoke('settings:getAiConfig', wsId),
  settingsTestKey:      (provider, key) => ipcRenderer.invoke('settings:testKey', provider, key),
  settingsTestImageGen: (wsId)          => ipcRenderer.invoke('settings:testImageGen', wsId),

  // ── Photo Library ───────────────────────────────────────────────────────────
  libraryImageList:    (wsId)        => ipcRenderer.invoke('library:imageList', wsId),
  libraryImageAdd:     (wsId, paths) => ipcRenderer.invoke('library:imageAdd', wsId, paths),
  libraryImageDelete:  (id)          => ipcRenderer.invoke('library:imageDelete', id),
  libraryImageUpdate:  (id, data)    => ipcRenderer.invoke('library:imageUpdate', id, data),
  libraryImageAnalyze: (id, wsId)    => ipcRenderer.invoke('library:imageAnalyze', id, wsId),

  // ── Auto-publish & Schedule ───────────────────────────────────────────────────
  autoPublishGet:   (wsId)         => ipcRenderer.invoke('autoPublish:get', wsId),
  autoPublishSet:   (wsId, config) => ipcRenderer.invoke('autoPublish:set', wsId, config),
  autoPublishFlush: (wsId)         => ipcRenderer.invoke('autoPublish:flush', wsId),
  scheduleAssign:   (wsId)         => ipcRenderer.invoke('schedule:assign', wsId),
  scheduleReassign: (wsId)         => ipcRenderer.invoke('schedule:reassign', wsId),
  agentGet:    (wsId)         => ipcRenderer.invoke('agent:get', wsId),
  agentSet:    (wsId, config) => ipcRenderer.invoke('agent:set', wsId, config),
  agentStatus: (wsId)         => ipcRenderer.invoke('agent:status', wsId),
  agentRun:    (wsId)         => ipcRenderer.invoke('agent:run', wsId),

  // ── App ─────────────────────────────────────────────────────────────────────
  openFileDialog:  ()       => ipcRenderer.invoke('dialog:openFile'),
  openImageDialog: ()       => ipcRenderer.invoke('dialog:openImage'),
  openMediaDialog: (type)   => ipcRenderer.invoke('dialog:openMedia', type),
  getLastWorkspace: ()  => ipcRenderer.invoke('app:getLastWorkspace'),
  setLastWorkspace: (id)=> ipcRenderer.invoke('app:setLastWorkspace', id),
  ollamaStatus:     ()  => ipcRenderer.invoke('ollama:status'),

  // ── Events ──────────────────────────────────────────────────────────────────
  on:  (ch, fn) => ipcRenderer.on(ch, (e, ...args) => fn(...args)),
  off: (ch, fn) => ipcRenderer.removeListener(ch, fn)
});
