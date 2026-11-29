"use strict";
import html from "../index.html";

const DAYS30 = 30 * 24 * 3600;
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const json = (o, status = 200, headers = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });

// ADMIN_HASH secret looks like "iterations:salt:hash" (see scripts/make-hash.mjs)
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

const hmac = async (secret, msg) => {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
};
async function makeCookie(env) {
  const exp = Math.floor(Date.now() / 1000) + DAYS30;
  const sig = b64(await hmac(env.SESSION_SECRET, "admin." + exp));
  return `session=${exp}.${encodeURIComponent(sig)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${DAYS30}`;
}
async function loggedIn(req, env) {
  const m = /(?:^|;\s*)session=(\d+)\.([^;]+)/.exec(req.headers.get("Cookie") || "");
  if (!m || +m[1] < Date.now() / 1000) return false;
  return same(await hmac(env.SESSION_SECRET, "admin." + m[1]), unb64(decodeURIComponent(m[2])));
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname, method = req.method;

    if (!path.startsWith("/api/")) {
      if (path !== "/") return new Response("Not found", { status: 404 });
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }

    if (path === "/api/login" && method === "POST") {
      let b; try { b = await req.json(); } catch (e) { b = {}; }
      // always run the hash so a wrong username takes as long as a wrong password
      const ok = await passwordOk(String(b.password || ""), env.ADMIN_HASH);
      if (!ok || b.username !== "admin") return json({ error: "Wrong username or password." }, 401);
      return json({ ok: true }, 200, { "Set-Cookie": await makeCookie(env) });
    }
    if (path === "/api/logout" && method === "POST")
      return json({ ok: true }, 200, { "Set-Cookie": "session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0" });

    if (!(await loggedIn(req, env))) return json({ error: "Please sign in." }, 401);

    if (path === "/api/state" && method === "GET") {
      const { results } = await env.DB.prepare("SELECT ym, data FROM months").all();
      const months = {}; for (const r of results) months[r.ym] = JSON.parse(r.data);
      const emp = await env.DB.prepare("SELECT name FROM employees ORDER BY name").all();
      return json({ months, employees: emp.results.map(r => r.name) });
    }
    if (path === "/api/employees" && method === "PUT") {
      let names; try { names = await req.json(); } catch (e) { names = null; }
      if (!Array.isArray(names) || names.length > 100 || names.some(n => typeof n !== "string" || !n.trim() || n.length > 60)) return json({ error: "Bad employee list." }, 400);
      await env.DB.batch([env.DB.prepare("DELETE FROM employees"), ...[...new Set(names.map(n => n.trim()))].map(n => env.DB.prepare("INSERT INTO employees (name) VALUES (?1)").bind(n))]);
      return json({ ok: true });
    }
    const m = /^\/api\/months\/(\d{4}-\d{1,2})$/.exec(path);
    if (m && method === "PUT") {
      const body = await req.text();
      try { if (!JSON.parse(body).days) throw 0; } catch (e) { return json({ error: "Bad month data." }, 400); }
      await env.DB.prepare("INSERT INTO months (ym, data) VALUES (?1, ?2) ON CONFLICT(ym) DO UPDATE SET data = ?2, updated_at = datetime('now')").bind(m[1], body).run();
      return json({ ok: true });
    }
    if (m && method === "DELETE") {
      await env.DB.prepare("DELETE FROM months WHERE ym = ?1").bind(m[1]).run();
      return json({ ok: true });
    }
    if (path === "/api/files" && method === "GET") {
      const ym = /^\d{4}-\d{2}$/.exec(url.searchParams.get("month") || "");
      if (!ym) return json({ error: "Bad month." }, 400);
      const { results } = await env.DB.prepare("SELECT id, day, name, type FROM files WHERE day LIKE ?1 AND part = 0 ORDER BY day").bind(ym[0] + "-%").all();
      return json({ files: results });
    }
    // key is a day (2026-11-07) or a salary payment ("pay-" + 12 hex)
    const f = /^\/api\/files\/(\d{4}-\d{2}-\d{2}|pay-[a-f0-9]{12})(?:\/([a-f0-9]{32})\/(\d{1,2}))?$/.exec(path);
    if (f && method === "GET" && !f[2]) {
      const { results } = await env.DB.prepare("SELECT id, name, type FROM files WHERE day = ?1 AND part = 0").bind(f[1]).all();
      return json({ files: results });
    }
    if (f && method === "PUT" && f[2]) {
      const part = +f[3], data = await req.text();
      if (part > 12 || !data || data.length > 1100000) return json({ error: "Bad file part." }, 400);
      const name = (url.searchParams.get("name") || "file").slice(0, 100), type = url.searchParams.get("type") || "";
      await env.DB.prepare("INSERT OR REPLACE INTO files (id, part, day, name, type, data) VALUES (?1, ?2, ?3, ?4, ?5, ?6)").bind(f[2], part, f[1], part ? null : name, part ? null : type, data).run();
      return json({ ok: true });
    }
    const g = /^\/api\/file\/([a-f0-9]{32})$/.exec(path);
    if (g && method === "GET") {
      const { results } = await env.DB.prepare("SELECT name, type, data FROM files WHERE id = ?1 ORDER BY part").bind(g[1]).all();
      if (!results.length) return json({ error: "Not found." }, 404);
      const bytes = new Blob(results.map(r => unb64(r.data)));
      // only images and PDFs are shown in the browser; nosniff stops anything else from running as a page
      const type = /^(image\/(png|jpeg|gif|webp)|application\/pdf)$/.test(results[0].type) ? results[0].type : "application/octet-stream";
      return new Response(bytes, { headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" } });
    }
    if (g && method === "DELETE") {
      await env.DB.prepare("DELETE FROM files WHERE id = ?1").bind(g[1]).run();
      return json({ ok: true });
    }
    return json({ error: "Not found." }, 404);
  },
};
