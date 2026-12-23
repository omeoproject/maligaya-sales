-- Share links for the monthly report. html is a copy of the report as it looked when the owner pressed the button, so a link shows nothing else from the records.
-- One link per month: sharing again updates the copy and keeps the link; stopping deletes the row, so the link is dead for good.
CREATE TABLE IF NOT EXISTS shares (
  ym TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  html TEXT NOT NULL
);
