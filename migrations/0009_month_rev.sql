-- Changes on every save, so a save made from an old copy of the month can be refused. '0' = not saved since this was added.
ALTER TABLE months ADD COLUMN rev TEXT NOT NULL DEFAULT '0';
