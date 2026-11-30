/**
 * Optional LLM extraction. Only used when ANTHROPIC_API_KEY or OPENAI_API_KEY
 * is set; without a key the app runs entirely on the deterministic parsers.
 */
import type { Invoice } from "./schema";

export function llmConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY);
}

export async function llmExtractInvoice(text: string): Promise<Partial<Invoice> | null> {
  const prompt = `Extract the invoice in this document as JSON with keys: vendor, invoice_number, date (YYYY-MM-DD), due_date (YYYY-MM-DD, optional), currency (3-letter), total (number), line_items (array of {description, quantity, unit_price, amount}). Reply with JSON only.\n\nDOCUMENT:\n${text}`;
  try {
    if (process.env.ANTHROPIC_API_KEY) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": process.env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514",
          max_tokens: 1024,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const raw = (data.content?.[0]?.text ?? "").replace(/```json|```/g, "").trim();
      return JSON.parse(raw);
    }
    if (process.env.OPENAI_API_KEY) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return JSON.parse(data.choices?.[0]?.message?.content ?? "null");
    }
  } catch {
    return null;
  }
  return null;
}
