"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Info,
  Layers,
  Loader2,
  Menu,
  Mic,
  PencilLine,
  Plus,
  Send,
  Square,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  EstimateCardData,
  PhotoIdentifiedMaterial,
} from "@/lib/prices";
import { ChatSession, ChatSidebar, QuickReplyOption } from "./ChatSidebar";
import {
  computeCombinedTotal,
  EstimateBasketModal,
} from "./EstimateBasketModal";
import { LeadCaptureModal } from "./LeadCaptureModal";
import { PriceSheetModal } from "./PriceSheetModal";

type Language = "en" | "hi";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  imageDataUrl?: string;
  quickReplies?: QuickReplyOption[];
  estimateCard?: EstimateCardData;
  photoMaterials?: PhotoIdentifiedMaterial[];
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<{
          isFinal: boolean;
          0: { transcript: string };
        }>;
      }) => void)
    | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const STORAGE_KEY = "recykal_saathi_chats_v1";

const UI_COPY: Record<
  Language,
  {
    subtitle: string;
    welcome: string;
    placeholder: string;
    sheetBtn: string;
    leadBtn: string;
    sampleNotice: (count: number) => string;
    tryAsking: string;
    thinking: string;
    estValue: string;
    matLabel: string;
    condLabel: string;
    qtyLabel: string;
    rateLabel: string;
    notSpecified: string;
    cardDisclaimer: string;
    verifySource: string;
    addToEstimateBtn: string;
    addedToEstimateBtn: string;
    viewEstimateBar: string;
    interestedBtn: string;
    saveSummaryBtn: string;
    chips: string[];
  }
> = {
  en: {
    subtitle: "Scrap Seller Guide",
    welcome:
      "Namaste! I'm **Recykal Saathi**. Tell me what scrap you want to sell or upload a photo.",
    placeholder: "Ask about cardboard, PET, AC, copper...",
    sheetBtn: "Sample Sheet",
    leadBtn: "Share Details",
    sampleNotice: (n) => `Sample Data Only · Rates from ${n}-item sheet`,
    tryAsking: "Tap to ask",
    thinking: "Checking sample price sheet...",
    estValue: "Estimated scrap value",
    matLabel: "Material",
    condLabel: "Condition",
    qtyLabel: "Quantity",
    rateLabel: "Indicative rate",
    notSpecified: "Specify qty for total",
    cardDisclaimer: "Indicative sample prices for this assignment.",
    verifySource: "Verify in CSV sheet",
    addToEstimateBtn: "Add to Estimate",
    addedToEstimateBtn: "Added",
    viewEstimateBar: "View & Download",
    interestedBtn: "I'm interested in selling",
    saveSummaryBtn: "Save Summary",
    chips: [
      "I have cardboard boxes to sell",
      "What is the rate for PET bottles?",
      "How do I list scrap on a B2B marketplace?",
      "What is the minimum quantity for pickup?",
    ],
  },
  hi: {
    subtitle: "स्क्रैप विक्रेता गाइड",
    welcome:
      "नमस्ते! मैं **Recykal साथी** हूँ। बताइए आपके पास कौन सा स्क्रैप है या उसकी फोटो अपलोड करें।",
    placeholder: "गत्ता, बोतल, AC, या gatta/loha लिखें...",
    sheetBtn: "सैंपल शीट",
    leadBtn: "डिटेल्स भेजें",
    sampleNotice: (n) => `केवल सैंपल डेटा · ${n}-आइटम शीट से रेट`,
    tryAsking: "पूछने के लिए टैप करें",
    thinking: "सैंपल प्राइस शीट देख रहे हैं...",
    estValue: "अनुमानित स्क्रैप मूल्य",
    matLabel: "सामग्री",
    condLabel: "स्थिति / ग्रेड",
    qtyLabel: "मात्रा",
    rateLabel: "अनुमानित रेट",
    notSpecified: "कुल मूल्य के लिए मात्रा बताएं",
    cardDisclaimer: "यह केवल सैंपल / सांकेतिक कीमतें हैं।",
    verifySource: "CSV शीट में सत्यापित करें",
    addToEstimateBtn: "लिस्ट में जोड़ें",
    addedToEstimateBtn: "जुड़ा हुआ",
    viewEstimateBar: "देखें और डाउनलोड करें",
    interestedBtn: "मैं बेचने में रुचि रखता हूँ",
    saveSummaryBtn: "सारांश सेव करें",
    chips: [
      "मेरे पास गत्ता (cardboard) है",
      "पानी की प्लास्टिक बोतल का क्या रेट है?",
      "B2B मार्केटप्लेस पर स्क्रैप कैसे बेचें?",
      "पिकअप के लिए कम से कम कितना वजन चाहिए?",
    ],
  },
};

