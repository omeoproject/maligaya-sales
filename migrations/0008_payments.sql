-- GCash / bank payments waiting for the owner to confirm the money arrived. Screenshots are saved in the files table under the key id ("pmt-" + 12 hex).
-- Standalone: a check only, not part of the sales totals or the monthly report.
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  amount REAL NOT NULL,
  source TEXT NOT NULL,
  dest TEXT NOT NULL,
  ref TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
