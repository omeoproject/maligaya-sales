// Checks that the guided tour covers every page and only shows what the user's roles allow. Run: node test/tour.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PERMS } from "../src/users.js";
const html = readFileSync("index.html", "utf8");
const pick = re => re.exec(html)[0];
const make = new Function("can", "current", "state", `${pick(/const NAV = .*/)}\n${pick(/function tourSteps[\s\S]*?\n}/)}\nreturn tourSteps();`);
const steps = (...perms) => make(k => perms.includes(k), "2026-10", { months: { "2026-09": {}, "2026-10": {} } });
const has = (list, id) => list.some(s => (s.sel || "").includes(id));
const roles = PERMS.map(p => p[0]), all = steps(...roles);

assert.deepEqual([...new Set(all.map(s => s.page).filter(Boolean))], ["Dash", "Paste", "Pm", "Records", "Report", "Emp", "Docs", "Cx", "CxR"], "every page, in menu order");
for (const s of all) for (const [, id] of (s.sel || "").matchAll(/#([A-Za-z]\w*)/g)) assert.ok(new RegExp(`id=\\\\?["']${id}["']`).test(html), id + " is in the page");

// each role on its own shows only its own page, with no step for a button it does not have
for (const p of PERMS.filter(p => p[2] === "Pages").map(p => p[0])) assert.equal(new Set(steps(p).map(s => s.page).filter(Boolean)).size, 1, p + " opens one page");
assert.deepEqual(steps().filter(s => s.page), [], "no roles: no pages");
const without = { // role -> what its step points at; the same things the CSS hides
  edit: ["#btnEditAll", "[data-edit]", "#btnNewDay", "#btnWkEdit", "#payAdd", "#weekBtns", "#abForm", "#shForm", "[data-pmedit]"], upload: ["#drop", "#pmDrop", "#docDrop", "#btnDocUp", "#cxDrop"],
  approve: ["[data-pmset=approved]"], delMonth: ["#btnDelMonth"], share: ["#btnShare"], repFull: ["#btnShare"], backupSave: ["#btnExport"], backupLoad: ["#btnImport"] };
for (const [role, ids] of Object.entries(without)) for (const id of ids) {
  assert.ok(has(all, id), id + " is in the full tour");
  assert.ok(!has(steps(...roles.filter(r => r !== role)), id), `${id} is left out without ${role}`);
}
const reader = steps(...roles.filter(r => !["edit", "delFile", "approve"].includes(r))).map(s => s.text).join(" ");
assert.ok(!/press x to delete|Delete removes|delete a file|Undo puts|correct it/.test(reader), "no edit, delete or approve role: not told to do it");
assert.equal(steps("add", "records", "report").filter(s => s.sel === ".tools label").length, 1, "the month list is shown once");
console.log(`tour: ${all.length} steps with every role, steps follow the roles OK`);
