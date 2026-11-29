-- One row per month. data is that month's JSON (days, weeks, salary, abono), exactly as the app builds it.
CREATE TABLE IF NOT EXISTS months (
  ym TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
