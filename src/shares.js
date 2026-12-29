// Share links for the monthly report. Whoever has the link can read that one report without signing in.
export async function putShare(DB, ym, html) { // sharing a month again keeps its link
  const token = crypto.randomUUID().replace(/-/g, "");
  return (await DB.prepare("INSERT INTO shares (ym, token, html) VALUES (?1, ?2, ?3) ON CONFLICT(ym) DO UPDATE SET html = ?3 RETURNING token").bind(ym, token, html).first()).token;
}
export const getShare = async (DB, ym) => (await DB.prepare("SELECT token FROM shares WHERE ym = ?1").bind(ym).first())?.token ?? null;
export const deleteShare = (DB, ym) => DB.prepare("DELETE FROM shares WHERE ym = ?1").bind(ym).run();

export async function sharePage(DB, token, style, shop = "Maligaya") { // style = the app's own <style>, so the shared report looks and prints the same
  const r = await DB.prepare("SELECT html FROM shares WHERE token = ?1").bind(token).first();
  const body = r ? `<div id="report" class="report">${r.html}</div>` : "<p>This link is no longer available. Please ask the owner for a new one.</p>";
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${shop} Sales Report</title>${style}<style>:root{color-scheme:light}body{background:#fff;color:#000}.report{border:0}</style></head><body>${body}</body></html>`, {
    status: r ? 200 : 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer",
      // the saved copy is only ever shown: no script can run in it and it can send nothing out
      "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}
