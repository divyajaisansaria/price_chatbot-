"use client";

import { Download, Layers, Trash2, X } from "lucide-react";
import type { EstimateCardData } from "@/lib/prices";

interface EstimateBasketModalProps {
  open: boolean;
  language: "en" | "hi";
  items: EstimateCardData[];
  onClose: () => void;
  onRemoveItem: (index: number) => void;
  onClearAll: () => void;
  onSellAll: (combinedMaterial: string, combinedQuantity: string) => void;
}

const BASKET_COPY = {
  en: {
    title: "Combined Scrap Estimate",
    subtitle: "Sample / Indicative Rates Only",
    empty: "No items added to your estimate yet.",
    combinedTotal: "Combined Estimated Value",
    qty: "Qty",
    rate: "Rate",
    download: "Download Summary",
    sellAll: "I'm interested in selling",
    clear: "Clear",
  },
  hi: {
    title: "कुल स्क्रैप अनुमान",
    subtitle: "केवल सैंपल / सांकेतिक रेट",
    empty: "अभी कोई सामग्री लिस्ट में नहीं जोड़ी गई है।",
    combinedTotal: "कुल अनुमानित मूल्य",
    qty: "मात्रा",
    rate: "रेट",
    download: "सारांश डाउनलोड करें",
    sellAll: "मैं बेचने में रुचि रखता हूँ",
    clear: "हटाएं",
  },
};

export function computeCombinedTotal(items: EstimateCardData[]): string {
  let minSum = 0;
  let maxSum = 0;
  let hasAny = false;

  for (const item of items) {
    if (typeof item.minTotal === "number" && typeof item.maxTotal === "number") {
      minSum += item.minTotal;
      maxSum += item.maxTotal;
      hasAny = true;
    }
  }

  if (!hasAny) return "";
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  return minSum === maxSum ? fmt(minSum) : `${fmt(minSum)}–${fmt(maxSum)}`;
}

function downloadCombinedSummary(items: EstimateCardData[], total: string) {
  const itemBlocks = items
    .map((item, idx) =>
      [
        `${idx + 1}. ${item.material} [${item.recordId}]`,
        `   Condition: ${item.condition}`,
        `   Quantity:  ${item.quantity || "Not specified"}`,
        `   Rate:      ${item.rate}`,
        `   Subtotal:  ${item.estimatedTotal || "Specify quantity"}`,
      ].join("\n")
    )
    .join("\n\n");

  const content = [
    "RECYKAL SAATHI — COMBINED SCRAP ESTIMATE",
    "========================================",
    itemBlocks,
    "",
    "----------------------------------------",
    `COMBINED ESTIMATED VALUE: ${total || "Specify quantities"}`,
    "----------------------------------------",
    "Note: Indicative sample prices only. Final payout depends on inspection & weighment.",
    `Generated: ${new Date().toLocaleString()}`,
  ].join("\n");

  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `recykal-combined-estimate-${Date.now()}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export function EstimateBasketModal({
  open,
  language,
  items,
  onClose,
  onRemoveItem,
  onClearAll,
  onSellAll,
}: EstimateBasketModalProps) {
  if (!open) return null;
  const t = BASKET_COPY[language];
  const combinedTotal = computeCombinedTotal(items);

  function handleSellAll() {
    const materials = items.map((i) => i.material).join("; ");
    const quantities = items
      .map((i) => `${i.material.split(" (")[0]}: ${i.quantity || "TBD"}`)
      .join("; ");
    onSellAll(materials.slice(0, 120), quantities.slice(0, 60));
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center">
      <div className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t.title} ({items.length})
              </h2>
              <p className="text-xs font-medium text-amber-700">{t.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close estimate"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3.5">
          {items.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              {t.empty}
            </p>
          ) : (
            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={`${item.recordId}-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900">
                      {item.material}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {t.qty}: <span className="font-medium text-slate-700">{item.quantity}</span>{" "}
                      · {t.rate}: <span className="font-medium text-emerald-700">{item.rate}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-lg bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-800">
                      {item.estimatedTotal || item.rate}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(idx)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="shrink-0 space-y-3 border-t border-slate-200 bg-slate-50/80 px-5 py-4">
            {combinedTotal && (
              <div className="flex items-center justify-between rounded-2xl bg-emerald-700 px-4 py-3 text-white">
                <span className="text-xs font-medium text-emerald-100">
                  {t.combinedTotal}
                </span>
                <span className="text-base font-bold">{combinedTotal}</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSellAll}
                className="min-h-[42px] flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
              >
                {t.sellAll}
              </button>
              <button
                type="button"
                onClick={() => downloadCombinedSummary(items, combinedTotal)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                {t.download}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  onClose();
                }}
                className="min-h-[42px] rounded-xl px-2.5 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-200 hover:text-slate-700"
              >
                {t.clear}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
