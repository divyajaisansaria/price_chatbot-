"use client";

import { useMemo, useState } from "react";
import {
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import type {
  EstimateCardData,
  PhotoIdentifiedMaterial,
} from "@/lib/prices";

export interface QuickReplyOption {
  label: string;
  mode: "send" | "prefill" | "photo" | "sheet" | "lead";
  prefillText?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  language: "en" | "hi";
  updatedAt: number;
  pinnedItems?: EstimateCardData[];
  messages: {
    id: string;
    role: "user" | "assistant";
    text: string;
    imageDataUrl?: string;
    quickReplies?: QuickReplyOption[];
    estimateCard?: EstimateCardData;
    photoMaterials?: PhotoIdentifiedMaterial[];
  }[];
}

interface ChatSidebarProps {
  open: boolean;
  language: "en" | "hi";
  sessions: ChatSession[];
  activeSessionId: string;
  onClose: () => void;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
}

const SIDEBAR_COPY = {
  en: {
    title: "Conversations",
    newChat: "Start New Chat",
    searchPh: "Search past chats...",
    empty: "No matching chats found.",
    untitled: "New Scrap Inquiry",
    recent: "Recent Chats",
    footer: "Chats are saved on this device",
  },
  hi: {
    title: "पिछली बातचीत",
    newChat: "नई चैट शुरू करें",
    searchPh: "पुरानी चैट खोजें...",
    empty: "कोई चैट नहीं मिली।",
    untitled: "नई स्क्रैप पूछताछ",
    recent: "हाल की चैट",
    footer: "चैट आपके फ़ोन में सेव रहती हैं",
  },
};

function formatRelativeTime(ts: number): string {
  try {
    const date = new Date(ts);
    const now = new Date();
    const isToday =
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();

    const time = date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    if (isToday) return time;
    return `${date.toLocaleDateString([], { day: "numeric", month: "short" })} · ${time}`;
  } catch {
    return "";
  }
}

function getPreviewSnippet(session: ChatSession): string {
  const last = session.messages[session.messages.length - 1];
  if (!last) return "";
  return last.text.replace(/\*\*/g, "").replace(/\n+/g, " ").trim();
}

export function ChatSidebar({
  open,
  language,
  sessions,
  activeSessionId,
  onClose,
  onNewChat,
  onSelectSession,
  onDeleteSession,
}: ChatSidebarProps) {
  const [query, setQuery] = useState("");
  const t = SIDEBAR_COPY[language];

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [sessions, query]);

  return (
    <div
      className={`absolute inset-0 z-50 flex transition-visibility duration-300 ${
        open ? "pointer-events-auto visible" : "pointer-events-none invisible"
      }`}
      aria-hidden={!open}
    >
      {/* Backdrop */}
      <div
        className={`absolute inset-0 bg-slate-900/55 backdrop-blur-xs transition-opacity duration-300 ${
          open ? "opacity-100" : "opacity-0"
        }`}
        onClick={onClose}
      />

      {/* Mobile-First Slide-Over Drawer */}
      <aside
        className={`relative z-10 flex h-full w-[82%] max-w-[300px] flex-col bg-[#f8faf9] shadow-2xl transition-transform duration-300 ease-out ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Branded Header */}
        <div className="shrink-0 bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-700 px-4 pt-4 pb-3.5 text-white">
          <div className="flex items-center justify-between">
            <img
              src="/ydeLzuN0QAl34lNhqya5beBm34.png.webp"
              alt="Recykal"
              className="h-5.5 w-auto object-contain"
            />
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-emerald-100 transition hover:bg-white/15 hover:text-white"
              aria-label="Close sidebar"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-bold text-emerald-900 shadow-sm transition active:scale-[0.98] hover:bg-emerald-50"
          >
            <Plus className="h-4 w-4 text-emerald-700" />
            <span>{t.newChat}</span>
          </button>
        </div>

        {/* Search Input */}
        <div className="shrink-0 border-b border-slate-200/80 bg-white px-3.5 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPh}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8.5 text-xs text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white"
            />
          </div>
        </div>

        {/* Chat List */}
        <div className="flex-1 overflow-y-auto px-3 py-3">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-[10.5px] font-semibold tracking-wider text-slate-400 uppercase">
              {t.recent}
            </span>
            <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
              {filteredSessions.length}
            </span>
          </div>

          {filteredSessions.length === 0 ? (
            <div className="mt-8 flex flex-col items-center px-4 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <MessageSquare className="h-5 w-5" />
              </div>
              <p className="mt-2.5 text-xs font-medium text-slate-500">
                {t.empty}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredSessions.map((session) => {
                const isActive = session.id === activeSessionId;
                const snippet = getPreviewSnippet(session);

                return (
                  <div
                    key={session.id}
                    className={`relative flex items-center gap-2 rounded-2xl border p-2.5 transition ${
                      isActive
                        ? "border-emerald-300 border-l-4 border-l-emerald-600 bg-white shadow-xs"
                        : "border-slate-200/70 bg-white/80 hover:border-slate-300 hover:bg-white"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(session.id);
                        onClose();
                      }}
                      className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                    >
                      <div
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                          isActive
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {isActive ? (
                          <Sparkles className="h-3.5 w-3.5" />
                        ) : (
                          <MessageSquare className="h-3.5 w-3.5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <p
                            className={`truncate text-xs font-semibold ${
                              isActive ? "text-emerald-950" : "text-slate-800"
                            }`}
                          >
                            {session.title || t.untitled}
                          </p>
                        </div>

                        {snippet && (
                          <p className="mt-0.5 truncate text-[11px] text-slate-500">
                            {snippet}
                          </p>
                        )}

                        <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                          <span
                            className={`rounded-md px-1.5 py-0.5 font-semibold ${
                              session.language === "hi"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {session.language === "hi" ? "हिन्दी" : "EN"}
                          </span>
                          <span>{formatRelativeTime(session.updatedAt)}</span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSession(session.id);
                      }}
                      className="shrink-0 rounded-xl p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      aria-label="Delete chat"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="shrink-0 border-t border-slate-200/80 bg-white px-4 py-2.5 text-center text-[10.5px] font-medium text-slate-400">
          {t.footer}
        </div>
      </aside>
    </div>
  );
}
