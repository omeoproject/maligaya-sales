// Checks how the Weeks table splits Others by source. Run: node test/weeks.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html = readFileSync("index.html", "utf8");
const pick = re => re.exec(html)[0];
const { wkOf, othIssues } = new Function(`const sum = a => a.reduce((x, y) => x + y, 0), fmt = String;
${pick(/const SRCS = .*/)}
${pick(/function wkAuto[\s\S]*?\n}/)}
${pick(/function othIssues[\s\S]*?\n}/)}
${pick(/function wkOf[\s\S]*?\n}/)}
return { wkOf, othIssues };`)();
const c = { weeks: [{ cash: 1000, gcash: 0, bank: 0, exp: 300, sal: 0, othCash: 100, othGcash: 150, othBank: 50 }] };
const at = wk => wkOf({ wk: { 0: wk } }, 0, c);
assert.deepEqual([at({}).oth, at({}).othGcash, at({}).coh], [300, 150, 900], "automatic; cash on hand = cash - others by cash");
assert.deepEqual([at({ othCash: 120 }).othCash, at({ othCash: 120 }).oth], [120, 300], "a typed split never changes the total");
assert.equal(at({ othCash: 120, oth: 500 }).oth, 500, "a typed total is never changed");
assert.deepEqual([at({ othCash: 120 }).coh, at({ oth: 500 }).coh, at({ othCash: 120, coh: 5 }).coh], [880, 900, 5], "cash on hand follows Others by cash; a typed one wins");
assert.deepEqual([at({}).exp, at({ othCash: 120, oth: 500 }).exp], [300, 320], "report Expenses = Others by cash + GCash + bank, not Others total");
assert.equal(othIssues({}, c).length, 0, "splits that add up show no warning");
assert.equal(othIssues({ wk: { 0: { oth: 500 } } }, c).length, 1, "a difference is flagged");
console.log("weeks: Others by source OK");
