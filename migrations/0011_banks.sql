-- Banks and wallets shown in the From / To lists on the Payments page. The owner edits them in Setups; "Other bank" is always offered by the page.
CREATE TABLE IF NOT EXISTS banks (
  name TEXT PRIMARY KEY
);
INSERT OR IGNORE INTO banks (name) VALUES ('GCash'), ('Maya'), ('BPI'), ('BDO'), ('Metrobank'), ('UnionBank'), ('Landbank'), ('Security Bank'),
  ('RCBC'), ('PNB'), ('Chinabank'), ('EastWest'), ('GoTyme'), ('SeaBank'), ('CIMB');
