/**
 * Deterministic parsers for messy invoices and CSVs.
 * These run with no API keys. When an LLM key is configured the API route
 * can fall back to model extraction for documents the heuristics reject.
 */
import { invoiceSchema, type CsvDoc, type Invoice } from "./schema";

export function looksLikeCsv(text: string): boolean {
  const first = text.split(/\r?\n/, 2)[0] ?? "";
  return first.includes(",") && first.split(",").length >= 3;
}

export function parseCsv(text: string): { csv?: CsvDoc; issues: string[] } {
  const issues: string[] = [];
  const rows: string[][] = [];
  let field = "", row: string[] = [], inQuotes = false;
  const pushField = () => { row.push(field); field = ""; };
  const pushRow = () => { pushField(); if (row.some((c) => c.trim() !== "")) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") pushField();
    else if (ch === "\n") pushRow();
    else if (ch !== "\r") field += ch;
  }
  pushRow();
  if (rows.length < 2) return { issues: ["CSV needs a header row and at least one data row."] };
  const columns = rows[0].map((c) => c.trim());
  if (columns.some((c) => c === "")) issues.push("Some header cells are empty.");
  const records = rows.slice(1).map((r, idx) => {
    if (r.length !== columns.length) issues.push(`Row ${idx + 2} has ${r.length} fields, expected ${columns.length}.`);
    const rec: Record<string, string> = {};
    columns.forEach((c, j) => { rec[c] = (r[j] ?? "").trim(); });
    return rec;
  });
  return { csv: { kind: "csv", columns, rows: records }, issues };
}

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

export function normalizeDate(raw: string): string | null {
  const iso = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  const mdy = raw.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (mdy) return `${mdy[3]}-${mdy[1].padStart(2, "0")}-${mdy[2].padStart(2, "0")}`;
  const named = raw.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (named) {
    const m = MONTHS[named[1].slice(0, 3).toLowerCase()];
    if (m) return `${named[3]}-${m}-${named[2].padStart(2, "0")}`;
  }
  return null;
}

function money(raw: string): number | null {
  const m = raw.replace(/,/g, "").match(/(\d+(?:\.\d{1,2})?)/);
  return m ? Number(m[1]) : null;
}

export function parseInvoice(text: string): { doc?: Partial<Invoice> & { kind: "invoice" }; issues: string[]; confidence: number } {
  const issues: string[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const vendor = lines.find((l) => !/invoice|receipt|bill to/i.test(l) && /[a-zA-Z]/.test(l)) ?? "";
  if (!vendor) issues.push("Vendor not found (expected on the first non-empty line).");

  const invMatch = text.match(/(?:invoice\s*(?:no\.?|number|#)?\s*[:#]?\s*)([A-Z]{1,4}(?:-\d+)+|\d{3,})/i);
  const invoice_number = invMatch?.[1] ?? "";
  if (!invoice_number) issues.push("Invoice number not found (expected a pattern like INV-1234).");

  const dateLabel = text.match(/(?:^|\b)(?:date|issued)\s*[:\-]?\s*([^\n]+)/im);
  const date = dateLabel ? normalizeDate(dateLabel[1]) : normalizeDate(text);
  if (!date) issues.push("Invoice date not found or not a recognizable format.");

  const dueLabel = text.match(/due(?:\s*date)?\s*[:\-]?\s*([^\n]+)/i);
  const due_date = dueLabel ? normalizeDate(dueLabel[1]) ?? undefined : undefined;

  const curMatch = text.match(/\b(USD|EUR|GBP|INR)\b/) ?? (text.includes("₹") ? ["INR"] : text.includes("$") ? ["USD"] : null);
  const currency = curMatch?.[0] ?? "";
  if (!currency) issues.push("Currency not detected.");

  const totalLabel = text.match(/total(?:\s*(?:due|amount|payable))?\s*[:\-]?\s*[₹$€£]?\s*([\d,]+(?:\.\d{1,2})?)/i);
  const total = totalLabel ? money(totalLabel[1]) : null;
  if (total == null) issues.push("Total amount not found (expected a line like 'Total due: $1,234.00').");

  const line_items: Invoice["line_items"] = [];
  const itemRe = /^(.+?)\s+[|]\s*(\d+(?:\.\d+)?)\s*[x×]\s*[₹$€£]?\s*([\d,]+(?:\.\d{1,2})?)\s*=\s*[₹$€£]?\s*([\d,]+(?:\.\d{1,2})?)$/;
  for (const l of lines) {
    const m = l.match(itemRe);
    if (m) {
      line_items.push({
        description: m[1].trim(),
        quantity: Number(m[2]),
        unit_price: money(m[3]) ?? 0,
        amount: money(m[4]) ?? 0,
      });
    }
  }
  if (line_items.length === 0) issues.push("No line items found (expected lines like 'Widget | 2 x $10.00 = $20.00').");

  const candidate = {
    kind: "invoice" as const,
    vendor,
    invoice_number,
    date: date ?? "",
    ...(due_date ? { due_date } : {}),
    currency,
    total: total ?? 0,
    line_items,
  };
  const check = invoiceSchema.safeParse(candidate);
  const schemaIssues = check.success ? [] : check.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);

  const fields = [vendor, invoice_number, date, currency, total].filter(Boolean).length;
  const confidence = Math.round(((fields + (line_items.length ? 1 : 0)) / 6) * 100) / 100;
  return { doc: candidate, issues: [...issues, ...schemaIssues], confidence };
}
