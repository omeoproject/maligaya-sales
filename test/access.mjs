// Runs the whole server on real SQLite tables: sign-in, shops kept apart, roles, activity. Run: node test/access.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { pbkdf2Sync } from "node:crypto";
registerHooks({ load: (url, ctx, next) => url.endsWith(".html") ? { format: "module", shortCircuit: true, source: "export default " + JSON.stringify(readFileSync(new URL(url), "utf8")) } : next(url, ctx) });
const app = (await import("../src/worker.js")).default;

function d1(dir) { // the part of D1 the server uses
  const db = new DatabaseSync(":memory:");
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(`${dir}/${f}`, "utf8"));
  const st = (q, a = []) => ({ bind: (...b) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: Number(db.prepare(q).run(...a).changes) } }) });
  return { db, prepare: q => st(q), batch: async l => { for (const s of l) await s.run(); } };
}
const hash = p => `1000:${Buffer.from("salt").toString("base64")}:${pbkdf2Sync(p, "salt", 1000, 32, "sha256").toString("base64")}`;
const env = { DB: d1("migrations"), DB_FRANCISCO: d1("migrations"), DB_MINUYAN: d1("migrations"), USERS: d1("migrations-users"), SESSION_SECRET: "test", ADMIN_HASH: hash("first-pass") };
const call = async (cookie, method, path, body, ip = "1") => { const r = await app.fetch(new Request("http://x" + path, { method, headers: { Cookie: cookie || "", "CF-Connecting-IP": ip }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) }), env); r.cookie = (r.headers.get("Set-Cookie") || "").split(";")[0]; return r; };
const is = async (want, ...a) => { const r = await call(...a); assert.equal(r.status, want, `${a[1]} ${a[2]}: ${await r.clone().text().then(t => t.slice(0, 90))}`); return r; };
const login = (username, password, shop, ip) => call("", "POST", "/api/login", { username, password, shop }, ip);

// the pages open without signing in, the records do not
for (const p of ["/", "/admin", "/minuyan/"]) await is(200, "", "GET", p);
await is(302, "", "GET", "/maligaya"); await is(404, "", "GET", "/other/");
for (const p of ["/maligaya/api/state", "/api/admin/users", "/api/me"]) await is(401, "", "GET", p);
await is(401, "session=9999999999.1.1.AAAA", "GET", "/maligaya/api/state");

// first admin sign-in uses ADMIN_HASH, and works for all shops
assert.equal((await login("admin", "nope", "admin")).status, 401);
const A = (await login("Admin", "first-pass", "admin")).cookie;
for (const s of ["francisco", "maligaya", "minuyan"]) await is(200, A, "GET", `/${s}/api/state`);

// shops never mix
const day = { cash: 1, gcash: 0, bank: 0, total: null }, month = (days, more) => ({ days, ranges: [], payroll: [], ...more });
const put = (c, s, m, from, rev) => call(c, "PUT", `/${s}/api/months/2026-12?from=${from}&rev=${rev}`, m);
assert.equal((await put(A, "francisco", month({ 1: day }), "", "aaaaaaaa")).status, 200);
const months = async (c, s) => (await (await is(200, c, "GET", `/${s}/api/state`)).json()).months;
assert.deepEqual([Object.keys(await months(A, "francisco")), Object.keys(await months(A, "maligaya"))], [["2026-12"], []]);

// creating users
const mk = (username, shops, perms, password = "password1") => call(A, "POST", "/api/admin/users", { username, password, shops, perms });
assert.equal((await mk("ana", ["francisco"], { add: true })).status, 200);
assert.equal((await mk("ANA", ["francisco"], {})).status, 409, "a username is used once");
assert.equal((await mk("ben", [], {}, "short")).status, 400);
assert.equal((await mk("a<b", [], {})).status, 400);
assert.equal((await login("ana", "password1", "minuyan")).status, 403, "only her own shop");
assert.equal((await login("ana", "password1", "admin")).status, 403, "not the admin");
let U = (await login("ana", "password1", "francisco")).cookie;
await is(200, U, "GET", "/francisco/api/state"); await is(403, U, "GET", "/maligaya/api/state");
for (const [m, p] of [["GET", "/api/admin/users"], ["GET", "/api/admin/activity"], ["PUT", "/api/admin/account"], ["POST", "/api/admin/users"], ["PUT", "/api/admin/users/1/password"]]) await is(403, U, m, p, m === "GET" ? undefined : {});

// a user who may only add days
assert.equal((await put(U, "francisco", month({ 1: day, 2: day }), "aaaaaaaa", "bbbbbbbb")).status, 200, "adding a day");
for (const [m, why] of [[month({ 1: { ...day, cash: 9 }, 2: day }), "changing a day"], [month({ 2: day }), "removing a day"], [month({ 1: day, 2: day }, { abonos: [{ id: "x", amount: 5 }] }), "adding a contribution"]]) assert.equal((await put(U, "francisco", m, "bbbbbbbb", "cccccccc")).status, 403, why);
assert.equal((await put(U, "francisco", month({ 1: day, 2: day, 3: { ...day, cash: '"><img src=x onerror=alert(1)>' } }), "bbbbbbbb", "cccccccc")).status, 400, "no HTML in records");
assert.equal((await put(U, "francisco", month({ 1: day, 2: day, 3: { ...day, note: '5 "big" < 6 comi' } }), "bbbbbbbb", "dddddddd")).status, 200, "normal notes are fine");
const F = "a".repeat(32), P = "pmt-" + "b".repeat(12), pay = { amount: 5, date: "2026-12-01", source: "GCash", dest: "BPI" };
for (const [m, p, b] of [["DELETE", "months/2026-12?from=dddddddd"], ["PUT", "employees", ["X"]], ["GET", "payments"], ["PUT", "payments/" + P, pay], ["GET", "documents"], ["GET", "coexp"], ["GET", "shares/2026-12"], ["PUT", "shares/2026-12", "x"], ["PUT", `files/2026-12-01/${F}/0?type=image/png`, "AAAA"], ["POST", "files-move/2026-12-01/2026-12-02"], ["GET", "something-new"]]) await is(403, U, m, "/francisco/api/" + p, b);

