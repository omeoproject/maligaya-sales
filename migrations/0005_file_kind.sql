-- Which side a file belongs to: income (sales notes) or expense (receipts). Old files count as income.
ALTER TABLE files ADD COLUMN kind TEXT NOT NULL DEFAULT 'income';
