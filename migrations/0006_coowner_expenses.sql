-- Things a co-owner paid for the business (e.g. a cage). Receipts are saved in the files table under the key id ("cex-" + 12 hex).
-- Standalone: not part of the monthly report, abono or any totals in the months table.
CREATE TABLE IF NOT EXISTS coowner_expenses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  amount REAL NOT NULL,
  date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
