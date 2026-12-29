// Checks the receipt reader in index.html with made-up receipts. Run: node test/receipt.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = /receipt-parser:start[^\n]*\n([\s\S]*?)\/\* receipt-parser:end/.exec(readFileSync("index.html", "utf8"))[1];
const [parse, flatten] = new Function(src + "; return [parseReceipt, pmFlatten];")();
const check = (name, text, want, banks) => {
  const got = parse(text, banks);
  for (const k in want) assert.equal(got[k], want[k], `${name}: ${k}`);
};
check("GCash send", "JU** D.\n+63 917 000 0000\nSent via GCash\nAmount 1,150.00\nTotal Amount Sent P1,150.00\nRef No. 9012 345 678901 Oct 3, 2026 10:15 AM",
  { date: "2026-10-03", amount: "1150", source: "GCash", dest: "GCash", ref: "9012345678901" });
check("bank to GCash", "Transfer successful\nTransfer from\nBPI Savings XXXX1234\nTransfer to\nGCash 09170000000\nAmount\nPHP 2,500.50\nTransaction fee\nPHP 25.00\nReference No.\nAB12345678\n03 November 2026 09:12 PM",
  { date: "2026-11-03", amount: "2500.5", source: "BPI", dest: "GCash", ref: "AB12345678" });
check("GCash message", "You have received PHP 500.00 of GCash from JU** D. on 10-13-2026 08:01 AM. Your new balance is PHP 9,000.00. Ref. No. 1234567890123.",
  { date: "2026-10-13", amount: "500", source: "", dest: "GCash", ref: "1234567890123", unsureDate: false });
check("fee is never the amount", "Service fee PHP 15.00\nAvailable balance PHP 8,000.00", { amount: "" });
check("one unlabelled amount", "Done\n£750.00", { amount: "750" });
check("two unlabelled amounts are left blank", "£750.00\nPHP 15.00", { amount: "" });
check("photo with specks", "Sent!\nPHP1,200.00\nService Fee PHP 0.00\nTotal Amount PHP 1,200.00\nCreated on\nby Dec 07, 2026 05:10 PM\n¢ Reference no. d\nRe - BN-20261207-00000001 5\nInvoice no.\n123456", { date: "2026-12-07", amount: "1200", source: "", dest: "", ref: "BN-20261207-00000001" });
check("speck after a plain number", "Reference no. 2\nke 9012 345 678901 5 js", { ref: "9012345678901" });
check("no space in label", "RefNo. 9012345678901", { ref: "9012345678901" });
check("another number is not the reference", "Reference no.\nInvoice no.\n123456", { ref: "" });
check("split first digit is left blank", "Ref No. 9 012 345 678901", { ref: "" });
check("unclear date is flagged", "Date 10/03/2026", { date: "2026-10-03", unsureDate: true });
check("impossible date", "Feb 31, 2026", { date: "" });
check("unreadable", "hello", { date: "", amount: "", source: "", dest: "", ref: "" });
const mari = "PHP 650.00\nFrom ANA D.\nMariBank: 10000000000\nTo Shop\nBPI / VYBE by BPI\nTransfer Amount PHP 650.00\nReference Number 123456 Q\n28 Dec 2026, 17:05";
check("bank added in Setups", mari, { date: "2026-12-28", amount: "650", source: "Maribank", dest: "BPI", ref: "123456" }, ["BPI", "Maribank"]);
check("bank not in Setups", mari, { source: "", dest: "BPI" });
check("bank name with symbols", "From\nA+B (Rural) Bank\nTo\nGCash", { source: "A+B (Rural) Bank", dest: "GCash" }, ["A+B (Rural) Bank"]);

// A photo with a shadow: page light falls from 230 to 90 left to right, with text a little darker than the page around it.
const W = 280, H = 60, px = new Uint8ClampedArray(W * H * 4).fill(255), text = (x, y) => x % 20 < 3 && y > 20 && y < 40;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.fill((230 - x / 2) * (text(x, y) ? .6 : 1), 4 * (y * W + x), 4 * (y * W + x) + 3);
flatten(px, W, H);
for (const x of [21, 141, 261]) {
  assert.ok(px[4 * (30 * W + x)] < 60, `text at ${x} is dark`);
  assert.ok(px[4 * (30 * W + x + 10)] > 180, `page at ${x} is light`);
}
console.log("receipt reader: 17 receipts and 1 shadow photo OK");
