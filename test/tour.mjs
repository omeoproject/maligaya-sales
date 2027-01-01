// Checks that the guided tour only shows pages the user may open. Run: node test/tour.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html = readFileSync("index.html", "utf8");
const pick = re => re.exec(html)[0];
const steps = perms => new Function("can", `${pick(/const NAV = .*/)}\n${pick(/function tourSteps[\s\S]*?\n}/)}\nreturn tourSteps();`)(k => perms.includes(k));
assert.deepEqual(steps(["add", "records", "report", "edit"]).map(s => s.sel), [undefined, "navPaste", "navRecords", "navReport", "btnTour"], "all pages");
assert.deepEqual(steps(["add"]).map(s => s.sel), [undefined, "navPaste", "btnTour"], "pages without a role are left out");
assert.ok(!steps(["records"])[1].text.includes("correct"), "no edit role: not told to correct numbers");
for (const s of steps(["add", "records", "report", "edit"])) if (s.sel) assert.ok(html.includes(`id="${s.sel}"`), s.sel + " is on the page");
console.log("tour: steps follow the roles OK");