// changed roles count at once
const id = (await (await is(200, A, "GET", "/api/admin/users")).json()).users.find(u => u.username === "ana").id;
const roles = (perms, active) => is(200, A, "PUT", "/api/admin/users/" + id, { username: "ana", shops: ["francisco"], perms, active });
await roles({ payments: true, upload: true, uploadMb: 1 });
assert.deepEqual(await months(U, "francisco"), {}, "a payments-only user gets no sales records");
await is(200, U, "PUT", "/francisco/api/payments/" + P, pay);
await is(403, U, "PUT", "/francisco/api/payments/" + P, pay); await is(403, U, "PUT", `/francisco/api/payments/${P}/status`, { status: "approved" }); await is(403, U, "DELETE", "/francisco/api/payments/" + P);
await is(200, U, "PUT", `/francisco/api/files/${P}/${F}/0?type=image/png`, "AAAA");
await is(403, U, "PUT", `/francisco/api/files/${P}/${F}/0?type=image/png`, "BBBB"); // never replaced
await is(413, U, "PUT", `/francisco/api/files/${P}/${F}/1`, "A".repeat(500000)); // over the 1 MB limit
await is(403, U, "PUT", `/francisco/api/files/2026-12-01/${"c".repeat(32)}/0`, "AAAA"); // not a payment
await is(200, U, "GET", "/francisco/api/file/" + F); await is(403, U, "DELETE", "/francisco/api/file/" + F);
await roles({ add: true }); await is(403, U, "GET", "/francisco/api/file/" + F); // a payment's photo needs the Payments page

// which reports a user gets
const perms = async () => (await (await is(200, U, "GET", "/francisco/api/state")).json()).me.perms, reps = p => [p.report, p.repFull, p.repMonth, p.repWeek];
await roles({ report: true, repWeek: true, share: true });
assert.deepEqual(reps(await perms()), [true, false, false, true], "only the ticked report");
for (const m of ["GET", "PUT", "DELETE"]) await is(403, U, m, "/francisco/api/shares/2026-12", m === "PUT" ? "x" : undefined); // the link may hold the full report
await roles({ report: true, repFull: true, share: true }); await is(200, U, "GET", "/francisco/api/shares/2026-12");
await roles({ report: true }); assert.equal((await perms()).report, false, "no report ticked closes the Reports page");
env.USERS.db.prepare("UPDATE users SET perms = ? WHERE id = ?").run('{"report":true,"uploadMb":5}', id);
assert.deepEqual(reps(await perms()), [true, true, true, true], "users saved before this choice keep every report");
await roles({ add: true });

// share links: made per shop; a link from before the shops still opens Maligaya
for (const s of ["maligaya", "minuyan"]) {
  const { token } = await (await is(200, A, "PUT", `/${s}/api/shares/2026-12`, `<h1>${s}</h1>`)).json();
  assert.ok((await (await is(200, "", "GET", `/${s}/r/${token}`)).text()).includes(`<h1>${s}</h1>`));
  await is(s === "maligaya" ? 200 : 404, "", "GET", "/r/" + token); await is(404, "", "GET", "/francisco/r/" + token);
}

// reset password and turning a user off both sign the user out
await is(200, A, "PUT", `/api/admin/users/${id}/password`, { password: "password2" });
await is(401, U, "GET", "/francisco/api/state");
assert.equal((await login("ana", "password1", "francisco")).status, 401);
U = (await login("ana", "password2", "francisco")).cookie; await is(200, U, "GET", "/francisco/api/state");
await roles({ add: true }, false); await is(401, U, "GET", "/francisco/api/state");
assert.equal((await login("ana", "password2", "francisco")).status, 403);

// the admin's own account
const mine = b => call(A, "PUT", "/api/admin/account", { username: "boss", ...b });
assert.equal((await mine({ current: "wrong", password: "password3" })).status, 403);
const B = (await mine({ current: "first-pass", password: "password3" })).cookie;
await is(401, A, "GET", "/api/me"); await is(200, B, "GET", "/api/me");
assert.equal((await login("admin", "first-pass", "admin")).status, 401, "ADMIN_HASH works only while there is no admin");
assert.equal((await call(B, "PUT", "/api/admin/users/1", { username: "x", shops: [] })).status, 404, "the admin cannot be edited as a user");

// activity
const acts = (await (await is(200, B, "GET", "/api/admin/activity")).json()).activity.map(a => `${a.username}|${a.shop}|${a.action}`);
for (const t of ["ana|francisco|Added day 2 (2026-12)", "ana|francisco|Signed in", "admin||Created user ana", "admin||Reset the password of ana", "ana|francisco|Saved a payment"]) assert.ok(acts.includes(t), t);

// guessing is slowed down, per address
for (let i = 0; i < 10; i++) await login("boss", "guess" + i, "admin", "9");
assert.equal((await login("boss", "password3", "admin", "9")).status, 429);
assert.equal((await login("boss", "password3", "admin", "8")).status, 200);
console.log("access: sign-in, shops apart, roles and activity OK");
