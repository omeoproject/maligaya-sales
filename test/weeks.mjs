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

// Cash on hand in Add Sales: carried from day 1 of the month, cash sales minus the expense rows with source Cash
const { cashOnHand } = new Function(`const sum = a => a.reduce((x, y) => x + y, 0), exOf = r => r.ex;
${pick(/const cashOnHand = .*/)}
return { cashOnHand };`)();
const cd = { 1: { cash: 2150, ex: [{ s: "", v: 400 }, { s: "Cash", v: 276 }, { s: "GCash", v: 4770.72 }] }, 3: { cash: 100, ex: [] }, 10: { cash: 0, ex: [{ s: "Cash", v: 2000 }] } };
assert.deepEqual([1, 2, 3, 10, 31].map(d => cashOnHand(cd, d)), [1874, 1874, 1974, -26, -26], "carried from day to day; only Cash rows are taken out");
assert.equal(cashOnHand({}, 5), 0, "a new month starts at 0");
assert.ok(cashOnHand({ 1: { cash: 0.3, ex: [{ s: "Cash", v: 0.1 }, { s: "Cash", v: 0.2 }] } }, 1) === 0, "centavos leave no rounding dust");
console.log("weeks: Cash on hand OK");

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

// Commission Breakdown: every daily Commission row goes to its employee, through the real compute()
const comOf = new Function("state", `const sum = a => a.reduce((x, y) => x + y, 0), fmt = String, esc = String;
const xdays = () => [{ w: 0, rec: state.extra }], lentDays = () => new Set([31]), weekOf = () => 0, weekLabel = () => "W", ownRows = () => [], salaryWeeks = () => [], salaryOf = () => ({ sal: 0 });
const catsOf = r => ({ salary: 0, commission: sum(r.ex.filter(x => x.t === "commission").map(x => x.v)) }), exOf = r => r.ex;
${pick(/const SRCS = .*/)}
${pick(/function compute[\s\S]*?\n}/)}
${pick(/function commissionTable[\s\S]*?\n}/)}
return cal => { const c = compute("2026-12", cal); return { c, html: commissionTable(c) }; };`);
const comDay = (...ex) => ({ cash: 0, gcash: 0, bank: 0, exp: 0, ex: ex.map(([t, e, v]) => ({ t, e, v, s: "Cash" })) });
const com = comOf({ months: { "2026-12": { days: { 1: comDay(["commission", "Ana", 655], ["commission", "Ben", 240], ["bills", "", 9], ["salary", "Ana", 500]), 2: comDay(["commission", "Ana", 45]), 31: comDay(["commission", "Ben", 7]) } } }, extra: comDay(["commission", undefined, 30]) });
assert.deepEqual(rows(com(true).html), ["Employee|Commission|", "Ana|700|", "Ben|247|", "Total commission|947|"], "monthly: days 1 to month end, commission rows only");
assert.doesNotMatch(com(true).html, /Check:/);
assert.deepEqual(rows(com().html), ["Employee|Commission|", "No name|30|", "Ana|700|", "Ben|240|", "Total commission|970|"], "full: borrowed days in, lent days out");
assert.match(com().html, /Check:/, "commission without an employee is flagged");
for (const x of [com(true), com()]) assert.equal(Object.values(x.c.com).reduce((a, b) => a + b, 0), x.c.types.commission, "adds up to the Commission expense line");
assert.equal(comOf({ months: { "2026-12": { days: {} } }, extra: comDay() })().html, "", "no commission, no table");
console.log("weeks: Commission Breakdown OK");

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

// Monthly report: days 1 to 31 only, and a week's salary counts in the month where the week ends
const calOf = months => new Function("state", `const sum = a => a.reduce((x, y) => x + y, 0), MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"], ownRows = () => [];
const catsOf = r => ({ salary: sum(r.ex.map(x => x.v)) }), exOf = r => r.ex;
${[/const SRCS = .*/, /const keyOf = .*/, /const keyParts = .*/, /const dayLabel = .*/, /const lentDays = .*/, /const daysIn = .*/, /function weekOf[\s\S]*?\n}/, /function weekLabel[\s\S]*?\n}/, /function xdays[\s\S]*?\n}/, /function effRanges[\s\S]*?\n}/, /function salaryWeeks[\s\S]*?\n}/, /function salaryOf[\s\S]*?\n}/, /function compute[\s\S]*?\n}/].map(pick).join("\n")}
return compute;`)({ months });
const dayR = (cash, sal) => ({ cash, gcash: 0, bank: 0, exp: 0, ex: sal ? [{ t: "salary", e: "Ana", v: sal }] : [] });
const octR = [{ a: 5, b: 11 }, { a: 12, b: 18 }, { a: 19, b: 25 }, { a: 26, b: 32 }]; // the last week ends Nov 1
const cal = calOf({
  "2026-09": { days: { 28: dayR(1000), 30: dayR(0, 10) }, ranges: [{ a: 21, b: 27 }, { a: 28, b: 34 }] }, // Sep 28 - Oct 4
  "2026-10": { days: { 1: dayR(100), 3: dayR(0, 20), 11: dayR(200, 40), 25: dayR(0, 80), 31: dayR(400, 160) }, ranges: octR },
  "2026-11": { days: { 1: dayR(5000, 320) }, ranges: [{ a: 2, b: 8 }] } });