function hasUserMessages(session: ChatSession): boolean {
  return session.messages.some((m) => m.role === "user");
}

function createSession(lang: Language): ChatSession {
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: lang === "hi" ? "नई चैट" : "New Chat",
    language: lang,
    updatedAt: Date.now(),
    messages: [
      {
        id: "welcome",
        role: "assistant",
        text: UI_COPY[lang].welcome,
      },
    ],
  };
}

function PhotoConfirmationCard({
  materials,
  language,
  disabled,
  onConfirm,
}: {
  materials: PhotoIdentifiedMaterial[];
  language: Language;
  disabled: boolean;
  onConfirm: (selected: PhotoIdentifiedMaterial[]) => void;
}) {
  const [checked, setChecked] = useState<boolean[]>(() =>
    materials.map((m) => m.confidence !== "low")
  );

  const selectedCount = checked.filter(Boolean).length;

  return (
    <div className="ml-9 max-w-[83%] overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
      <div className="border-b border-emerald-100 bg-emerald-50/90 px-3.5 py-2.5">
        <p className="text-xs font-semibold text-emerald-900">
          {language === "hi"
            ? "फोटो में पहचानी गई सामग्री"
            : "Materials identified in your photo"}
        </p>
      </div>
      <div className="divide-y divide-slate-100 px-3.5 py-1">
        {materials.map((mat, idx) => (
          <label
            key={`${mat.material}-${idx}`}
            className="flex cursor-pointer items-start gap-2.5 py-2.5"
          >
            <input
              type="checkbox"
              disabled={disabled}
              checked={checked[idx] ?? false}
              onChange={(e) => {
                const next = [...checked];
                next[idx] = e.target.checked;
                setChecked(next);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  {mat.material}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                    mat.confidence === "high"
                      ? "bg-emerald-100 text-emerald-800"
                      : mat.confidence === "medium"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {mat.confidence}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {mat.possibleGrade}
                {mat.visibleCondition ? ` · ${mat.visibleCondition}` : ""}
              </p>
            </div>
          </label>
        ))}
      </div>
      <div className="border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
        <button
          type="button"
          disabled={disabled || selectedCount === 0}
          onClick={() =>
            onConfirm(materials.filter((_, idx) => checked[idx]))
          }
          className="min-h-[38px] w-full rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
        >
          {language === "hi"
            ? `${selectedCount} सामग्री की पुष्टि करें`
            : `Confirm ${selectedCount} ${selectedCount === 1 ? "material" : "materials"}`}
        </button>
      </div>
    </div>
  );
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-700">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderFormattedText(text: string, isUser: boolean) {
  if (isUser) {
    return <p className="whitespace-pre-wrap">{text}</p>;
  }

  const lines = text.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;

        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span>{renderInlineBold(trimmed.slice(2))}</span>
            </div>
          );
        }

        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

async function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1024;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => reject(new Error("Could not read image."));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error("Could not load file."));
    reader.readAsDataURL(file);
  });
}

