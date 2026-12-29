// Applies the database changes to every shop and to the sign-in database. Usage: node scripts/migrate.mjs --local   (or --remote)
import { spawnSync } from "node:child_process";
const args = process.argv.slice(2);
if (!args.includes("--local") && !args.includes("--remote")) { console.error("Say --local or --remote."); process.exit(1); }
for (const db of ["DB", "DB_FRANCISCO", "DB_MINUYAN", "USERS"]) {
  const r = spawnSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "d1", "migrations", "apply", db, ...args], { stdio: "inherit" });
  if (r.status) process.exit(r.status);
}
