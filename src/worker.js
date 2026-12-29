"use strict";
import html from "../index.html";
import home from "../home.html";
import admin from "../admin.html";
import { putMonth, deleteMonth } from "./months.js";
import { putShare, getShare, deleteShare, sharePage } from "./shares.js";
import { SHOPS, PAGES, PERMS, json, can, maxBytes, sessionUser, login, logout, adminApi, allowed, log, actionText, monthDiff, onlyAdds, diffText, safeRecords } from "./users.js";

const DOC_PART = 1000000; // bytes; a D1 row holds 2 MB, so a file is stored in parts
const DOC_TYPES = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const PERM_NAME = Object.fromEntries(PERMS);
const page = body => new Response(body, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

// One shop's records. env.DB is that shop's own database, u the signed-in user (already checked by allowed()).
async function shopApi(req, env, path, url, u, note) {
    const method = req.method;
    if (path === "/api/state" && method === "GET") {
      const { results } = ["dash", "add", "records", "report"].some(k => can(u, k)) ? await env.DB.prepare("SELECT ym, data, rev FROM months").all() : { results: [] };
      const months = {}, revs = {}; for (const r of results) { months[r.ym] = JSON.parse(r.data); revs[r.ym] = r.rev; }
      const emp = await env.DB.prepare("SELECT name FROM employees ORDER BY name").all();
      const ty = await env.DB.prepare("SELECT name FROM expense_types ORDER BY name").all();
      const bk = await env.DB.prepare("SELECT name FROM banks ORDER BY rowid").all(); // in the order the owner added them
      return json({ me: { username: u.username, admin: u.admin, shops: u.shops, perms: u.perms }, months, revs, employees: emp.results.map(r => r.name), expenseTypes: ty.results.map(r => r.name), banks: bk.results.map(r => r.name) });
    }
    if (path === "/api/employees" && method === "PUT") {
      let names; try { names = await req.json(); } catch (e) { names = null; }
      if (!Array.isArray(names) || names.length > 100 || names.some(n => typeof n !== "string" || !n.trim() || n.length > 60)) return json({ error: "Bad employee list." }, 400);
      if (!u.admin && names.some(n => /[<>"]/.test(n))) return json({ error: "Please leave out < > and quotes." }, 400);
      await env.DB.batch([env.DB.prepare("DELETE FROM employees"), ...[...new Set(names.map(n => n.trim()))].map(n => env.DB.prepare("INSERT INTO employees (name) VALUES (?1)").bind(n))]);
      return json({ ok: true });
    }
    if (path === "/api/expense-types" && method === "PUT") {
      let names; try { names = await req.json(); } catch (e) { names = null; }
      if (!Array.isArray(names) || names.length > 50 || names.some(n => typeof n !== "string" || !n.trim() || n.length > 40)) return json({ error: "Bad expense type list." }, 400);
      if (!u.admin && names.some(n => /[<>"]/.test(n))) return json({ error: "Please leave out < > and quotes." }, 400);
      await env.DB.batch([env.DB.prepare("DELETE FROM expense_types"), ...[...new Set(names.map(n => n.trim()))].map(n => env.DB.prepare("INSERT INTO expense_types (name) VALUES (?1)").bind(n))]);
      return json({ ok: true });
    }
    if (path === "/api/banks" && method === "PUT") {
      let names; try { names = await req.json(); } catch (e) { names = null; }
      if (!Array.isArray(names) || names.length > 50 || names.some(n => typeof n !== "string" || !n.trim() || n.length > 40)) return json({ error: "Bad bank list." }, 400);
      if (!u.admin && names.some(n => /[<>"]/.test(n))) return json({ error: "Please leave out < > and quotes." }, 400);
      await env.DB.batch([env.DB.prepare("DELETE FROM banks"), ...[...new Set(names.map(n => n.trim()))].map(n => env.DB.prepare("INSERT INTO banks (name) VALUES (?1)").bind(n))]);
      return json({ ok: true });
    }
    const m = /^\/api\/months\/(\d{4}-\d{1,2})$/.exec(path);
    // a page opened before this check existed sends no from: it is refused until it is reloaded
    const from = (url.searchParams.get("from") ?? "none").split(","), stale = () => json({ error: "This month was changed by someone else." }, 409);
    if (m && method === "PUT") {
      const rev = url.searchParams.get("rev") || "";
      const body = await req.text();
      let now; try { now = JSON.parse(body); if (!now.days) throw 0; } catch (e) { return json({ error: "Bad month data." }, 400); }
      if (!u.admin && !safeRecords(now)) return json({ error: "Bad month data." }, 400);
      const old = await env.DB.prepare("SELECT data FROM months WHERE ym = ?1").bind(m[1]).first(), diff = monthDiff(old && JSON.parse(old.data), now);
      if (!can(u, "edit") && !can(u, "backupLoad") && !onlyAdds(diff)) return json({ error: "Your account can only add new days." }, 403);
      note.text = diffText(m[1], diff);
      if (url.searchParams.has("from") && !/^[a-f0-9]{8}$/.test(rev)) return json({ error: "Bad month data." }, 400);
      return await putMonth(env.DB, m[1], body, from, rev) ? json({ ok: true }) : stale();
    }
    if (m && method === "DELETE") {
      if (!await deleteMonth(env.DB, m[1], from)) return stale();
      await deleteShare(env.DB, m[1]); // the link of a deleted month stops working
      return json({ ok: true });
    }
    const sh = /^\/api\/shares\/(\d{4}-\d{1,2})$/.exec(path);
    if (sh && method === "GET") return json({ token: await getShare(env.DB, sh[1]) });
    if (sh && method === "PUT") {
      const report = await req.text();
      if (!report || report.length > 1000000) return json({ error: "Bad report." }, 400);
      return json({ token: await putShare(env.DB, sh[1], report) });
    }
    if (sh && method === "DELETE") {
      await deleteShare(env.DB, sh[1]);
      return json({ ok: true });
    }
    if (path === "/api/files" && method === "GET") {
      const ym = /^\d{4}-\d{2}$/.exec(url.searchParams.get("month") || "");
      if (!ym) return json({ error: "Bad month." }, 400);
      const { results } = await env.DB.prepare("SELECT id, day, name, type, kind FROM files WHERE day LIKE ?1 AND part = 0 ORDER BY day").bind(ym[0] + "-%").all();
      return json({ files: results });
    }
    const mv = /^\/api\/files-move\/(\d{4}-\d{2}-\d{2}|pay-[a-f0-9]{12})\/(\d{4}-\d{2}-\d{2})$/.exec(path); // fix a day's date, or move an old payment's receipts onto its day
    if (mv && method === "POST") {
      await env.DB.prepare("UPDATE files SET day = ?2 WHERE day = ?1").bind(mv[1], mv[2]).run();
      return json({ ok: true });
    }
    // key is a day (2026-11-07), a salary payment ("pay-" + 12 hex), an owner contribution ("abo-" + 12 hex) or a co-owner expense ("cex-" + 12 hex) or a payment to approve ("pmt-" + 12 hex)
    const f = /^\/api\/files\/(\d{4}-\d{2}-\d{2}|pay-[a-f0-9]{12}|abo-[a-f0-9]{12}|wk-\d{4}-\d{2}-\d{1,2}|cex-[a-f0-9]{12}|shr-[a-f0-9]{12}|pmt-[a-f0-9]{12})(?:\/([a-f0-9]{32})\/(\d{1,2}))?$/.exec(path);
    if (f && method === "GET" && !f[2]) {
      const { results } = await env.DB.prepare("SELECT id, name, type, kind FROM files WHERE day = ?1 AND part = 0").bind(f[1]).all();
      return json({ files: results });
    }
    if (f && method === "PUT" && f[2]) {
      const part = +f[3], data = await req.text();
      if (part > 12 || !data || data.length > 1100000) return json({ error: "Bad file part." }, 400);
      if ((part * 1000000 + data.length) * 0.75 > maxBytes(u) + 3) return json({ error: "That file is too big." }, 413); // base64 is 4/3 of the file; the page sends parts of 1000000
      const name = (url.searchParams.get("name") || "file").slice(0, 100), type = url.searchParams.get("type") || "", kind = ["expense", "other"].includes(url.searchParams.get("kind")) ? url.searchParams.get("kind") : "income";
      await env.DB.prepare("INSERT OR REPLACE INTO files (id, part, day, name, type, data, kind) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)").bind(f[2], part, f[1], part ? null : name, part ? null : type, data, kind).run();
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
    if (g && method === "PUT") { // change the type of a saved file
      const kind = ["expense", "other"].includes(url.searchParams.get("kind")) ? url.searchParams.get("kind") : "income";
      await env.DB.prepare("UPDATE files SET kind = ?2 WHERE id = ?1").bind(g[1], kind).run();
      return json({ ok: true });
    }
    if (g && method === "DELETE") {
      await env.DB.prepare("DELETE FROM files WHERE id = ?1").bind(g[1]).run();
      return json({ ok: true });
    }
    if (path === "/api/documents" && method === "GET") {
      const { results } = await env.DB.prepare("SELECT id, title, name, type, size, created_at FROM documents ORDER BY created_at DESC, rowid DESC").all();
      return json({ documents: results });
    }
    if (path === "/api/documents" && method === "POST") {
      const name = (url.searchParams.get("name") || "").slice(0, 150), title = (url.searchParams.get("title") || "").slice(0, 100).trim() || name;
      const ext = (/\.([a-z0-9]+)$/i.exec(name) || [])[1]?.toLowerCase();
      if (!DOC_TYPES[ext]) return json({ error: "Only PDF, JPG, PNG and DOCX files can be uploaded." }, 400);
      const bytes = await req.arrayBuffer();
      if (!bytes.byteLength) return json({ error: "That file is empty." }, 400);
      if (bytes.byteLength > maxBytes(u)) return json({ error: `That file is too big. The limit is ${maxBytes(u) / 1024 / 1024} MB per file.` }, 413);
      const id = crypto.randomUUID().replace(/-/g, "");
      const b = new Uint8Array(bytes), parts = [];
      for (let i = 0; i < b.length; i += DOC_PART) { // btoa in small slices: spreading 1 MB into fromCharCode overflows the stack
        let bin = ""; for (let j = i; j < Math.min(i + DOC_PART, b.length); j += 8192) bin += String.fromCharCode(...b.subarray(j, Math.min(j + 8192, i + DOC_PART, b.length)));
        parts.push(env.DB.prepare("INSERT INTO document_parts (id, part, data) VALUES (?1, ?2, ?3)").bind(id, i / DOC_PART, btoa(bin)));
      }
      await env.DB.batch([env.DB.prepare("INSERT INTO documents (id, title, name, type, size) VALUES (?1, ?2, ?3, ?4, ?5)").bind(id, title, name, DOC_TYPES[ext], b.length), ...parts]);
      return json({ ok: true, id });
    }
    const d = /^\/api\/documents\/([a-f0-9]{32})$/.exec(path);
    if (d && method === "GET") {
      const r = await env.DB.prepare("SELECT name, type FROM documents WHERE id = ?1").bind(d[1]).first();
      if (!r) return json({ error: "Not found." }, 404);
      const { results } = await env.DB.prepare("SELECT data FROM document_parts WHERE id = ?1 ORDER BY part").bind(d[1]).all();
      // PDFs and images open in the browser; DOCX (and ?download=1) is saved instead. nosniff stops anything running as a page.
      const inline = r.type !== DOC_TYPES.docx && !url.searchParams.has("download");
      return new Response(new Blob(results.map(p => unb64(p.data))), { headers: { "Content-Type": r.type, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(r.name)}` } });
    }
    if (d && method === "DELETE") {
      await env.DB.batch([env.DB.prepare("DELETE FROM document_parts WHERE id = ?1").bind(d[1]), env.DB.prepare("DELETE FROM documents WHERE id = ?1").bind(d[1])]);
      return json({ ok: true });
    }
    if (path === "/api/coexp" && method === "GET") {
      const [e, fl] = await Promise.all([
        env.DB.prepare("SELECT id, name, amount, date, note FROM coowner_expenses ORDER BY date DESC, created_at DESC, rowid DESC").all(),
        env.DB.prepare("SELECT id, day, name, type, kind FROM files WHERE day LIKE 'cex-%' AND part = 0").all()]);
      return json({ expenses: e.results, files: fl.results });
    }
    const x = /^\/api\/coexp\/(cex-[a-f0-9]{12})$/.exec(path);
    if (x && method === "PUT") {
      let b; try { b = await req.json(); } catch (e) { b = {}; }
      const name = String(b.name || "").trim(), note = String(b.note || "").trim(), amount = Number(b.amount);
      if (!name || name.length > 60 || note.length > 200 || !(amount > 0 && amount < 1e9) || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return json({ error: "Bad expense." }, 400);
      await env.DB.prepare("INSERT INTO coowner_expenses (id, name, amount, date, note) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO UPDATE SET name = ?2, amount = ?3, date = ?4, note = ?5").bind(x[1], name, amount, b.date, note).run();
      return json({ ok: true });
    }
    if (x && method === "DELETE") {
      await env.DB.batch([env.DB.prepare("DELETE FROM files WHERE day = ?1").bind(x[1]), env.DB.prepare("DELETE FROM coowner_expenses WHERE id = ?1").bind(x[1])]);
      return json({ ok: true });
    }
    if (path === "/api/payments" && method === "GET") {
      const [p, fl] = await Promise.all([
        env.DB.prepare("SELECT id, date, amount, source, dest, ref, note, status, decided_at FROM payments ORDER BY date DESC, created_at DESC, rowid DESC").all(),
        env.DB.prepare("SELECT id, day, name, type, kind FROM files WHERE day LIKE 'pmt-%' AND part = 0").all()]);
      return json({ payments: p.results, files: fl.results });
    }
    const y = /^\/api\/payments\/(pmt-[a-f0-9]{12})(\/status)?$/.exec(path);
    if (y && y[2] && method === "PUT") {
      let b; try { b = await req.json(); } catch (e) { b = {}; }
      if (!["pending", "approved", "rejected"].includes(b?.status)) return json({ error: "Bad status." }, 400);
      const r = await env.DB.prepare("UPDATE payments SET status = ?2, decided_at = CASE ?2 WHEN 'pending' THEN NULL ELSE datetime('now') END WHERE id = ?1").bind(y[1], b.status).run();
      return r.meta.changes ? json({ ok: true }) : json({ error: "Not found." }, 404);
    }
    if (y && !y[2] && method === "PUT") { // changing a payment puts it back to pending, so an approval always covers the details shown
      let b; try { b = await req.json(); } catch (e) { b = {}; }
      const t = k => String(b?.[k] || "").trim(), amount = Number(b?.amount);
      if (!(amount > 0 && amount < 1e9) || !/^\d{4}-\d{2}-\d{2}$/.test(t("date")) || !t("source") || !t("dest") || t("source").length > 40 || t("dest").length > 40 || t("ref").length > 40 || t("note").length > 200) return json({ error: "Bad payment." }, 400);
      await env.DB.prepare("INSERT INTO payments (id, date, amount, source, dest, ref, note) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(id) DO UPDATE SET date = ?2, amount = ?3, source = ?4, dest = ?5, ref = ?6, note = ?7, status = 'pending', decided_at = NULL").bind(y[1], t("date"), amount, t("source"), t("dest"), t("ref"), t("note")).run();
      return json({ ok: true });
    }
    if (y && !y[2] && method === "DELETE") {
      await env.DB.batch([env.DB.prepare("DELETE FROM files WHERE day = ?1").bind(y[1]), env.DB.prepare("DELETE FROM payments WHERE id = ?1").bind(y[1])]);
      return json({ ok: true });
    }
    return json({ error: "Not found." }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname, method = req.method;
    const DBS = { francisco: env.DB_FRANCISCO, maligaya: env.DB, minuyan: env.DB_MINUYAN };
    if (path === "/") return page(home);
    if (path === "/admin") return page(admin);
    if (path === "/api/login" && method === "POST") return login(req, env);
    if (path === "/api/logout" && method === "POST") return logout(req, env);
    if (path === "/api/me") { const u = await sessionUser(req, env); return u ? json({ username: u.username, admin: u.admin, shops: u.shops }) : json({ error: "Please sign in." }, 401); }
    if (path.startsWith("/api/admin/")) {
      const u = await sessionUser(req, env);
      return !u ? json({ error: "Please sign in." }, 401) : u.admin ? adminApi(req, env, u, path, url) : json({ error: "Only the admin can do this." }, 403);
    }
    // a shared monthly report, open to anyone who has the link; links made before there were three shops have no shop name
    const s = /^\/(?:(francisco|maligaya|minuyan)\/)?r\/([a-f0-9]{32})$/.exec(path), shared = s && (s[1] || "maligaya");
    if (s && method === "GET") return sharePage(DBS[shared], s[2], /<style>[\s\S]*?<\/style>/.exec(html)[0], SHOPS[shared]);

    const [, shop, sub] = /^\/(francisco|maligaya|minuyan)(\/.*)?$/.exec(path) || [];
    if (!shop) return new Response("Not found", { status: 404 });
    if (!sub) return Response.redirect(url.origin + "/" + shop + "/", 302); // the page's own addresses are relative to /shop/
    if (sub === "/") return page(html);
    if (!sub.startsWith("/api/")) return new Response("Not found", { status: 404 });
    const u = await sessionUser(req, env);
    if (!u) return json({ error: "Please sign in." }, 401);
    if (!u.shops.includes(shop) || !await allowed(u, method, sub, DBS[shop])) return json({ error: "Your account is not allowed to do this." }, 403);
    if (sub === "/api/ping") { // keeps "online now" right; with a page name it is also listed
      const name = PAGES[url.searchParams.get("page")];
      if (name && can(u, name)) await log(env, u, shop, "Opened " + PERM_NAME[name]);
      return json({ ok: true });
    }
    const note = {}, res = await shopApi(req, { DB: DBS[shop] }, sub, url, u, note), text = note.text || actionText(method, sub, url);
    if (res.ok && text) await log(env, u, shop, text).catch(() => {}); // the change is saved already, so a failed log line must not look like a failed save
    return res;
  },
};
