// Sign-in, users, roles and the activity log. All of it lives in the USERS database, apart from the shops' records.
export const SHOPS = { francisco: "Francisco", maligaya: "Maligaya", minuyan: "Minuyan" };
export const PERMS = [ // [key, what the admin reads, group]
  ["dash", "Dashboard", "Pages"], ["add", "Add Sales", "Pages"], ["payments", "Payments", "Pages"], ["records", "Records", "Pages"], ["report", "Reports", "Pages"],
  ["setups", "Setups", "Pages"], ["docs", "Documents", "Pages"], ["coexp", "Co-owner Expenses", "Pages"], ["coreport", "Co-owner Report", "Pages"],
  ["repFull", "Full report", "Reports this user can see"], ["repMonth", "Monthly report", "Reports this user can see"], ["repWeek", "Weekly report", "Reports this user can see"],
  ["upload", "Upload photos and files", "Photos and files"], ["delFile", "Delete photos and files", "Photos and files"],
  ["edit", "Change or delete what is already saved", "Records"], ["delMonth", "Delete a whole month", "Records"], ["approve", "Approve or reject payments", "Records"],
  ["share", "Make public report links (needs Full report)", "Records"], ["backupSave", "Save backup", "Backup"], ["backupLoad", "Load backup (replaces records)", "Backup"],
];
const REPORTS = ["repFull", "repMonth", "repWeek"];
export const MAX_MB = 5, PAGES = { Dash: "dash", Paste: "add", Pm: "payments", Records: "records", Report: "report", Emp: "setups", Docs: "docs", Cx: "coexp", CxR: "coreport" };
export const can = (u, k) => u.admin || !!u.perms[k];
export const maxBytes = u => (u.admin ? MAX_MB : u.perms.uploadMb) * 1024 * 1024;

const DAYS30 = 30 * 24 * 3600, enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const json = (o, status = 200, headers = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });
const bodyOf = async req => { try { return await req.json() || {}; } catch (e) { return {}; } };

// a stored password looks like "iterations:salt:hash" (same as scripts/make-hash.mjs)
async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, key, 256));
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
async function passwordOk(password, stored) {
  const [it, salt, hash] = stored.split(":");
  return same(await pbkdf2(password, unb64(salt), +it), unb64(hash));
}
async function makeHash(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `100000:${b64(salt)}:${b64(await pbkdf2(password, salt, 100000))}`; // 100000 is the most Workers allows
}

const hmac = async (secret, msg) => {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
};
async function makeCookie(env, row) {
  const msg = `${Math.floor(Date.now() / 1000) + DAYS30}.${row.id}.${row.session}`;
  return `session=${msg}.${encodeURIComponent(b64(await hmac(env.SESSION_SECRET, "user." + msg)))}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${DAYS30}`;
}
const ALL_REPORTS = Object.fromEntries(REPORTS.map(k => [k, true])); // users saved before reports could be chosen keep all of them
const publicUser = r => ({ id: r.id, username: r.username, admin: !!r.is_admin, active: !!r.active, last_seen: r.last_seen, shops: r.is_admin ? Object.keys(SHOPS) : JSON.parse(r.shops), perms: { ...ALL_REPORTS, ...JSON.parse(r.perms) } });

export async function sessionUser(req, env) { // read from the database on every request, so a changed role or a turned-off user counts at once
  const m = /(?:^|;\s*)session=((\d+)\.(\d+)\.(\d+))\.([^;]+)/.exec(req.headers.get("Cookie") || "");
  if (!m || +m[2] < Date.now() / 1000) return null;
  let sig; try { sig = unb64(decodeURIComponent(m[5])); } catch (e) { return null; }
  if (!same(await hmac(env.SESSION_SECRET, "user." + m[1]), sig)) return null;
  const r = await env.USERS.prepare("SELECT * FROM users WHERE id = ?1 AND session = ?2 AND active = 1").bind(+m[3], +m[4]).first();
  if (!r) return null;
  if (!r.last_seen || Date.now() - Date.parse(r.last_seen.replace(" ", "T") + "Z") > 60000) await env.USERS.prepare("UPDATE users SET last_seen = datetime('now') WHERE id = ?1").bind(r.id).run();
  return publicUser(r);
}
export const log = (env, u, shop, action, ip = null) =>
  env.USERS.prepare("INSERT INTO activity (user_id, username, shop, action, ip) VALUES (?1, ?2, ?3, ?4, ?5)").bind(u.id ?? null, u.username, shop, action.slice(0, 200), ip).run();

