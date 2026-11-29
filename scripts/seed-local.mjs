// Dummy data for LOCAL testing only (not real sales). Usage: node scripts/seed-local.mjs > seed.sql
// Then: npx wrangler d1 execute maligaya-sales --local --file seed.sql   (never use --remote)
const days = {};
for (let d = 1; d <= 20; d++) {
  const cash = 500 + (d * 137) % 900, gcash = (d * 211) % 1200, bank = d % 4 === 0 ? 800 : 0, a = 50 + (d * 17) % 150, b = 100 + (d * 29) % 200;
  days[d] = { cash, gcash, bank, exp: a + b, note: `${a} + ${b} supplies`, total: null };
}
const month = { days, ranges: [{ a: 1, b: 7 }, { a: 8, b: 14 }, { a: 15, b: 21 }],
  payroll: [{ label: "Nov 1-7", sal: { Ana: 3200, Ben: 2800 }, abono: { Owner: 1000 } }, { label: "Nov 8-14", sal: { Ana: 3200, Ben: 2400 }, abono: {} }] };
console.log(`INSERT OR REPLACE INTO months (ym, data) VALUES ('2026-11', '${JSON.stringify(month)}');`);
