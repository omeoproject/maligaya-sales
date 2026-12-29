-- Sign-ins for all shops. This database holds no sales records. shops and perms are JSON (the list of roles is in src/users.js).
-- session goes up when a password is reset or the user is turned off, which signs that user out everywhere.
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  hash TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  shops TEXT NOT NULL DEFAULT '[]',
  perms TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1,
  session INTEGER NOT NULL DEFAULT 1,
  last_seen TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_admin ON users (is_admin) WHERE is_admin = 1;
-- What each user did. ip is kept for failed sign-ins only, to slow down password guessing.
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  user_id INTEGER,
  username TEXT NOT NULL,
  shop TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS activity_user ON activity (user_id, id);
CREATE INDEX IF NOT EXISTS activity_fails ON activity (ip, at) WHERE ip IS NOT NULL;
