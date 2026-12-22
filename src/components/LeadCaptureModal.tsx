"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Sparkles, X } from "lucide-react";

interface LeadCaptureModalProps {
  open: boolean;
  language: "en" | "hi";
  initialMaterial?: string;
  initialQuantity?: string;
  onClose: () => void;
}

const LABELS = {
  en: {
    title: "Share Seller Details",
    subtitle: "Save your scrap details for a buyer pickup callback.",
    name: "Full Name",
    namePh: "e.g. Rajesh Sharma",
    phone: "Phone / WhatsApp",
    phonePh: "e.g. 98765 43210",
    city: "City / Pincode",
    cityPh: "e.g. Hyderabad, 500081",
    material: "Material Type",
    materialPh: "e.g. Cardboard OCC, PET bottles",
    quantity: "Approx Quantity",
    quantityPh: "e.g. 250 kg or 3 ACs",
    consent:
      "I agree to share my phone and scrap details so a buyer or Recykal team can contact me about this inquiry.",
    submit: "Save Seller Inquiry",
    saving: "Saving...",
    success: "Details saved! A buyer or team member can reach out soon.",
    done: "Done",
  },
  hi: {
    title: "विक्रेता विवरण साझा करें",
    subtitle: "पिकअप और खरीदार कॉल के लिए अपना विवरण सेव करें।",
    name: "पूरा नाम",
    namePh: "जैसे राजेश शर्मा",
    phone: "फ़ोन / व्हाट्सएप नंबर",
    phonePh: "जैसे 98765 43210",
    city: "शहर / पिनकोड",
    cityPh: "जैसे जयपुर, 302001",
    material: "सामग्री का प्रकार",
    materialPh: "जैसे गत्ता OCC, PET बोतल",
    quantity: "अनुमानित मात्रा",
    quantityPh: "जैसे 250 kg या 3 AC",
    consent:
      "मैं इस पूछताछ के लिए खरीदार या Recykal टीम द्वारा संपर्क किए जाने हेतु अपना फ़ोन और स्क्रैप विवरण साझा करने के लिए सहमत हूँ।",
    submit: "विवरण सेव करें",
    saving: "सेव हो रहा है...",
    success: "विवरण सेव हो गया! खरीदार या टीम आपसे जल्द संपर्क कर सकती है।",
    done: "ठीक है",
  },
};

export function LeadCaptureModal({
  open,
  language,
  initialMaterial = "",
  initialQuantity = "",
  onClose,
}: LeadCaptureModalProps) {
  const t = LABELS[language];
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [material, setMaterial] = useState(initialMaterial);
  const [quantity, setQuantity] = useState(initialQuantity);
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (open) {
      if (initialMaterial) setMaterial(initialMaterial);
      if (initialQuantity) setQuantity(initialQuantity);
    }
  }, [open, initialMaterial, initialQuantity]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          city,
          material,
          quantity,
          language,
          consent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save.");
      } else {
        setSaved(true);
        setName("");
        setPhone("");
        setCity("");
        setMaterial("");
        setQuantity("");
        setConsent(false);
      }
    } catch {
      setError("Network error while saving.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center">
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t.title}
              </h2>
              <p className="text-xs text-slate-500">{t.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSaved(false);
              setError("");
              onClose();
            }}
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close lead form"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {saved ? (
          <div className="mt-4 flex flex-col items-center py-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50">
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            </div>
            <p className="mt-3 max-w-xs text-sm font-medium text-slate-800">
              {t.success}
            </p>
            <button
              type="button"
              onClick={() => {
                setSaved(false);
                onClose();
              }}
              className="mt-5 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              {t.done}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {t.name}
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.namePh}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {t.phone}
                </label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.phonePh}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {t.city}
                </label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder={t.cityPh}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {t.material}
              </label>
              <input
                required
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                placeholder={t.materialPh}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {t.quantity}
              </label>
              <input
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder={t.quantityPh}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-700">
              <input
                type="checkbox"
                required
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>{t.consent}</span>
            </label>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !consent}
              className="mt-1 min-h-[44px] w-full rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60"
            >
              {submitting ? t.saving : t.submit}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
