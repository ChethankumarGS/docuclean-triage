import { NextResponse } from "next/server";
import { looksLikeCsv, parseCsv, parseInvoice } from "@/lib/parse";
import { invoiceSchema, type ExtractResponse } from "@/lib/schema";
import { llmConfigured, llmExtractInvoice } from "@/lib/llm";

export async function POST(req: Request) {
  let text = "";
  try {
    const body = await req.json();
    text = String(body.text ?? "");
  } catch {
    return NextResponse.json({ ok: false, issues: ["Body must be JSON with a text field."] }, { status: 400 });
  }
  if (!text.trim()) {
    return NextResponse.json({ ok: false, issues: ["Document text is empty."] }, { status: 400 });
  }
  if (text.length > 200_000) {
    return NextResponse.json({ ok: false, issues: ["Document too large (200 KB max)."] }, { status: 400 });
  }

  if (looksLikeCsv(text)) {
    const { csv, issues } = parseCsv(text);
    const res: ExtractResponse = { ok: Boolean(csv), parser: "heuristic", csv, issues, confidence: csv ? 1 : 0 };
    return NextResponse.json(res);
  }

  const heuristic = parseInvoice(text);
  const valid = heuristic.doc && invoiceSchema.safeParse(heuristic.doc).success;

  if (!valid && llmConfigured()) {
    const llmDoc = await llmExtractInvoice(text);
    if (llmDoc) {
      const merged = { kind: "invoice" as const, ...llmDoc };
      const check = invoiceSchema.safeParse(merged);
      const res: ExtractResponse = {
        ok: true,
        parser: "llm",
        doc: merged as ExtractResponse["doc"],
        issues: check.success ? [] : check.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
        confidence: 0.9,
      };
      return NextResponse.json(res);
    }
  }

  const res: ExtractResponse = {
    ok: Boolean(valid),
    parser: "heuristic",
    doc: heuristic.doc,
    issues: heuristic.issues,
    confidence: heuristic.confidence,
  };
  return NextResponse.json(res);
}
