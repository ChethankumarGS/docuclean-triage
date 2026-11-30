# DocuClean & Triage — Rapid Prototype to Production Agent

A document triage agent that turns messy invoices and CSVs into clean, validated JSON, with a human-review UI. Built from a 24-hour sprint prototype into a deployed tool.

**Live demo:** _deployed on Vercel — see the link on the repo's About section_
**Batch CLI:** `parsers-py/docuclean.py` (Python, stdlib only)

## What it does

- Python and TypeScript parsers ingest messy invoices and CSVs across formats (date styles, currencies, ragged CSV rows)
- Zod-validated JSON extraction: every extraction is checked against a schema, and anything shaky is surfaced as an issue with a confidence score
- Next.js human-review UI: edit any field or cell, then approve; approved JSON is kept in the browser and copyable
- Runs with no API keys on deterministic parsers; set `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` and the API falls back to LLM extraction for documents the heuristics reject

## Tech stack

Python · Next.js · TypeScript · Zod · Claude API / OpenAI API (optional) · Docker

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # parser unit tests
```

Batch-clean a folder of documents:

```bash
python parsers-py/docuclean.py sample-docs/ -o cleaned.json
```

Docker:

```bash
docker build -t docuclean . && docker run -p 3000:3000 docuclean
```

## How extraction works

1. **Detect.** CSV-looking input (header with 3+ comma fields) goes to the CSV parser; everything else goes to the invoice parser.
2. **Parse.** The invoice parser finds vendor, invoice number, dates (`2026-01-05`, `01/05/2026`, `Jan 5, 2026` all normalize to ISO), currency (`INR/USD/EUR/GBP` or symbol), the total line, and `item | qty x price = amount` line items. The CSV parser handles quoted fields and flags ragged rows.
3. **Validate.** The candidate document is checked with Zod. Missing or malformed fields become review issues, never silent defaults.
4. **Review.** Low-confidence or invalid fields are edited by a human in the UI; only approved documents are exported.

## Why

Document cleanup is where LLM projects go to die. DocuClean shows the full path from a messy-document prototype to a deployed agent with validation and human review in the loop.