export async function login(req, env) {
  const b = await bodyOf(req), username = String(b.username || "").trim().toLowerCase().slice(0, 30), password = String(b.password || "").slice(0, 200), ip = req.headers.get("CF-Connecting-IP") || "local";
  const fails = await env.USERS.prepare("SELECT count(*) AS n FROM activity WHERE ip = ?1 AND at > datetime('now', '-15 minutes')").bind(ip).first();
  if (fails.n >= 10) return json({ error: "Too many wrong tries. Please wait 15 minutes." }, 429);
  let row = await env.USERS.prepare("SELECT * FROM users WHERE username = ?1").bind(username).first();
  // the first sign-in: no admin yet, so "admin" with the ADMIN_HASH password becomes the admin account
  const first = !row && username === "admin" && !(await env.USERS.prepare("SELECT 1 AS x FROM users WHERE is_admin = 1").first());
  // always run the hash so a wrong username takes as long as a wrong password
  const ok = await passwordOk(password, row ? row.hash : env.ADMIN_HASH);
  if (!ok || !(row || first)) {
    await log(env, { id: row?.id, username: row ? username : "(unknown user)" }, "", "Wrong username or password", ip);
    return json({ error: "Wrong username or password." }, 401);
  }
  if (first) {
    await env.USERS.prepare("INSERT OR IGNORE INTO users (username, hash, is_admin) VALUES ('admin', ?1, 1)").bind(env.ADMIN_HASH).run();
    row = await env.USERS.prepare("SELECT * FROM users WHERE is_admin = 1").first();
  }
  if (!row.active) return json({ error: "This account is turned off. Please ask the admin." }, 403);
  const u = publicUser(row), shop = Object.hasOwn(SHOPS, b.shop) ? b.shop : "";
  if (shop ? !u.shops.includes(shop) : !u.admin) return json({ error: shop ? `This account cannot open ${SHOPS[shop]}.` : "This is not the admin account." }, 403);
  await log(env, u, shop, "Signed in");
  return json({ ok: true }, 200, { "Set-Cookie": await makeCookie(env, row) });
}
export async function logout(req, env) {
  const u = await sessionUser(req, env); if (u) await log(env, u, "", "Signed out");
  return json({ ok: true }, 200, { "Set-Cookie": "session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0" });
}

const cleanPerms = p => ({ ...Object.fromEntries(PERMS.map(([k]) => [k, p?.[k] === true])), report: p?.report === true && REPORTS.some(k => p[k] === true), uploadMb: Math.min(MAX_MB, Math.max(1, Math.round(+p?.uploadMb) || MAX_MB)) });
const cleanShops = s => Object.keys(SHOPS).filter(k => Array.isArray(s) && s.includes(k));
const nameOk = n => /^[a-z0-9._-]{3,30}$/.test(n), NAME_ERR = "Username: 3 to 30 letters, numbers, dot, dash or underscore. No spaces.";
const pwOk = p => p.length >= 8 && p.length <= 200, PW_ERR = "The password needs at least 8 characters.";

