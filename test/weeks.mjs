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

// Salary Breakdown: built from the daily Salary rows, through the real compute()
const { compute, salaryTable } = new Function("state", `const sum = a => a.reduce((x, y) => x + y, 0), fmt = String, esc = String, current = "2026-12";
const xdays = () => [], lentDays = () => new Set(), weekOf = (k, d) => (d < 21 ? 0 : 1), weekLabel = (k, i) => "W" + i, ownRows = () => [];
const catsOf = r => ({ salary: sum(r.ex.filter(x => x.t === "salary").map(x => x.v)) }), exOf = r => r.ex;
${pick(/const SRCS = .*/)}
${pick(/function compute[\s\S]*?\n}/)}
${pick(/function salaryTable[\s\S]*?\n}/)}
return { compute, salaryTable };`)({ months: { "2026-12": {
  days: { 10: { cash: 0, gcash: 0, bank: 0, exp: 0, ex: [{ t: "salary", e: "Ana", v: 500 }, { t: "salary", v: 70 }] },
    24: { cash: 0, gcash: 0, bank: 0, exp: 80, ex: [{ t: "salary", e: "Ben", v: 1000 }, { t: "salary", e: "Ben", v: 200 }, { t: "others", s: "Cash", v: 80 }] } } } } });
const mc = compute("2026-12"), rows = h => [...h.matchAll(/<tr.*?<\/tr>/g)].map(x => x[0].replace(/<\/t[dh]>/g, "|").replace(/<[^>]*>/g, ""));
assert.deepEqual(rows(salaryTable({}, mc)), ["Week|Ana|No name|Ben|Total|", "W0|500|70|0|570|", "W1|0|0|1200|1200|", "Month|500|70|1200|1770|"], "every daily Salary row is in its week and employee");
assert.equal(mc.weeks[1].othCash, 80, "other expenses still split by source");
const owedM = { payroll: [{ sal: { Ana: 500 }, abono: {} }] };
assert.match(salaryTable(owedM, mc), /Check:.*1770.*500/, "a difference from Salary owed is shown");
assert.deepEqual(rows(salaryTable(owedM, { emp: ["Ana"], weeks: [{ label: "W0", pay: {} }], tot: { sal: 0 } }))[1], "W0|500|500|", "a month with no daily Salary rows keeps Salary owed");
console.log("weeks: Salary Breakdown OK");

// Grooming and boarding month totals, through the real compute()
const svcOf = days => { const f = new Function("state", `const sum = a => a.reduce((x, y) => x + y, 0), fmt = String;
const xdays = () => [{ w: 0, rec: state.extra }], lentDays = () => new Set([31]), weekOf = () => 0, weekLabel = () => "W", ownRows = () => [], catsOf = () => ({ salary: 0 }), exOf = () => [];
${pick(/const SRCS = .*/)}
${pick(/function compute[\s\S]*?\n}/)}
${pick(/function serviceTable[\s\S]*?\n}/)}
return serviceTable(compute("2026-12"));`); return f({ months: { "2026-12": { days } }, extra: { cash: 10, gcash: 0, bank: 0, exp: 0, groom: 1, board: 0, groomPay: [10, 0, 0] } }); };
const split = { cash: 300, gcash: 200, bank: 0, exp: 0, groom: 3, board: 2, groomPay: [300, 0, 0], boardPay: [0, 200, 0] };
const full = svcOf({ 1: split, 31: split });
assert.deepEqual(rows(full), ["Grooming and boarding|Number|Amount|", "Grooming|4|310|", "Boarding|2|200|", "TOTAL|6|510|"], "same days as the sales: borrowed days in, lent days out");
assert.doesNotMatch(full, /Check:/);
const old = svcOf({ 1: split, 2: { cash: 90, gcash: 0, bank: 0, exp: 0 } });
assert.match(rows(old).join(), /Not marked as grooming or boarding\|\|90\|/, "an unsplit day is shown, not guessed");
assert.match(old, /Check:<\/b> 1 day/, "a day with sales but no numbers is flagged");
console.log("weeks: Grooming and boarding totals OK");

// Dashboard: the daily chart always reaches the highest day
const { axisTop } = new Function(`${pick(/function axisTop[\s\S]*?\n}/)} return { axisTop };`)();
assert.deepEqual([0, 3, 4, 1150, 2000, 2001, 9999].map(axisTop), [4, 4, 4, 2000, 2000, 4000, 20000], "round chart top");
for (let v = 1; v < 50000; v += 37) assert.ok(axisTop(v) >= v, "no bar is cut off");
console.log("dashboard: chart scale OK");