function downloadSaleSummary(card: EstimateCardData) {
  const lines = [
    "RECYKAL SAATHI — INDICATIVE SCRAP ESTIMATE",
    "==========================================",
    `Record ID:       ${card.recordId}`,
    `Material:        ${card.material}`,
    `Condition:       ${card.condition}`,
    `Quantity:        ${card.quantity || "Not specified"}`,
    `Indicative Rate: ${card.rate}`,
    `Estimated Value: ${card.estimatedTotal || "Depends on quantity"}`,
    "",
    "Note: Indicative sample prices only. Final price depends on inspection & weighment.",
    `Generated: ${new Date().toLocaleString()}`,
  ].join("\n");

  const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `recykal-estimate-${card.recordId.toLowerCase()}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export function ChatAssistant() {
  const [sessions, setSessions] = useState<ChatSession[]>(() => [
    createSession("en"),
  ]);
  const [activeSessionId, setActiveSessionId] = useState<string>(
    () => sessions[0].id
  );
  const [hydrated, setHydrated] = useState(false);
  const [sheetCount, setSheetCount] = useState<number>(70);

  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [leadOpen, setLeadOpen] = useState(false);
  const [basketOpen, setBasketOpen] = useState(false);
  const [leadPrefill, setLeadPrefill] = useState<{
    material: string;
    quantity: string;
  }>({ material: "", quantity: "" });

  const [listening, setListening] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const voiceTranscriptRef = useRef("");
  const voiceActionRef = useRef<"commit" | "cancel">("commit");
  const usedVoiceRef = useRef(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    if (win.SpeechRecognition || win.webkitSpeechRecognition) {
      setSpeechSupported(true);
    }

    fetch("/api/prices")
      .then((res) => res.json())
      .then((data) => {
        if (typeof data.count === "number" && data.count > 0) {
          setSheetCount(data.count);
        }
      })
      .catch(() => {});

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatSession[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSessions(parsed);
          setActiveSessionId(parsed[0].id);
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const nonEmpty = sessions.filter(hasUserMessages);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nonEmpty));
    } catch {
      try {
        const compact = nonEmpty.map((s) => ({
          ...s,
          messages: s.messages.map((m) => ({
            ...m,
            imageDataUrl: undefined,
          })),
        }));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      } catch {
        // Ignore if storage is completely unavailable
      }
    }
  }, [sessions, hydrated]);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  const language: Language = activeSession.language;
  const messages: ChatMessage[] = activeSession.messages;
  const pinnedItems: EstimateCardData[] = activeSession.pinnedItems ?? [];
  const combinedTotal = computeCombinedTotal(pinnedItems);
  const copy = UI_COPY[language];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, loading, activeSessionId]);

  useEffect(() => {
    if (!listening) {
      setRecordingSec(0);
      return;
    }
    const interval = setInterval(() => {
      setRecordingSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [listening]);

  function updateActiveSession(
    updater: (session: ChatSession) => ChatSession
  ) {
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSession.id ? updater(s) : s))
    );
  }

  function handleLanguageChange(nextLang: Language) {
    updateActiveSession((s) => {
      const onlyWelcome =
        s.messages.length === 1 && s.messages[0].id === "welcome";
      return {
        ...s,
        language: nextLang,
        title:
          onlyWelcome && (s.title === "New Chat" || s.title === "नई चैट")
            ? nextLang === "hi"
              ? "नई चैट"
              : "New Chat"
            : s.title,
        messages: onlyWelcome
          ? [
              {
                id: "welcome",
                role: "assistant",
                text: UI_COPY[nextLang].welcome,
              },
            ]
          : s.messages,
      };
    });
  }

  function handleNewChat() {
    if (!hasUserMessages(activeSession)) {
      setError("");
      setPendingImage(undefined);
      setInput("");
      return;
    }
    const fresh = createSession(language);
    setSessions((prev) => [fresh, ...prev.filter(hasUserMessages)]);
    setActiveSessionId(fresh.id);
    setError("");
    setPendingImage(undefined);
    setInput("");
  }

  function handleSelectSession(id: string) {
    setSessions((prev) =>
      prev.filter((s) => s.id === id || hasUserMessages(s))
    );
    setActiveSessionId(id);
    setError("");
  }

  function handleDeleteSession(id: string) {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fresh = createSession(language);
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (id === activeSession.id) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  }

  function handleQuickReply(option: QuickReplyOption) {
    if (option.mode === "sheet") {
      setSheetOpen(true);
      return;
    }
    if (option.mode === "lead") {
      const lastCard = [...messages]
        .reverse()
        .find((m) => m.estimateCard)?.estimateCard;
      setLeadPrefill({
        material: lastCard?.material ?? "",
        quantity: lastCard?.quantity ?? "",
      });
      setLeadOpen(true);
      return;
    }
    if (option.mode === "photo") {
      fileInputRef.current?.click();
      return;
    }
    if (option.mode === "prefill") {
      const starter =
        option.prefillText ??
        (language === "hi" ? `${option.label}: ` : `${option.label}: `);
      setInput(starter);
      setTimeout(() => {
        textInputRef.current?.focus();
      }, 20);
      return;
    }
    sendMessage(option.label);
  }

  function openLeadFromCard(card: EstimateCardData) {
    setLeadPrefill({
      material: card.material,
      quantity: card.quantity,
    });
    setLeadOpen(true);
  }

  function isItemAdded(card: EstimateCardData): boolean {
    return pinnedItems.some(
      (p) => p.recordId === card.recordId && p.quantity === card.quantity
    );
  }

  function handleAddToEstimate(card: EstimateCardData) {
    if (!card.quantity) {
      setInput(
        language === "hi"
          ? `${card.material.split(" (")[0]} की मात्रा: `
          : `Quantity for ${card.material.split(" (")[0]}: `
      );
      setTimeout(() => textInputRef.current?.focus(), 20);
      return;
    }

    updateActiveSession((s) => {
      const existing = s.pinnedItems ?? [];
      const already = existing.some(
        (p) => p.recordId === card.recordId && p.quantity === card.quantity
      );
      if (already) {
        return {
          ...s,
          pinnedItems: existing.filter(
            (p) => !(p.recordId === card.recordId && p.quantity === card.quantity)
          ),
        };
      }
      return {
        ...s,
        pinnedItems: [...existing, card],
      };
    });
  }

  function stopSpeaking() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
  }

  function speakText(msgId: string, text: string, langHint?: Language) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingMsgId === msgId) {
      stopSpeaking();
      return;
    }

    window.speechSynthesis.cancel();
    const clean = text
      .replace(/\*\*/g, "")
      .replace(/₹/g, "rupees ")
      .replace(/\n+/g, ". ")
      .trim();
    if (!clean) return;

    const utterance = new SpeechSynthesisUtterance(clean);
    const hasDevanagari = /[\u0900-\u097F]/.test(clean);
    utterance.lang = hasDevanagari || langHint === "hi" ? "hi-IN" : "en-IN";
    utterance.rate = 1;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  }

  function startVoiceRecording() {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(
        language === "hi"
          ? "इस ब्राउज़र में वॉइस इनपुट समर्थित नहीं है। कृपया Chrome या Safari का उपयोग करें।"
          : "Voice input is not supported in this browser. Please try Chrome or Safari."
      );
      return;
    }

    setError("");
    voiceTranscriptRef.current = "";
    voiceActionRef.current = "commit";

    const rec = new SpeechRec();
    rec.lang = language === "hi" ? "hi-IN" : "en-IN";
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      let fullTranscript = "";
      for (let i = 0; i < event.results.length; i++) {
        fullTranscript += event.results[i]?.[0]?.transcript || "";
      }
      voiceTranscriptRef.current = fullTranscript.trim();
    };

    rec.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        voiceActionRef.current = "cancel";
        setListening(false);
        setError(
          language === "hi"
            ? "माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र सेटिंग्स में माइक ऑन करें।"
            : "Microphone permission denied. Please allow microphone access."
        );
      } else if (event.error === "no-speech") {
        // Keep listening in continuous mode unless user cancels
      }
    };

    rec.onend = () => {
      setListening(false);
      if (voiceActionRef.current === "commit") {
        const captured = voiceTranscriptRef.current.trim();
        if (captured) {
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${captured}` : captured));
          usedVoiceRef.current = true;
          setTimeout(() => textInputRef.current?.focus(), 20);
        } else {
          setError(
            language === "hi"
              ? "कोई आवाज़ सुनाई नहीं दी। कृपया फिर से बोलें।"
              : "No speech detected. Please tap the mic and speak again."
          );
        }
      }
      voiceTranscriptRef.current = "";
    };

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  function finishVoiceRecording() {
    voiceActionRef.current = "commit";
    recognitionRef.current?.stop();
  }

  function cancelVoiceRecording() {
    voiceActionRef.current = "cancel";
    voiceTranscriptRef.current = "";
    usedVoiceRef.current = false;
    recognitionRef.current?.stop();
    setListening(false);
  }

  async function sendMessage(overrideText?: string) {
    const text = (overrideText ?? input).trim();
    if (!text && !pendingImage) return;
    if (loading) return;

    const targetSessionId = activeSession.id;
    const targetLanguage = activeSession.language;

    setError("");
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text:
        text ||
        (targetLanguage === "hi"
          ? "कृपया इस फोटो में दिख रहे स्क्रैप की पहचान करें और रेट बताएं।"
          : "Please identify this scrap material from the photo."),
      imageDataUrl: pendingImage,
    };

    const nextMessages = [...messages, userMsg];
    const isFirstUserMsg = messages.every((m) => m.role !== "user");
    const derivedTitle = isFirstUserMsg
      ? userMsg.text.slice(0, 38) + (userMsg.text.length > 38 ? "…" : "")
      : activeSession.title;

    setSessions((prev) =>
      prev.map((s) =>
        s.id === targetSessionId
          ? {
              ...s,
              title: derivedTitle,
              updatedAt: Date.now(),
              messages: nextMessages,
            }
          : s
      )
    );

    if (!overrideText) setInput("");
    setPendingImage(undefined);
    setLoading(true);

    try {
      const apiMessages = nextMessages
        .filter((m) => m.id !== "welcome")
        .map((m) => ({
          role: m.role,
          text: m.text,
          imageDataUrl: m.imageDataUrl,
        }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: targetLanguage,
          messages: apiMessages,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
      } else {
        const replyId = `a-${Date.now()}`;
        const replyLang: Language =
          data.detectedLanguage === "hi" ? "hi" : targetLanguage;
        const shouldAutoSpeak = voiceOutputEnabled || usedVoiceRef.current;
        usedVoiceRef.current = false;

        setSessions((prev) =>
          prev.map((s) =>
            s.id === targetSessionId
              ? {
                  ...s,
                  language: replyLang,
                  updatedAt: Date.now(),
                  messages: [
                    ...s.messages,
                    {
                      id: replyId,
                      role: "assistant",
                      text: data.reply,
                      quickReplies: Array.isArray(data.quickReplies)
                        ? data.quickReplies
                        : [],
                      estimateCard: data.estimateCard,
                      photoMaterials: Array.isArray(data.photoMaterials)
                        ? data.photoMaterials
                        : undefined,
                    },
                  ],
                }
              : s
          )
        );

        if (shouldAutoSpeak && data.reply) {
          speakText(replyId, data.reply, replyLang);
        }
      }
    } catch {
      setError(
        targetLanguage === "hi"
          ? "नेटवर्क त्रुटि। कृपया इंटरनेट जांचें और फिर प्रयास करें।"
          : "Network error. Please check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError(
        language === "hi"
          ? "फ़ोटो बहुत बड़ी है (अधिकतम 10 MB)।"
          : "Image file is too large (maximum 10 MB)."
      );
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setPendingImage(dataUrl);
    } catch {
      setError("Could not process that image. Please try another photo.");
    }
  }

  return (
    <div className="min-h-[100dvh] bg-slate-100 sm:flex sm:items-center sm:justify-center sm:p-4">
      <div className="relative mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-white sm:h-[calc(100dvh-2rem)] sm:max-h-[840px] sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-2xl">
        {/* Sleek Mobile-First Header */}
        <header className="shrink-0 bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-700 px-4 pt-3 pb-3 text-white shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-emerald-50 ring-1 ring-white/15 transition hover:bg-white/20"
                aria-label="Open chat history"
                title="Chat history & new chat"
              >
                <Menu className="h-4 w-4" />
              </button>
              <img
                src="/ydeLzuN0QAl34lNhqya5beBm34.png.webp"
                alt="Recykal"
                className="h-6 w-auto object-contain"
              />
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10.5px] font-semibold tracking-wide text-emerald-50 ring-1 ring-white/20">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                Saathi
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !voiceOutputEnabled;
                  setVoiceOutputEnabled(next);
                  if (!next) stopSpeaking();
                }}
                className={`flex h-7 w-7 items-center justify-center rounded-full ring-1 transition ${
                  voiceOutputEnabled
                    ? "bg-white text-emerald-900 ring-white"
                    : "bg-black/20 text-emerald-100 ring-white/15 hover:bg-black/30"
                }`}
                aria-label={voiceOutputEnabled ? "Mute voice replies" : "Enable voice replies"}
                title={voiceOutputEnabled ? "Voice replies ON" : "Voice replies OFF"}
              >
                {voiceOutputEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>

              <div className="flex items-center rounded-full bg-black/25 p-0.5 text-[11px] font-semibold ring-1 ring-white/10">
                {(
                  [
                    { code: "en", label: "EN" },
                    { code: "hi", label: "हिन्दी" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => handleLanguageChange(opt.code)}
                    className={`rounded-full px-2.5 py-1 transition ${
                      language === opt.code
                        ? "bg-white text-emerald-900 shadow-xs"
                        : "text-emerald-100/90 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="flex items-center justify-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/20 backdrop-blur-xs transition active:scale-[0.98] hover:bg-white/20"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-200" />
              <span>{copy.sheetBtn}</span>
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                {sheetCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLeadPrefill({ material: "", quantity: "" });
                setLeadOpen(true);
              }}
              className="flex items-center justify-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 shadow-xs transition active:scale-[0.98] hover:bg-emerald-50"
            >
              <UserPlus className="h-3.5 w-3.5 text-emerald-700" />
              <span>{copy.leadBtn}</span>
            </button>
          </div>
        </header>

        {/* Sample Data Notice */}
        <div className="flex shrink-0 items-center justify-center gap-1.5 border-b border-amber-200/80 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-800">
          <Info className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>{copy.sampleNotice(sheetCount)}</span>
        </div>

        {/* Chat Thread */}
        <main className="flex-1 overflow-y-auto bg-[#f6f9f7] px-3.5 py-4">
          <div className="space-y-3.5">
            {messages.map((m, idx) => {
              const isUser = m.role === "user";
              const isLastAssistant =
                !isUser && idx === messages.length - 1 && !loading;
              const options = isLastAssistant
                ? (m.quickReplies ?? []).filter((opt) => opt.mode !== "sheet")
                : [];

              return (
                <div key={m.id} className="space-y-2.5">
                  <div
                    className={`flex items-end gap-2 ${
                      isUser ? "justify-end" : "justify-start"
                    }`}
                  >
                    {!isUser && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-[10px] font-bold text-white shadow-xs">
                        RS
                      </div>
                    )}

                    <div
                      className={`max-w-[83%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed ${
                        isUser
                          ? "rounded-br-sm bg-gradient-to-br from-emerald-600 to-emerald-700 text-white shadow-sm"
                          : "rounded-bl-sm border border-slate-200/80 bg-white text-slate-800 shadow-2xs"
                      }`}
                    >
                      {m.imageDataUrl && (
                        <img
                          src={m.imageDataUrl}
                          alt="Uploaded scrap"
                          className="mb-2 max-h-48 w-full rounded-xl object-cover"
                        />
                      )}
                      {renderFormattedText(m.text, isUser)}
                      {!isUser && (
                        <div className="mt-2 flex items-center justify-end border-t border-slate-100 pt-1.5">
                          <button
                            type="button"
                            onClick={() => speakText(m.id, m.text, language)}
                            className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2 transition ${
                              speakingMsgId === m.id
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800 shadow-2xs"
                                : "border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/70 hover:text-emerald-800"
                            }`}
                            aria-label={
                              speakingMsgId === m.id ? "Stop reading" : "Listen"
                            }
                            title={
                              speakingMsgId === m.id
                                ? language === "hi"
                                  ? "रोकें"
                                  : "Stop"
                                : language === "hi"
                                  ? "सुनें"
                                  : "Listen"
                            }
                          >
                            {speakingMsgId === m.id ? (
                              <>
                                <span className="flex h-3 items-end gap-0.5">
                                  <span className="h-2 w-0.5 rounded-full bg-emerald-600 animate-pulse" />
                                  <span className="h-3 w-0.5 rounded-full bg-emerald-600 animate-pulse [animation-delay:120ms]" />
                                  <span className="h-1.5 w-0.5 rounded-full bg-emerald-600 animate-pulse [animation-delay:240ms]" />
                                </span>
                                <Square className="h-2.5 w-2.5 fill-current text-emerald-700" />
                              </>
                            ) : (
                              <Volume2 className="h-3.5 w-3.5 text-emerald-700" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Multi-Material Photo Confirmation Card */}
                  {!isUser &&
                    m.photoMaterials &&
                    m.photoMaterials.length > 0 && (
                      <PhotoConfirmationCard
                        materials={m.photoMaterials}
                        language={language}
                        disabled={loading || idx !== messages.length - 1}
                        onConfirm={(selected) => {
                          const names = selected
                            .map((s) => s.material)
                            .join(", ");
                          sendMessage(
                            selected.length === 1
                              ? language === "hi"
                                ? `मेरे पास ${names} है।`
                                : `I have ${names} to sell.`
                              : language === "hi"
                                ? `मेरे पास ${names} है। कृपया इनकी स्थिति और मात्रा पूछें।`
                                : `I have ${names} to sell. Please ask about their condition and quantity.`
                          );
                        }}
                      />
                    )}

                  {/* Marketing Scrap Value Estimate Card */}
                  {!isUser && m.estimateCard && (
                    <div className="ml-9 max-w-[83%] overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
                      <div className="flex items-center justify-between bg-emerald-50/90 px-3.5 py-2.5 border-b border-emerald-100">
                        <span className="text-[11px] font-semibold text-emerald-800">
                          {copy.estValue}
                        </span>
                        <span className="text-sm font-bold text-emerald-900">
                          {m.estimateCard.estimatedTotal || m.estimateCard.rate}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-2 px-3.5 py-2.5 text-xs">
                        <div>
                          <p className="text-[10px] font-medium text-slate-400 uppercase">
                            {copy.matLabel}
                          </p>
                          <p className="font-semibold text-slate-800">
                            {m.estimateCard.material}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-400 uppercase">
                            {copy.condLabel}
                          </p>
                          <p className="font-medium text-slate-700">
                            {m.estimateCard.condition}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-400 uppercase">
                            {copy.qtyLabel}
                          </p>
                          <p className="font-semibold text-slate-800">
                            {m.estimateCard.quantity || copy.notSpecified}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-400 uppercase">
                            {copy.rateLabel}
                          </p>
                          <p className="font-semibold text-emerald-700">
                            {m.estimateCard.rate}
                          </p>
                        </div>
                      </div>
                      <div className="border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] text-slate-500">
                            {copy.cardDisclaimer}
                          </p>
                          <a
                            href={`/api/prices?format=html&highlight=${encodeURIComponent(m.estimateCard.recordId)}#${encodeURIComponent(m.estimateCard.recordId)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-semibold text-emerald-700 hover:text-emerald-900 hover:underline"
                          >
                            <span>{copy.verifySource}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAddToEstimate(m.estimateCard!)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition ${
                              isItemAdded(m.estimateCard!)
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/60"
                            }`}
                          >
                            {isItemAdded(m.estimateCard!) ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span>{copy.addedToEstimateBtn}</span>
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5 text-emerald-600" />
                                <span>{copy.addToEstimateBtn}</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openLeadFromCard(m.estimateCard!)}
                            className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition active:scale-[0.98] hover:bg-emerald-700"
                          >
                            {copy.interestedBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadSaleSummary(m.estimateCard!)}
                            className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
                            title={copy.saveSummaryBtn}
                            aria-label={copy.saveSummaryBtn}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {options.length > 0 && (
                    <div className="space-y-1.5 pl-9">
                      <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                        {language === "hi" ? "आगे चुनें" : "Quick actions"}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {options.map((option) => {
                          const styleByMode: Record<
                            QuickReplyOption["mode"],
                            string
                          > = {
                            send: "border-emerald-200/90 bg-white text-emerald-900 hover:border-emerald-400 hover:bg-emerald-50/70",
                            prefill:
                              "border-emerald-300 border-dashed bg-emerald-50/70 text-emerald-900 hover:border-emerald-500 hover:bg-emerald-100/70",
                            photo:
                              "border-sky-200 bg-sky-50/70 text-sky-900 hover:border-sky-400 hover:bg-sky-100/70",
                            sheet:
                              "border-amber-200 bg-amber-50/80 text-amber-900 hover:border-amber-400 hover:bg-amber-100/70",
                            lead: "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700",
                          };

                          const Icon =
                            option.mode === "prefill"
                              ? PencilLine
                              : option.mode === "photo"
                                ? Camera
                                : option.mode === "sheet"
                                  ? FileSpreadsheet
                                  : option.mode === "lead"
                                    ? UserPlus
                                    : ArrowRight;

                          return (
                            <button
                              key={`${option.mode}-${option.label}`}
                              type="button"
                              onClick={() => handleQuickReply(option)}
                              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-2xl border px-3.5 py-1.5 text-xs font-semibold shadow-2xs transition active:scale-[0.97] ${styleByMode[option.mode]}`}
                            >
                              <Icon
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  option.mode === "lead"
                                    ? "text-emerald-100"
                                    : option.mode === "sheet"
                                      ? "text-amber-700"
                                      : option.mode === "photo"
                                        ? "text-sky-700"
                                        : "text-emerald-600"
                                }`}
                              />
                              <span>{option.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="flex items-end gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-[10px] font-bold text-white">
                  RS
                </div>
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-500 shadow-2xs">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                  {copy.thinking}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}
          </div>

          {messages.length === 1 && (
            <div className="mt-4">
              <p className="mb-2 px-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                {copy.tryAsking}
              </p>
              <div className="space-y-2">
                {copy.chips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => sendMessage(chip)}
                    className="group flex w-full items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 shadow-2xs transition active:scale-[0.99] hover:border-emerald-400 hover:bg-emerald-50/60 hover:text-emerald-900"
                  >
                    <span>{chip}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-500 transition group-hover:translate-x-0.5" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </main>

        {/* Sticky Combined Estimate Summary Bar */}
        {pinnedItems.length > 0 && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-emerald-200 bg-emerald-50 px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <Layers className="h-4 w-4 shrink-0 text-emerald-700" />
              <p className="truncate text-xs font-semibold text-emerald-950">
                {pinnedItems.length}{" "}
                {language === "hi"
                  ? "आइटम"
                  : pinnedItems.length === 1
                    ? "item"
                    : "items"}
                {combinedTotal ? ` · ${combinedTotal}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBasketOpen(true)}
              className="shrink-0 rounded-full bg-emerald-700 px-3 py-1 text-[11px] font-semibold text-white shadow-2xs transition hover:bg-emerald-800"
            >
              {copy.viewEstimateBar}
            </button>
          </div>
        )}

        {/* Pending Image Preview */}
        {pendingImage && (
          <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="relative inline-block">
              <img
                src={pendingImage}
                alt="Scrap preview"
                className="h-16 w-16 rounded-2xl border border-slate-300 object-cover shadow-xs"
              />
              <button
                type="button"
                onClick={() => setPendingImage(undefined)}
                className="absolute -top-1.5 -right-1.5 rounded-full bg-slate-800 p-1 text-white shadow"
                aria-label="Remove image"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {/* Sticky Thumb-Friendly Input Bar */}
        <footer className="shrink-0 border-t border-slate-200/90 bg-white px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          {listening ? (
            <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-emerald-50 px-2.5 py-1.5 shadow-2xs">
              <button
                type="button"
                onClick={cancelVoiceRecording}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-red-200 bg-white text-red-600 shadow-2xs transition active:scale-95 hover:bg-red-50"
                aria-label="Discard voice recording"
                title="Discard audio"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex min-w-0 flex-1 items-center justify-center gap-2.5">
                <span className="flex h-4 items-center gap-0.5">
                  <span className="h-2 w-1 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="h-4 w-1 rounded-full bg-emerald-600 animate-pulse [animation-delay:120ms]" />
                  <span className="h-3 w-1 rounded-full bg-emerald-500 animate-pulse [animation-delay:240ms]" />
                  <span className="h-3.5 w-1 rounded-full bg-emerald-600 animate-pulse [animation-delay:360ms]" />
                </span>
                <span className="truncate text-xs font-semibold text-emerald-900">
                  {language === "hi" ? "सुन रहे हैं..." : "Listening..."}
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
                  {Math.floor(recordingSec / 60)}:
                  {String(recordingSec % 60).padStart(2, "0")}
                </span>
              </div>

              <button
                type="button"
                onClick={finishVoiceRecording}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm transition active:scale-95 hover:bg-emerald-700"
                aria-label="Finish voice recording"
                title="Finish & insert text"
              >
                <Check className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex items-center gap-1.5"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                aria-label="Upload scrap photo"
                title="Upload scrap photo"
              >
                <Camera className="h-4.5 w-4.5" />
              </button>

              {speechSupported && (
                <button
                  type="button"
                  onClick={startVoiceRecording}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                  aria-label="Voice input"
                  title="Speak your query"
                >
                  <Mic className="h-4.5 w-4.5" />
                </button>
              )}

              <input
                ref={textInputRef}
                type="text"
                maxLength={500}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={copy.placeholder}
                className="h-10 min-w-0 flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
              />

              <button
                type="submit"
                disabled={loading || (!input.trim() && !pendingImage)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm transition hover:from-emerald-700 hover:to-teal-700 disabled:opacity-40"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          )}
        </footer>

        <ChatSidebar
          open={sidebarOpen}
          language={language}
          sessions={sessions.filter(hasUserMessages)}
          activeSessionId={activeSession.id}
          onClose={() => setSidebarOpen(false)}
          onNewChat={handleNewChat}
          onSelectSession={handleSelectSession}
          onDeleteSession={handleDeleteSession}
        />
        <PriceSheetModal
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onSelectMaterial={(text) =>
            sendMessage(
              language === "hi"
                ? `${text} के बारे में और इसके सैंपल रेट बताएं।`
                : text
            )
          }
        />
        <LeadCaptureModal
          open={leadOpen}
          language={language}
          initialMaterial={leadPrefill.material}
          initialQuantity={leadPrefill.quantity}
          onClose={() => setLeadOpen(false)}
        />
        <EstimateBasketModal
          open={basketOpen}
          language={language}
          items={pinnedItems}
          onClose={() => setBasketOpen(false)}
          onRemoveItem={(idx) =>
            updateActiveSession((s) => ({
              ...s,
              pinnedItems: (s.pinnedItems ?? []).filter((_, i) => i !== idx),
            }))
          }
          onClearAll={() =>
            updateActiveSession((s) => ({ ...s, pinnedItems: [] }))
          }
          onSellAll={(combinedMat, combinedQty) => {
            setLeadPrefill({
              material: combinedMat,
              quantity: combinedQty,
            });
            setLeadOpen(true);
          }}
        />
      </div>
    </div>
  );
}