export async function adminApi(req, env, me, path, url) {
  const D = env.USERS, method = req.method;
  if (path === "/api/admin/users" && method === "GET") {
    const { results } = await D.prepare("SELECT u.*, (SELECT count(*) FROM activity a WHERE a.user_id = u.id AND a.at > datetime('now', '-30 days')) AS actions FROM users u ORDER BY is_admin DESC, username").all();
    return json({ users: results.map(r => ({ ...publicUser(r), actions: r.actions })), perms: PERMS, shops: SHOPS, maxMb: MAX_MB });
  }
  if (path === "/api/admin/activity" && method === "GET") { // newest first, 100 at a time
    const user = +url.searchParams.get("user") || null, before = +url.searchParams.get("before") || null;
    const { results } = await D.prepare("SELECT id, at, username, shop, action FROM activity WHERE (?1 IS NULL OR user_id = ?1) AND (?2 IS NULL OR id < ?2) ORDER BY id DESC LIMIT 100").bind(user, before).all();
    return json({ activity: results });
  }
  const b = await bodyOf(req), username = String(b.username || "").trim().toLowerCase(), password = String(b.password || "");
  const taken = async id => !!(await D.prepare("SELECT 1 AS x FROM users WHERE username = ?1 AND id <> ?2").bind(username, id).first());
  if (path === "/api/admin/users" && method === "POST") {
    if (!nameOk(username)) return json({ error: NAME_ERR }, 400);
    if (!pwOk(password)) return json({ error: PW_ERR }, 400);
    if (await taken(0)) return json({ error: "That username is already used." }, 409);
    await D.prepare("INSERT INTO users (username, hash, shops, perms) VALUES (?1, ?2, ?3, ?4)").bind(username, await makeHash(password), JSON.stringify(cleanShops(b.shops)), JSON.stringify(cleanPerms(b.perms))).run();
    await log(env, me, "", `Created user ${username}`);
    return json({ ok: true });
  }
  if (path === "/api/admin/account" && method === "PUT") { // the admin's own username and password
    const row = await D.prepare("SELECT * FROM users WHERE id = ?1").bind(me.id).first();
    if (!await passwordOk(String(b.current || ""), row.hash)) return json({ error: "The current password is wrong." }, 403);
    if (!nameOk(username)) return json({ error: NAME_ERR }, 400);
    if (password && !pwOk(password)) return json({ error: PW_ERR }, 400);
    if (await taken(me.id)) return json({ error: "That username is already used." }, 409);
    const next = await D.prepare("UPDATE users SET username = ?2, hash = ?3, session = session + ?4 WHERE id = ?1 RETURNING *").bind(me.id, username, password ? await makeHash(password) : row.hash, password ? 1 : 0).first();
    await log(env, me, "", password ? "Changed the admin password" : "Changed the admin account");
    return json({ ok: true }, 200, { "Set-Cookie": await makeCookie(env, next) });
  }
  const m = /^\/api\/admin\/users\/(\d{1,9})(\/password)?$/.exec(path);
  if (m && method === "PUT") {
    const row = await D.prepare("SELECT * FROM users WHERE id = ?1 AND is_admin = 0").bind(+m[1]).first();
    if (!row) return json({ error: "User not found." }, 404);
    if (m[2]) {
      if (!pwOk(password)) return json({ error: PW_ERR }, 400);
      await D.prepare("UPDATE users SET hash = ?2, session = session + 1 WHERE id = ?1").bind(row.id, await makeHash(password)).run();
      await log(env, me, "", `Reset the password of ${row.username}`);
      return json({ ok: true });
    }
    if (!nameOk(username)) return json({ error: NAME_ERR }, 400);
    if (await taken(row.id)) return json({ error: "That username is already used." }, 409);
    const active = b.active === false ? 0 : 1;
    await D.prepare("UPDATE users SET username = ?2, shops = ?3, perms = ?4, active = ?5, session = session + ?6 WHERE id = ?1").bind(row.id, username, JSON.stringify(cleanShops(b.shops)), JSON.stringify(cleanPerms(b.perms)), active, active ? 0 : 1).run();
    await log(env, me, "", active === row.active ? `Changed the roles of ${username}` : `Turned ${active ? "on" : "off"} user ${username}`);
    return json({ ok: true });
  }
  return json({ error: "Not found." }, 404);
}

/* ---------- what a user may do in a shop ---------- */
const filePage = (u, key) => key.startsWith("pmt-") ? can(u, "payments") : key.startsWith("cex-") ? can(u, "coexp") || can(u, "coreport") : can(u, "add") || can(u, "records");
export async function allowed(u, method, path, DB) { // anything not listed here is refused
  if (u.admin) return true;
  const ok = k => can(u, k), get = method === "GET", p = path.slice(5), has = async (sql, ...a) => !!(await DB.prepare(sql).bind(...a).first());
  if (p === "state" || p === "ping") return get;
  if (["employees", "expense-types", "banks"].includes(p)) return ok("setups");
  if (p.startsWith("months/")) return method === "DELETE" ? ok("delMonth") || ok("backupLoad") : ok("add") || ok("records") || ok("backupLoad");
  if (p.startsWith("shares/")) return ok("report") && ok("repFull") && (get || ok("share")); // a month has one link and it may hold the full report
  if (p.startsWith("files-move/")) return ok("records") && ok("edit");
  if (p === "documents" || p.startsWith("documents/")) return ok("docs") && (get || ok(method === "DELETE" ? "delFile" : "upload"));
  if (p === "coexp") return ok("coexp") || ok("coreport");
  if (p.startsWith("coexp/")) return ok("coexp") && (ok("edit") || (method === "PUT" && !await has("SELECT 1 AS x FROM coowner_expenses WHERE id = ?1", p.slice(6))));
  if (p === "payments") return ok("payments");
  if (/^payments\/[^/]+\/status$/.test(p)) return ok("payments") && ok("approve");
  if (p.startsWith("payments/")) return ok("payments") && (ok("edit") || (method === "PUT" && !await has("SELECT 1 AS x FROM payments WHERE id = ?1", p.slice(9))));
  if (p === "files") return ok("add") || ok("records");
  if (p.startsWith("files/")) {
    const [, key, id, part] = p.split("/");
    if (!filePage(u, key)) return false;
    return get || (ok("upload") && (ok("delFile") || !await has("SELECT 1 AS x FROM files WHERE id = ?1 AND part = ?2", id, +part))); // a saved file is never replaced without the delete role
  }
  if (p.startsWith("file/")) {
    const f = await DB.prepare("SELECT day FROM files WHERE id = ?1 LIMIT 1").bind(p.slice(5)).first();
    return !f || (filePage(u, f.day) && (get || ok(method === "DELETE" ? "delFile" : "upload")));
  }
  return false;
}

