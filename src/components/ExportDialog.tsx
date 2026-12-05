"use client";

import { useEffect, useMemo, useState } from "react";
import type { LocalTransaction } from "@/lib/db";
import { getCachedProfile } from "@/lib/profile";
import {
  buildExcel,
  buildPdf,
  buildReport,
  rangeFor,
  reportFileName,
  saveFile,
  type PeriodKey,
} from "@/lib/exportBook";

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "ALL", label: "All time" },
  { key: "THIS_MONTH", label: "This month" },
  { key: "LAST_MONTH", label: "Last month" },
  { key: "LAST_30", label: "Last 30 days" },
  { key: "THIS_YEAR", label: "This year" },
  { key: "CUSTOM", label: "Custom" },
];

const money = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Download a report of this book as an Excel sheet or a PDF. Built on this
// device from what's already saved here, so it works offline too.
export default function ExportDialog({
  bookName,
  transactions,
  categoryNames,
  onClose,
}: {
  bookName: string;
  transactions: LocalTransaction[];
  categoryNames: Map<string, string>;
  onClose: () => void;
}) {
  const [period, setPeriod] = useState<PeriodKey>("ALL");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [busy, setBusy] = useState<"xlsx" | "pdf" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, busy]);

  const customInvalid = period === "CUSTOM" && !!customFrom && !!customTo && customFrom > customTo;

  const report = useMemo(
    () =>
      buildReport({
        bookName,
        transactions,
        categoryNames,
        range: rangeFor(period, { from: customFrom, to: customTo }),
        generatedBy: getCachedProfile()?.username ?? null,
      }),
    [bookName, transactions, categoryNames, period, customFrom, customTo]
  );

  const noEntries = report.entries.length === 0;
  const blocked = noEntries || customInvalid || busy !== null;

  async function exportAs(kind: "xlsx" | "pdf") {
    setError(null);
    setBusy(kind);
    try {
      // Rebuild at click time so the file reflects the very latest entries
      const fresh = { ...report, generatedAt: new Date() };
      const blob = kind === "xlsx" ? await buildExcel(fresh) : await buildPdf(fresh);
      await saveFile(blob, reportFileName(fresh, kind));
      onClose();
    } catch {
      setError("Couldn't create the file. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  const dateInput =
    "w-full border border-line bg-paper rounded-lg px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-ledger/40 focus:border-ledger";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={busy ? undefined : onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-[92dvh] overflow-y-auto bg-surface border border-line rounded-2xl p-6 shadow-2xl"
      >
        <h2 id="export-title" className="font-display text-2xl text-ink mb-1">
          Export report
        </h2>
        <p className="text-sm text-muted mb-4 truncate">{bookName}</p>

        <p className="font-mono text-xs tracking-[0.15em] uppercase text-ink mb-2">Period</p>
        <div className="grid grid-cols-3 gap-2 mb-3">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              aria-pressed={period === p.key}
              className={`px-2 py-2 rounded-lg text-sm border transition active:scale-95 ${
                period === p.key ? "bg-ink text-paper border-ink" : "bg-surface text-ink border-line"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {period === "CUSTOM" && (
          <div className="flex gap-3 mb-3">
            <div className="flex-1 min-w-0">
              <label htmlFor="export-from" className="text-xs text-muted block mb-1">
                From
              </label>
              <input id="export-from" type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className={dateInput} />
            </div>
            <div className="flex-1 min-w-0">
              <label htmlFor="export-to" className="text-xs text-muted block mb-1">
                To
              </label>
              <input id="export-to" type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className={dateInput} />
            </div>
          </div>
        )}
        {customInvalid && (
          <p role="alert" className="text-sm text-rust mb-3">
            The start date is after the end date.
          </p>
        )}

        <div className="rounded-xl border border-line bg-ledger-light/60 px-4 py-3 mb-4">
          <p className="font-mono text-xs text-muted mb-1">{report.period}</p>
          {noEntries ? (
            <p className="text-sm text-ink">No entries in this period.</p>
          ) : (
            <>
              <p className="text-sm text-ink">
                {report.entries.length} {report.entries.length === 1 ? "entry" : "entries"}
              </p>
              <p className="font-mono text-xs mt-1">
                <span className="text-ledger">In +₹{money(report.totalIn)}</span>
                <span className="text-muted"> · </span>
                <span className="text-rust">Out −₹{money(report.totalOut)}</span>
              </p>
            </>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-rust mb-3">
            {error}
          </p>
        )}

        <div className="flex gap-2 mb-2">
          <button
            type="button"
            onClick={() => exportAs("xlsx")}
            disabled={blocked}
            className="flex-1 bg-ledger text-paper px-3 py-3 rounded-lg text-sm font-medium disabled:opacity-50 active:scale-95 transition"
          >
            {busy === "xlsx" ? "Creating…" : "Excel (.xlsx)"}
          </button>
          <button
            type="button"
            onClick={() => exportAs("pdf")}
            disabled={blocked}
            className="flex-1 bg-ink text-paper px-3 py-3 rounded-lg text-sm font-medium disabled:opacity-50 active:scale-95 transition"
          >
            {busy === "pdf" ? "Creating…" : "PDF"}
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy !== null}
          className="w-full border border-line bg-surface text-ink px-4 py-2.5 rounded-lg text-sm active:scale-95 transition disabled:opacity-50"
        >
          Cancel
        </button>
        <p className="text-xs text-muted mt-3">
          Marathi and other Indian-language text is supported in the PDF. Emoji may not appear in the PDF; Excel keeps everything.
        </p>
      </div>
    </div>
  );
}
