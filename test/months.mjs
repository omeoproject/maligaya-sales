// Checks the server's month writes on a real SQLite table. Run: node test/months.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { putMonth, deleteMonth } from "../src/months.js";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("migrations/0001_init.sql", "utf8"));
db.exec("INSERT INTO months (ym, data) VALUES ('2026-10', 'old')"); // a month saved before revs existed
db.exec(readFileSync("migrations/0009_month_rev.sql", "utf8"));
const DB = { prepare: q => ({ bind: (...a) => ({ run: async () => ({ meta: { changes: Number(db.prepare(q).run(...a).changes) } }), first: async () => db.prepare(q).get(...a) ?? null }) }) }; // the part of D1 used here
const get = ym => db.prepare("SELECT data FROM months WHERE ym = ?").get(ym)?.data;

assert.equal(await putMonth(DB, "2026-10", "a", ["0"], "r1"), true, "an old month can be saved");
assert.equal(await putMonth(DB, "2026-10", "b", ["0"], "r2"), false, "a second save from the same old copy is refused");
assert.equal(await putMonth(DB, "2026-10", "b", ["none"], ""), false, "a page without revs is refused");
assert.equal(await putMonth(DB, "2026-10", "b", [""], "r2"), false, "a new month never replaces an existing one");
assert.equal(get("2026-10"), "a");
assert.equal(await putMonth(DB, "2026-10", "c", ["0", "r1"], "r3"), true, "any version this page made is accepted");
assert.equal(await deleteMonth(DB, "2026-10", ["r1"]), false, "a delete from an old copy is refused");
assert.equal(get("2026-10"), "c");
assert.equal(await deleteMonth(DB, "2026-10", ["r3"]), true);
assert.equal(await deleteMonth(DB, "2026-10", ["r3"]), true, "deleting twice is fine");
assert.equal(await putMonth(DB, "2026-10", "d", ["r3"], "r4"), false, "a month someone deleted does not come back by itself");
assert.equal(await putMonth(DB, "2026-11", "n", [""], "r1"), true, "a new month is added");
console.log("months: old copies refused OK");