const J = JSON.stringify, rest = m => J(Object.entries(m || {}).filter(([k, v]) => k !== "days" && J(v) !== "[]" && J(v) !== "{}").sort());
export function monthDiff(old, now) { // which days a save adds, changes or removes; other = weeks, salary, contributions or shares
  const a = old?.days || {}, b = now.days, k = Object.keys;
  return { added: k(b).filter(d => !(d in a)), changed: k(b).filter(d => d in a && J(a[d]) !== J(b[d])), removed: k(a).filter(d => !(d in b)), other: !!old && rest(old) !== rest(now) };
}
export const onlyAdds = d => !d.changed.length && !d.removed.length && !d.other;
export function diffText(ym, d) {
  const t = [["Added", d.added], ["Changed", d.changed], ["Deleted", d.removed]].filter(x => x[1].length).map(([w, l]) => `${w} day ${l.join(", ")}`);
  if (d.other) t.push("Changed weeks, salary, contributions or shares");
  return `${t.join("; ") || "Saved"} (${ym})`;
}
// Records are drawn on the admin's screen too, so a user may not save HTML in them. Quotes are fine in the text boxes, which the page escapes.
const TEXT = ["note", "name", "label", "n", "e", "a", "t", "s", "type", "src"];
export function safeRecords(v, key = "") {
  if (typeof v === "string") return !/<[a-z!/?]/i.test(v) && (TEXT.includes(key) || !/["<>]/.test(v));
  if (v && typeof v === "object") return Object.entries(v).every(([k, x]) => !/<[a-z!/?]/i.test(k) && safeRecords(x, Array.isArray(v) ? key : k));
  return true;
}
export function actionText(method, path, url) { // what the activity list says about a change ("" = not worth a line)
  const p = path.slice(5), del = method === "DELETE", id = p.split("/")[1], q = k => (url.searchParams.get(k) || "").slice(0, 80);
  if (method === "GET") return "";
  if (p === "employees") return "Changed the employee list";
  if (p === "expense-types") return "Changed the expense types";
  if (p === "banks") return "Changed the bank list";
  if (p.startsWith("months/")) return del ? `Deleted the whole month ${id}` : ""; // a saved month is described by diffText
  if (p.startsWith("shares/")) return `${del ? "Stopped sharing" : "Shared"} the report of ${id}`;
  if (p.startsWith("files-move/")) return `Moved files to ${p.split("/")[2]}`;
  if (p.startsWith("files/")) return p.endsWith("/0") ? `Uploaded ${q("name") || "a file"} (${/^\d/.test(id) ? id : { pmt: "payment", cex: "co-owner expense", abo: "contribution", shr: "share sent", pay: "salary payment" }[id.slice(0, 3)] || "week"})` : "";
  if (p.startsWith("file/")) return del ? "Deleted a file" : "Changed a file's type";
  if (p.startsWith("documents")) return del ? "Deleted a document" : `Uploaded document ${q("title") || q("name")}`;
  if (p.startsWith("coexp/")) return del ? "Deleted a co-owner expense" : "Saved a co-owner expense";
  if (p.endsWith("/status")) return "Changed a payment's approval";
  if (p.startsWith("payments/")) return del ? "Deleted a payment" : "Saved a payment";
  return "";
}
