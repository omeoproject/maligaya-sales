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
      return json({ months });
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
    return json({ error: "Not found." }, 404);
  },
};
