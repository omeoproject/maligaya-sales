// Checks that index.html saves each month one request at a time, newest data last. Run: node test/save.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = /\/\* -+ storage -+ \*\/\n([\s\S]*?)\/\* -+ parsing/.exec(readFileSync("index.html", "utf8"))[1];
const tick = () => new Promise(r => setTimeout(r));

// A pretend server: each request waits until the test answers it, so the answers can come in any order.
function app() {
  const state = { months: {} }, server = {}, revs = {}, waiting = [], alerts = [], others = [];
  const fetch = (url, { method, body }) => new Promise((ok, no) => waiting.push(async good => {
    // good: true = answered, false = never arrived, "lost" = stored but the answer got lost
    const u = new URL(url, "http://x"), k = u.pathname.split("/").pop(), from = (u.searchParams.get("from") || "").split(",");
    if (!good) no(new Error("offline"));
    else if (method === "GET") ok({ ok: true, json: async () => ({ months: Object.fromEntries(Object.entries(server).map(([k, v]) => [k, JSON.parse(v)])), revs: { ...revs } }) });
    else if (!from.includes(revs[k] || "")) ok({ ok: false, status: 409 });
    else {
      if (method === "PUT") { server[k] = body; revs[k] = u.searchParams.get("rev"); } else { delete server[k]; delete revs[k]; }
      good === "lost" ? no(new Error("lost")) : ok({ ok: true, status: 200 });
    }
    await tick();
  }));
  const { save, saved } = new Function("state", "fetch", "alert", "location", "addEventListener", "changedByOther", src + "; return { save, saved };")(state, fetch, m => alerts.push(m), {}, () => {}, k => others.push(k));
  return { state, server, revs, others, waiting, alerts, saved, edit: (k, v) => { if (v === null) delete state.months[k]; else state.months[k] = { v }; save(); } };
}
const val = (a, k) => a.server[k] && JSON.parse(a.server[k]).v;

{ // rapid edits: answering the newest waiting request first must not bring old data back
  const a = app();
  for (let i = 1; i <= 5; i++) a.edit("2026-11", i);
  while (a.waiting.length) await a.waiting.pop()(true);
  assert.equal(val(a, "2026-11"), 5, "the newest edit is kept");
}
{ // a slow month does not hold up another month
  const a = app();
  a.edit("2026-11", 1); a.edit("2026-12", 1);
  assert.equal(a.waiting.length, 2);
}
{ // deleting a month while its save is on the way
  const a = app();
  a.edit("2026-11", 1); a.edit("2026-11", null);
  while (a.waiting.length) await a.waiting.pop()(true);
  assert.equal(val(a, "2026-11"), undefined, "the deleted month stays deleted");
}
for (const v of [1, null]) { // a failed save or delete alerts once, and the next save sends it again
  const a = app();
  a.edit("2026-11", 0); await a.waiting.pop()(true);
  a.edit("2026-11", v); await a.waiting.pop()(false);
  assert.equal(a.alerts.length, 1); assert.equal(a.waiting.length, 0);
  a.edit("2026-11", v); await a.waiting.pop()(true);
  assert.equal(val(a, "2026-11"), v === null ? undefined : v);
}
{ // a failed save with a newer edit waiting: the newer edit is still sent
  const a = app();
  a.edit("2026-11", 1); a.edit("2026-11", 2);
  await a.waiting.shift()(false); await a.waiting.shift()(true);
  assert.equal(val(a, "2026-11"), 2); assert.equal(a.waiting.length, 0);
}
for (const good of [true, false]) { // "Saved." is only shown when the server answered yes
  const a = app();
  a.edit("2026-11", 1); const s = a.saved("2026-11");
  await a.waiting.pop()(good);
  assert.equal(await s, good);
}
for (const v of [2, null]) { // someone else saved meanwhile: this page's save or delete is refused and the newest data is loaded
  const a = app();
  a.edit("2026-11", 1); await a.waiting.pop()(true);
  a.server["2026-11"] = '{"v":9}'; a.revs["2026-11"] = "other";
  a.edit("2026-11", v); const s = a.saved("2026-11");
  await a.waiting.pop()(true); await a.waiting.pop()(true);
  assert.equal(val(a, "2026-11"), 9, "the other person's save is kept");
  assert.deepEqual([a.state.months["2026-11"].v, a.others.length, a.alerts.length], [9, 1, 0]);
  if (v) assert.equal(await s, false, "never reported as saved");
  a.edit("2026-11", 3); await a.waiting.pop()(true);
  assert.equal(val(a, "2026-11"), 3, "saving again works");
}
for (const v of [2, null]) { // the server saved it but the answer got lost: trying again is not mistaken for someone else's change
  const a = app();
  a.edit("2026-11", 1); await a.waiting.pop()(true);
  a.edit("2026-11", v); await a.waiting.pop()("lost");
  a.edit("2026-11", 3); await a.waiting.pop()(true);
  assert.deepEqual([val(a, "2026-11"), a.others.length], [3, 0]);
}
console.log("saving: order, delete, failure and two people OK");
