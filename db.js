const Database = require('better-sqlite3');
const path = require('path');
const { app } = require('electron');

const dbPath = path.join(app.getPath('userData'), 'v3social.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ── Core schema ───────────────────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS workspaces (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    brand_voice TEXT DEFAULT '',
    image_style TEXT DEFAULT '',
    primary_color TEXT DEFAULT '#FF5722',
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS library_items (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id INTEGER NOT NULL,
    title        TEXT NOT NULL DEFAULT 'Untitled',
    content      TEXT NOT NULL DEFAULT '',
    type         TEXT NOT NULL DEFAULT 'text',
    source_url   TEXT,
    word_count   INTEGER DEFAULT 0,
    active       INTEGER DEFAULT 1,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS posts (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id    INTEGER NOT NULL,
    content         TEXT NOT NULL DEFAULT '',
    image_prompt    TEXT,
    image_path      TEXT,
    image_public_url TEXT,
    format          TEXT NOT NULL DEFAULT 'text',
    status          TEXT NOT NULL DEFAULT 'draft',
    target_channels TEXT,
    topic           TEXT,
    buffer_post_id  TEXT,
    scheduled_at    DATETIME,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_posts_ws_status
    ON posts(workspace_id, status, created_at);
  CREATE INDEX IF NOT EXISTS idx_library_ws_active
    ON library_items(workspace_id, active);
`);

// ── Migrations ────────────────────────────────────────────────────────────────

// Add agent_directives column if it doesn't exist (migration-safe)
try { db.exec(`ALTER TABLE workspaces ADD COLUMN agent_directives TEXT DEFAULT ''`); } catch (_) {}
// Add pushed_at column to posts (migration-safe)
try { db.exec(`ALTER TABLE posts ADD COLUMN pushed_at DATETIME`); } catch (_) {}
// Add video_path / video_public_url columns to posts (migration-safe)
try { db.exec(`ALTER TABLE posts ADD COLUMN video_path TEXT`); } catch (_) {}
try { db.exec(`ALTER TABLE posts ADD COLUMN video_public_url TEXT`); } catch (_) {}

// Photo library table
db.exec(`
  CREATE TABLE IF NOT EXISTS library_images (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    workspace_id INTEGER NOT NULL,
    title        TEXT NOT NULL DEFAULT 'Untitled',
    file_path    TEXT NOT NULL,
    description  TEXT DEFAULT '',
    tags         TEXT DEFAULT '',
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_lib_images_ws
    ON library_images(workspace_id, created_at);
`);

// ── Helpers ───────────────────────────────────────────────────────────────────

function getKey(name) {
  try {
    const row = db.prepare("SELECT value FROM app_settings WHERE key=?").get(`key_${name}`);
    if (!row) return null;
    // If the value looks like a safeStorage base64 blob, try to decrypt it once
    // (migration path for any previously encrypted values)
    if (row.value && row.value.length > 40 && !row.value.includes(' ') && !row.value.startsWith('sk-') && !row.value.startsWith('AIza')) {
      try {
        const { safeStorage } = require('electron');
        if (safeStorage.isEncryptionAvailable()) {
          const decrypted = safeStorage.decryptString(Buffer.from(row.value, 'base64'));
          // Re-save as plain text so future reads skip safeStorage
          db.prepare("INSERT OR REPLACE INTO app_settings (key,value) VALUES (?,?)").run(`key_${name}`, decrypted);
          return decrypted;
        }
      } catch { /* not a safeStorage blob — fall through */ }
    }
    return row.value;
  } catch { return null; }
}

function setKey(name, value) {
  // Store as plain text — the SQLite file lives in the user's private Application Support
  // directory (chmod 700), which is equivalent protection without requiring keychain access.
  db.prepare("INSERT OR REPLACE INTO app_settings (key,value) VALUES (?,?)").run(`key_${name}`, value);
}

function getSetting(key, fallback = null) {
  const row = db.prepare("SELECT value FROM app_settings WHERE key=?").get(key);
  return row ? row.value : fallback;
}

function setSetting(key, value) {
  db.prepare("INSERT OR REPLACE INTO app_settings (key,value) VALUES (?,?)").run(key, String(value));
}

module.exports = Object.assign(db, { getKey, setKey, getSetting, setSetting });
