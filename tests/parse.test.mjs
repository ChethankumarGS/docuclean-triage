import { test } from "node:test";
import assert from "node:assert/strict";
import { parseInvoice, parseCsv, looksLikeCsv, normalizeDate } from "../lib/parse.ts";

const INVOICE = `Acme Industrial Supplies Pvt Ltd
Invoice Number: INV-2026-1042
Date: Nov 12, 2026
Due Date: Dec 12, 2026
Currency: INR

Hydraulic pump assembly | 2 x ₹18,500.00 = ₹37,000.00
Seal kit (NBR) | 10 x ₹450.00 = ₹4,500.00

Total due: ₹42,700.00
`;

test("invoice: full parse", () => {
  const { doc, issues } = parseInvoice(INVOICE);
  assert.equal(doc.vendor, "Acme Industrial Supplies Pvt Ltd");
  assert.equal(doc.invoice_number, "INV-2026-1042");
  assert.equal(doc.date, "2026-11-12");
  assert.equal(doc.due_date, "2026-12-12");
  assert.equal(doc.currency, "INR");
  assert.equal(doc.total, 42700);
  assert.equal(doc.line_items.length, 2);
  assert.equal(doc.line_items[0].quantity, 2);
  assert.deepEqual(issues, []);
});

test("invoice: missing total is an issue, not a crash", () => {
  const { issues } = parseInvoice("Some Vendor\nInvoice #INV-999\nDate: 2026-01-01\nCurrency: USD\nWidget | 1 x $5.00 = $5.00\n");
  assert.ok(issues.some((i) => i.toLowerCase().includes("total")));
});

test("dates: iso, mdy, named month", () => {
  assert.equal(normalizeDate("2026-03-04"), "2026-03-04");
  assert.equal(normalizeDate("3/4/2026"), "2026-03-04");
  assert.equal(normalizeDate("Mar 4, 2026"), "2026-03-04");
  assert.equal(normalizeDate("no date here"), null);
});

test("csv: parses quoted fields and flags ragged rows", () => {
  const { csv, issues } = parseCsv('a,b,c\n"x,y",2,3\n1,2\n');
  assert.equal(csv.rows[0].a, "x,y");
  assert.ok(issues.some((i) => i.includes("Row 3")));
});

test("csv: detects csv-looking input", () => {
  assert.ok(looksLikeCsv("a,b,c\n1,2,3"));
  assert.ok(!looksLikeCsv("Just a paragraph."));
});