const oct = cal("2026-10", true);
assert.equal(oct.tot.sales, 700, "Oct 1-31 sales only: no Sep 28, no Nov 1");
assert.deepEqual(oct.sw.map(w => w.label), ["Sep 28 - Oct 4", "Oct 5-11", "Oct 12-18", "Oct 19-25"], "Oct 26 - Nov 1 is left out");
assert.equal(oct.tot.sal, 150, "all salary of Sep 28 - Oct 4 is in, Oct 31's (week ends Nov 1) is out");
assert.equal(oct.tot.net, 550);
assert.equal(cal("2026-11", true).tot.sal, 480, "the week that ends Nov 1 is in November, so no salary is lost or counted twice");
assert.equal(cal("2026-09", true).tot.sal, 0);
const owedW = v => ({ sal: { Ana: v }, abono: {} });
assert.equal(calOf({ "2026-10": { days: { 5: dayR(100) }, ranges: octR, payroll: [owedW(1), owedW(2), owedW(4), owedW(8)] } })("2026-10", true).tot.sal, 7, "no daily Salary rows: the salary owed, same week rule");
console.log("weeks: Monthly report OK");

// Expense types under "Less: Expenses": same days as the total, salary never listed, zero types hidden
const typed = new Function("state", `const sum = a => a.reduce((x, y) => x + y, 0), fmt = String, esc = String, catName = t => t;
const xdays = () => [{ w: 0, rec: state.extra }], lentDays = () => new Set([31]), weekOf = () => 0, weekLabel = () => "W", ownRows = () => [], catsOf = r => r.cats, exOf = () => [];
${pick(/const SRCS = .*/)}
${pick(/function compute[\s\S]*?\n}/)}
${pick(/const typeRows = [\s\S]*?join\(""\);/)}
const c = compute("2026-12"); return { c, html: typeRows(c) };`);
const exDay = (commission, bills, salary) => ({ cash: 0, gcash: 0, bank: 0, exp: commission + bills, cats: { commission, bills, rent: 0, salary } });
const ty = typed({ months: { "2026-12": { days: { 1: exDay(100, 50, 900), 31: exDay(7000, 0, 0) } } }, extra: exDay(20, 0, 0) });
assert.deepEqual(rows(ty.html), ["commission|120|", "bills|50|"], "borrowed days in, lent days out");
assert.equal(ty.c.tot.exp, 170, "the types add up to the Expenses total");
console.log("weeks: Expense types OK");

// Dashboard: the daily chart always reaches the highest day
const { axisTop } = new Function(`${pick(/function axisTop[\s\S]*?\n}/)} return { axisTop };`)();
assert.deepEqual([0, 3, 4, 1150, 2000, 2001, 9999].map(axisTop), [4, 4, 4, 2000, 2000, 4000, 20000], "round chart top");
for (let v = 1; v < 50000; v += 37) assert.ok(axisTop(v) >= v, "no bar is cut off");
console.log("dashboard: chart scale OK");

// Daily Log: expenses by type; the types of every row add up to its Total expenses
const { dailyLog } = new Function(`const fmt = String, esc = String, catName = k => k, catsOf = r => r.cats;
${pick(/function dailyLog[\s\S]*?\n}/)}
return { dailyLog };`)();
const day = (exp, cats) => ({ cash: 100, gcash: 0, bank: 0, exp, cats: { commission: 0, rent: 0, others: 0, salary: 0, ...cats } });
const dm = { days: { 1: day(90, { commission: 10, others: 80, salary: 500 }), 2: day(7, { Pets: 7 }) } };
const dc = { dayNums: [1, 2], types: { commission: 10, rent: 0, others: 80, salary: 500, Pets: 7 }, tot: { cash: 200, gcash: 0, bank: 0, sales: 200, exp: 97, sal: 500 } };
assert.deepEqual(rows(dailyLog(dm, dc, true, "Dec")), ["Date|Cash|GCash|Bank|Total sales|commission|others|Pets|Total expenses|",
  "Dec 1|100|0|0|100|10|80|0|90|", "Dec 2|100|0|0|100|0|0|7|7|", "Month|200|0|0|200|10|80|7|97|"], "monthly: unused types and salary are left out");
assert.equal(rows(dailyLog(dm, dc, false, "Dec"))[1], "Dec 1|100|0|0|100|10|80|500|0|590|", "full: salary has its own column and is in the total");
console.log("weeks: Daily Log expense types OK");
