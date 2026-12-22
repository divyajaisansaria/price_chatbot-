"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Search,
  X,
} from "lucide-react";

export interface PriceRow {
  record_id: string;
  material_name: string;
  aliases: string[];
  grade: string;
  condition: string;
  unit: string;
  min_price_inr: number;
  max_price_inr: number;
}

interface PriceSheetModalProps {
  open: boolean;
  onClose: () => void;
  onSelectMaterial: (materialText: string) => void;
}

export function PriceSheetModal({
  open,
  onClose,
  onSelectMaterial,
}: PriceSheetModalProps) {
  const [rows, setRows] = useState<PriceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open || rows.length > 0) return;
    setLoading(true);
    fetch("/api/prices")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.rows)) {
          setRows(data.rows);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, rows.length]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.material_name.toLowerCase().includes(q) ||
        r.grade.toLowerCase().includes(q) ||
        r.record_id.toLowerCase().includes(q) ||
        r.aliases.some((a) => a.toLowerCase().includes(q))
    );
  }, [rows, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center">
      <div className="flex h-[88dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:h-[82vh] sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Sample Price Sheet
              </h2>
              <p className="text-xs font-medium text-amber-700">
                SAMPLE DATA ONLY · {rows.length} indicative items
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close price sheet"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3 space-y-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search material, Hindi name, or alias (e.g. gatta, PET)..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3.5 pl-10 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
            />
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/api/prices?format=html"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Sheet in New Tab
            </a>
            <a
              href="/api/prices?format=csv"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </a>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3.5">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Loading sample price sheet...
            </p>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No matching materials in the sample sheet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((row) => {
                const priceText =
                  row.min_price_inr === row.max_price_inr
                    ? `₹${row.min_price_inr}/${row.unit}`
                    : `₹${row.min_price_inr}–₹${row.max_price_inr}/${row.unit}`;
                return (
                  <button
                    key={row.record_id}
                    type="button"
                    onClick={() => {
                      onSelectMaterial(
                        `Tell me about ${row.material_name} (${row.grade})`
                      );
                      onClose();
                    }}
                    className="group w-full rounded-2xl border border-slate-200/90 bg-white p-3.5 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                            {row.record_id}
                          </span>
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {row.material_name}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          <span className="font-medium text-slate-800">
                            {row.grade}
                          </span>{" "}
                          · {row.condition}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="rounded-lg bg-emerald-100/90 px-2.5 py-1 text-xs font-bold text-emerald-800">
                          {priceText}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700 opacity-0 transition group-hover:opacity-100">
                          Ask bot <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                    {row.aliases.length > 0 && (
                      <p className="mt-2 truncate border-t border-slate-100 pt-1.5 text-[11px] text-slate-500">
                        Also called: {row.aliases.slice(0, 5).join(", ")}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
