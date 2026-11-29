// One-time import. Usage: node scripts/import-data.mjs <backup.json> > import.sql
// Then: npx wrangler d1 execute maligaya-sales --remote --file import.sql   (import.sql is git-ignored)
import { readFileSync } from "node:fs";
const { months } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const q = s => "'" + s.replace(/'/g, "''") + "'";
for (const [ym, m] of Object.entries(months))
  console.log(`INSERT OR REPLACE INTO months (ym, data) VALUES (${q(ym)}, ${q(JSON.stringify(m))});`);
