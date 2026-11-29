-- Day attachments (photos/PDFs of the written sales). A file is split into base64 parts of about 1 MB because a D1 row is limited to 2 MB.
CREATE TABLE IF NOT EXISTS files (
  id TEXT NOT NULL,
  part INTEGER NOT NULL,
  day TEXT NOT NULL,
  name TEXT,
  type TEXT,
  data TEXT NOT NULL,
  PRIMARY KEY (id, part)
);
CREATE INDEX IF NOT EXISTS files_day ON files (day);
