"use client";

import { useState } from "react";
import { SAMPLES } from "@/lib/samples";
import type { ExtractResponse, Invoice } from "@/lib/schema";

interface ApprovedDoc {
  at: string;
  label: string;
  json: string;
}

const emptyItems: Invoice["line_items"] = [];

export default function Home() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [items, setItems] = useState(emptyItems);
  const [csvEdits, setCsvEdits] = useState<Record<number, Record<string, string>>>({});
  const [approved, setApproved] = useState<ApprovedDoc[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(localStorage.getItem("docuclean-approved") ?? "[]");
    } catch {
      return [];
    }
  });
  const [error, setError] = useState("");

  async function extract() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data: ExtractResponse = await res.json();
      setResult(data);
      setCsvEdits({});
      if (data.doc) {
        const d = data.doc;
        setDraft({
          vendor: d.vendor ?? "",
          invoice_number: d.invoice_number ?? "",
          date: d.date ?? "",
          due_date: d.due_date ?? "",
          currency: d.currency ?? "",
          total: d.total != null ? String(d.total) : "",
        });
        setItems(d.line_items ?? []);
      }
    } catch {
      setError("Extraction request failed. Is the server running?");
    } finally {
      setBusy(false);
    }
  }

  function approve() {
    if (!result) return;
    let label: string;
    let payload: unknown;
    if (result.csv) {
      label = `CSV: ${result.csv.rows.length} rows (${result.csv.columns.join(", ")})`;
      const rows = result.csv.rows.map((r, i) => ({ ...r, ...(csvEdits[i] ?? {}) }));
      payload = { ...result.csv, rows, reviewed: true };
    } else {
      label = `Invoice: ${draft.vendor || "?"} ${draft.invoice_number || ""} ${draft.currency} ${draft.total}`;
      payload = {
        kind: "invoice",
        vendor: draft.vendor,
        invoice_number: draft.invoice_number,
        date: draft.date,
        ...(draft.due_date ? { due_date: draft.due_date } : {}),
        currency: draft.currency,
        total: Number(draft.total),
        line_items: items,
        reviewed: true,
      };
    }
    const entry: ApprovedDoc = { at: new Date().toISOString(), label, json: JSON.stringify(payload, null, 2) };
    const next = [entry, ...approved].slice(0, 20);
    setApproved(next);
    localStorage.setItem("docuclean-approved", JSON.stringify(next));
  }

  function setItem(i: number, key: string, value: string) {
    setItems((prev) =>
      prev.map((it, j) =>
        j === i ? { ...it, [key]: key === "description" ? value : Number(value) || 0 } : it,
      ),
    );
  }

  const conf = result ? Math.round(result.confidence * 100) : 0;

  return (
    <main>
      <h1>DocuClean &amp; Triage</h1>
      <p className="sub">
        Paste a messy invoice or CSV. Get validated JSON, fix anything in the review panel, approve.
      </p>
      <div className="grid">
        <section className="card">
          <h2>1. Document</h2>
          <div className="row">
            {SAMPLES.map((s) => (
              <button key={s.id} className="secondary" onClick={() => setText(s.text)}>
                {s.label}
              </button>
            ))}
          </div>
          <textarea
            aria-label="Document text"
            placeholder="Paste invoice text or CSV here..."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="row">
            <button onClick={extract} disabled={busy || !text.trim()}>
              {busy ? "Extracting..." : "Extract"}
            </button>
            <button className="secondary" onClick={() => { setText(""); setResult(null); }}>
              Clear
            </button>
          </div>
          {error && <div className="issues">{error}</div>}
        </section>

        <section className="card">
          <h2>
            2. Review &amp; approve
            {result && (
              <span className={`badge ${result.ok ? "ok" : conf >= 60 ? "warn" : "err"}`}>
                {result.parser} · {conf}% confidence
              </span>
            )}
          </h2>
          {!result && <p className="sub">Extraction results appear here.</p>}
          {result?.issues && result.issues.length > 0 && (
            <ul className="issues">
              {result.issues.map((i, k) => (
                <li key={k}>{i}</li>
              ))}
            </ul>
          )}

          {result?.csv && (
            <>
              <table>
                <thead>
                  <tr>{result.csv.columns.map((c) => <th key={c}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {result.csv.rows.map((r, i) => (
                    <tr key={i}>
                      {result.csv!.columns.map((c) => (
                        <td key={c}>
                          <input
                            className="items-input"
                            value={csvEdits[i]?.[c] ?? r[c] ?? ""}
                            onChange={(e) =>
                              setCsvEdits((prev) => ({ ...prev, [i]: { ...(prev[i] ?? {}), [c]: e.target.value } }))
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="row"><button onClick={approve}>Approve</button></div>
            </>
          )}

          {result?.doc && !result.csv && (
            <>
              {(["vendor", "invoice_number", "date", "due_date", "currency", "total"] as const).map((f) => (
                <div className="field" key={f}>
                  <label htmlFor={f}>{f.replace("_", " ")}</label>
                  <input id={f} value={draft[f] ?? ""} onChange={(e) => setDraft({ ...draft, [f]: e.target.value })} />
                </div>
              ))}
              {items.length > 0 && (
                <table>
                  <thead>
                    <tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr>
                  </thead>
                  <tbody>
                    {items.map((it, i) => (
                      <tr key={i}>
                        <td><input className="items-input" value={it.description} onChange={(e) => setItem(i, "description", e.target.value)} /></td>
                        <td><input className="items-input" value={it.quantity} onChange={(e) => setItem(i, "quantity", e.target.value)} /></td>
                        <td><input className="items-input" value={it.unit_price} onChange={(e) => setItem(i, "unit_price", e.target.value)} /></td>
                        <td><input className="items-input" value={it.amount} onChange={(e) => setItem(i, "amount", e.target.value)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="row"><button onClick={approve}>Approve</button></div>
            </>
          )}
        </section>
      </div>

      {approved.length > 0 && (
        <section className="card approved">
          <h2>Approved (this browser)</h2>
          <ul>
            {approved.map((a, i) => (
              <li key={i}>
                {new Date(a.at).toLocaleString()} — {a.label}{" "}
                <button
                  className="secondary"
                  onClick={() => navigator.clipboard.writeText(a.json)}
                >
                  Copy JSON
                </button>
              </li>
            ))}
          </ul>
          <pre>{approved[0].json}</pre>
        </section>
      )}
    </main>
  );
}
