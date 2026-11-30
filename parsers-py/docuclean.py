#!/usr/bin/env python3
"""DocuClean batch CLI: clean a folder of invoices/CSVs into validated JSON.

Stdlib only. Usage:
    python docuclean.py <folder> [-o cleaned.json]
"""
import csv
import json
import re
import sys
from pathlib import Path

MONTHS = {m: f"{i:02d}" for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}

ITEM_RE = re.compile(
    r"^(.+?)\s*\|\s*(\d+(?:\.\d+)?)\s*[x×]\s*[₹$€£]?\s*([\d,]+(?:\.\d{1,2})?)\s*=\s*[₹$€£]?\s*([\d,]+(?:\.\d{1,2})?)$")


def money(raw: str):
    m = re.search(r"(\d+(?:\.\d{1,2})?)", raw.replace(",", ""))
    return float(m.group(1)) if m else None


def normalize_date(raw: str):
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", raw)
    if m:
        return m.group(0)
    m = re.search(r"(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})", raw)
    if m:
        return f"{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}"
    m = re.search(r"([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})", raw)
    if m and m.group(1)[:3].lower() in MONTHS:
        return f"{m.group(3)}-{MONTHS[m.group(1)[:3].lower()]}-{int(m.group(2)):02d}"
    return None


def parse_invoice(text: str) -> dict:
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    vendor = next((l for l in lines if re.search(r"[a-zA-Z]", l) and not re.search(r"invoice|receipt|bill to", l, re.I)), "")
    inv = re.search(r"(?:invoice\s*(?:no\.?|number|#)?\s*[:#]?\s*)([A-Z]{1,4}(?:-\d+)+|\d{3,})", text, re.I)
    date_lbl = re.search(r"(?:^|\b)(?:date|issued)\s*[:\-]?\s*([^\n]+)", text, re.I | re.M)
    due_lbl = re.search(r"due(?:\s*date)?\s*[:\-]?\s*([^\n]+)", text, re.I)
    cur = re.search(r"\b(USD|EUR|GBP|INR)\b", text)
    if not cur:
        cur = ["INR"] if "₹" in text else (["USD"] if "$" in text else None)
    total_lbl = re.search(r"total(?:\s*(?:due|amount|payable))?\s*[:\-]?\s*[₹$€£]?\s*([\d,]+(?:\.\d{1,2})?)", text, re.I)
    items = []
    for line in lines:
        m = ITEM_RE.match(line)
        if m:
            items.append({
                "description": m.group(1).strip(),
                "quantity": float(m.group(2)),
                "unit_price": money(m.group(3)),
                "amount": money(m.group(4)),
            })
    doc = {
        "kind": "invoice",
        "vendor": vendor,
        "invoice_number": inv.group(1) if inv else "",
        "date": normalize_date(date_lbl.group(1)) if date_lbl else None,
        "currency": cur[0] if cur else "",
        "total": money(total_lbl.group(1)) if total_lbl else None,
        "line_items": items,
    }
    if due_lbl:
        doc["due_date"] = normalize_date(due_lbl.group(1))
    missing = [k for k in ("vendor", "invoice_number", "date", "currency", "total") if not doc.get(k)]
    return {"doc": doc, "issues": [f"missing or unrecognized: {k}" for k in missing] + (
        [] if items else ["no line items matched"])}


def parse_csv(text: str) -> dict:
    rows = [r for r in csv.reader(text.splitlines()) if any(c.strip() for c in r)]
    if len(rows) < 2:
        return {"doc": None, "issues": ["needs a header row and at least one data row"]}
    cols = [c.strip() for c in rows[0]]
    recs = [dict(zip(cols, [c.strip() for c in r])) for r in rows[1:]]
    bad = [i + 2 for i, r in enumerate(rows[1:]) if len(r) != len(cols)]
    return {"doc": {"kind": "csv", "columns": cols, "rows": recs},
            "issues": [f"row {i} has wrong field count" for i in bad]}


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    folder = Path(sys.argv[1])
    out = Path(sys.argv[sys.argv.index("-o") + 1]) if "-o" in sys.argv else Path("cleaned.json")
    results = {}
    for path in sorted(folder.glob("*")):
        if path.suffix.lower() not in (".txt", ".csv", ".md"):
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        first = text.split("\n", 1)[0]
        parsed = parse_csv(text) if first.count(",") >= 2 else parse_invoice(text)
        results[path.name] = parsed
        status = "ok" if not parsed["issues"] else f"{len(parsed['issues'])} issue(s)"
        print(f"{path.name}: {status}")
    out.write_text(json.dumps(results, indent=2))
    print(f"wrote {out} ({len(results)} documents)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
