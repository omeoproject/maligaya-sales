// Month writes. from = the revs the browser's copy may be based on ("" = no such month yet). false = someone else changed it.
// The browser picks the new rev, so it can recognise its own save when the answer got lost on the way.
export async function putMonth(DB, ym, data, from, rev) {
  const u = await DB.prepare("UPDATE months SET data = ?2, rev = ?3, updated_at = datetime('now') WHERE ym = ?1 AND rev IN (SELECT value FROM json_each(?4))").bind(ym, data, rev, JSON.stringify(from)).run();
  if (u.meta.changes || !from.includes("")) return u.meta.changes > 0;
  return (await DB.prepare("INSERT INTO months (ym, data, rev) VALUES (?1, ?2, ?3) ON CONFLICT(ym) DO NOTHING").bind(ym, data, rev).run()).meta.changes > 0;
}
export async function deleteMonth(DB, ym, from) { // a month that is already gone counts as deleted
  await DB.prepare("DELETE FROM months WHERE ym = ?1 AND rev IN (SELECT value FROM json_each(?2))").bind(ym, JSON.stringify(from)).run();
  return !(await DB.prepare("SELECT 1 FROM months WHERE ym = ?1").bind(ym).first());
}
