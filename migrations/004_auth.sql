-- Authentication: local accounts + server-side sessions, all in SQLite.
-- Credentials are NEVER stored in env. Add/reset accounts with the helper
-- script: `node scripts/add-user.mjs <username>`.

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Opaque server-side sessions. The cookie holds only the random `id`;
-- everything else is looked up here. Deleting a row = revoking the session.
CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX idx_sessions_user ON sessions(user_id);
