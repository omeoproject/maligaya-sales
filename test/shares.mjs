// Checks the report share links on a real SQLite table. Run: node test/shares.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { putShare, getShare, deleteShare, sharePage } from "../src/shares.js";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("migrations/0010_shares.sql", "utf8"));
const DB = { prepare: q => ({ bind: (...a) => ({ run: async () => db.prepare(q).run(...a), first: async () => db.prepare(q).get(...a) ?? null }) }) }; // the part of D1 used here

assert.equal(await getShare(DB, "2026-12"), null, "a month is not shared by itself");
const t = await putShare(DB, "2026-12", "<h1>first</h1>");
assert.match(t, /^[a-f0-9]{32}$/);
assert.equal(await putShare(DB, "2026-12", "<h1>second</h1>"), t, "sharing again keeps the link");
assert.notEqual(await putShare(DB, "2026-11", "<h1>other</h1>"), t, "each month has its own link");

const page = await sharePage(DB, t, ""), text = await page.text();
assert.equal(page.status, 200);
assert.ok(text.includes("second") && !text.includes("first") && !text.includes("other"), "the link shows the newest copy of its own month only");
assert.match(page.headers.get("Content-Security-Policy"), /default-src 'none'/);
assert.doesNotMatch(page.headers.get("Content-Security-Policy"), /script-src/, "no script may run in a shared report");

await deleteShare(DB, "2026-12");
assert.equal((await sharePage(DB, t, "")).status, 404, "a stopped link is dead");
assert.notEqual(await putShare(DB, "2026-12", "x"), t, "sharing after a stop makes a new link");
console.log("shares: links OK");
