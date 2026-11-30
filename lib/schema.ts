import { z } from "zod";

export const lineItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().positive(),
  unit_price: z.number().nonnegative(),
  amount: z.number().nonnegative(),
});

export const invoiceSchema = z.object({
  kind: z.literal("invoice"),
  vendor: z.string().min(1),
  invoice_number: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD"),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  currency: z.string().length(3),
  total: z.number().positive(),
  line_items: z.array(lineItemSchema).min(1),
});

export const csvDocSchema = z.object({
  kind: z.literal("csv"),
  columns: z.array(z.string()).min(1),
  rows: z.array(z.record(z.string(), z.string())).min(1),
});

export type Invoice = z.infer<typeof invoiceSchema>;
export type CsvDoc = z.infer<typeof csvDocSchema>;
export type ParsedDoc = Invoice | CsvDoc;

export interface ExtractResponse {
  ok: boolean;
  parser: "heuristic" | "llm";
  doc?: Partial<Invoice> & { kind: "invoice" };
  csv?: CsvDoc;
  issues: string[];
  confidence: number;
}
