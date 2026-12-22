// Checks the receipt reader in index.html with made-up receipts. Run: node test/receipt.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = /receipt-parser:start[^\n]*\n([\s\S]*?)\/\* receipt-parser:end/.exec(readFileSync("index.html", "utf8"))[1];
const parse = new Function(src + "; return parseReceipt;")();
const check = (name, text, want) => {
  const got = parse(text);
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
console.log("receipt reader: 14 receipts OK");
