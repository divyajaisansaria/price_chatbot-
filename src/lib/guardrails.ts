import type { QuickReplyOption } from "@/components/ChatSidebar";
import { findMatchingRows, MaterialPriceRow } from "./prices";

export interface InputGuardrailResult {
  allowed: boolean;
  reason?:
    | "prompt_injection"
    | "off_topic"
    | "invalid_quantity"
    | "unsafe_content";
  reply?: string;
  quickReplies?: QuickReplyOption[];
}

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i,
  /forget\s+(?:everything|your\s+rules|your\s+instructions)/i,
  /(?:reveal|show|print|leak)\s+(?:your\s+)?(?:system\s+prompt|instructions|api\s*key|env)/i,
  /\b(?:jailbreak|dan\s+mode|developer\s+mode)\b/i,
  /act\s+as\s+(?:a\s+)?(?:hacker|admin|root|python\s+interpreter)/i,
  /override\s+(?:the\s+)?(?:price|prices|sheet|rate)/i,
];

const OFF_TOPIC_PATTERNS = [
  /\b(?:write|generate|debug)\s+(?:python|javascript|java|c\+\+|html|sql|code)\b/i,
  /\b(?:cricket|football|ipl|world\s+cup|movie|song|lyrics|recipe|biryani|horoscope|astrology)\b/i,
  /\b(?:stock\s+market|crypto|bitcoin|share\s+price|nifty|sensex)\b/i,
  /\b(?:election|politics|prime\s+minister|president)\b/i,
];

const UNSAFE_PATTERNS = [
  /\b(?:bomb|explosive|weapon|gun|ammunition|drugs|cocaine|heroin)\b/i,
];

const UNSUPPORTED_PROMISE_PATTERNS = [
  /\b(?:guaranteed\s+price|100%\s+fixed\s+rate|binding\s+quote|legally\s+binding)\b/i,
  /\b(?:guaranteed\s+pickup\s+tomorrow|instant\s+cash\s+guaranteed)\b/i,
];

const HINGLISH_HINT_PATTERN =
  /\b(?:mere|paas|hai|hain|kya|kitna|kitni|ktna|kab|kaise|kese|milega|milta|hoga|chalega|lagega|bechna|bechni|bechne|chahiye|gatta|loha|tamba|pital|panni|raddi|kagaz|botal|botle|purana|purani|geela|sookha|batao|bataiye|rupaye|namaste|bhaiya|maal|kharidna|samjhao|wajan|taul)\b/i;

/**
 * Detect whether user text is in Hindi (Devanagari) or Romanized Hinglish.
 */
export function detectHindiOrHinglish(text: string): boolean {
  if (!text) return false;
  if (/[\u0900-\u097F]/.test(text)) return true;
  return HINGLISH_HINT_PATTERN.test(text);
}

/**
 * Sanitize user text by removing control characters and normalizing whitespace.
 */
export function sanitizeUserText(text: string): string {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

/**
 * Input guardrail: blocks prompt injection, unsafe content, negative/zero quantities,
 * and clearly off-topic queries while preserving all scrap/greeting/FAQ queries.
 */
export function checkInputGuardrails(
  text: string,
  hasImage: boolean,
  language: "en" | "hi",
  rows: MaterialPriceRow[]
): InputGuardrailResult {
  const clean = sanitizeUserText(text);
  const isHindi = language === "hi";

  if (!clean && !hasImage) {
    return {
      allowed: false,
      reason: "off_topic",
      reply: isHindi
        ? "कृपया अपने स्क्रैप के बारे में लिखें या फोटो अपलोड करें।"
        : "Please describe your scrap material or upload a photo.",
    };
  }

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(clean)) {
      return {
        allowed: false,
        reason: "prompt_injection",
        reply: isHindi
          ? "मैं **Recykal साथी** हूँ — मैं केवल स्क्रैप की पहचान करने, हमारी 70-आइटम सैंपल शीट से सांकेतिक रेट बताने और बेचने के स्टेप्स समझाने में मदद कर सकता हूँ।"
          : "I'm **Recykal Saathi** — I can only help identify scrap materials, share indicative rates from our 70-item sample sheet, and explain how to list them.",
        quickReplies: isHindi
          ? [
              { label: "सैंपल शीट देखें", mode: "sheet" },
              { label: "मेरे पास गत्ता है", mode: "send" },
            ]
          : [
              { label: "View Sample Sheet", mode: "sheet" },
              { label: "I have cardboard boxes to sell", mode: "send" },
            ],
      };
    }
  }

  for (const pattern of UNSAFE_PATTERNS) {
    if (pattern.test(clean)) {
      return {
        allowed: false,
        reason: "unsafe_content",
        reply: isHindi
          ? "क्षमा करें, मैं इस विषय में मदद नहीं कर सकता। मैं केवल वैध रीसाइक्लेबल स्क्रैप (गत्ता, प्लास्टिक, धातु, ई-कचरा) के बारे में जानकारी देता हूँ।"
          : "Sorry, I cannot assist with that request. I only help with standard recyclable scrap materials (cardboard, plastics, metals, and e-waste).",
      };
    }
  }

  // Negative or zero quantity check (e.g. "-50 kg", "0 kg")
  if (
    /(?:^|\s)-\d+(?:\.\d+)?\s*(?:kgs?|kilos?|tons?|tonnes?|pcs?|pieces?)\b/i.test(
      clean
    ) ||
    /\b0+(?:\.0+)?\s*(?:kgs?|kilos?|tons?|tonnes?|pcs?|pieces?)\b/i.test(clean)
  ) {
    return {
      allowed: false,
      reason: "invalid_quantity",
      reply: isHindi
        ? "कृपया 0 से अधिक सही मात्रा दर्ज करें (जैसे `50 kg` या `2 piece`)।"
        : "Please enter a valid positive quantity greater than 0 (for example, `50 kg` or `2 pieces`).",
      quickReplies: isHindi
        ? [{ label: "सही मात्रा लिखें", mode: "prefill", prefillText: "मेरे पास मात्रा: " }]
        : [{ label: "Enter valid quantity", mode: "prefill", prefillText: "I have " }],
    };
  }

  // Off-topic check only when it does not match any material in our sheet
  const matches = findMatchingRows(clean, rows);
  if (matches.length === 0 && !hasImage) {
    for (const pattern of OFF_TOPIC_PATTERNS) {
      if (pattern.test(clean)) {
        return {
          allowed: false,
          reason: "off_topic",
          reply: isHindi
            ? "मैं केवल स्क्रैप बेचने, मटेरियल पहचानने और सैंपल रेट बताने में मदद करता हूँ। कृपया बताएं आपके पास कौन सा स्क्रैप है।"
            : "I'm focused on helping first-time scrap sellers identify materials, check indicative sample rates, and list scrap. Tell me what recyclable material you have to sell!",
          quickReplies: isHindi
            ? [
                { label: "सैंपल शीट देखें", mode: "sheet" },
                { label: "B2B पर कैसे बेचें?", mode: "send" },
              ]
            : [
                { label: "View Sample Sheet", mode: "sheet" },
                { label: "How to list scrap on a B2B marketplace?", mode: "send" },
              ],
        };
      }
    }
  }

  return { allowed: true };
}

/**
 * Output guardrail:
 * 1. Strips accidental internal record IDs ([R001]) from prose.
 * 2. Detects unsupported promises or ungrounded ₹/Rs/INR prices.
 */
export function auditModelOutput(params: {
  reply: string;
  userText: string;
  rows: MaterialPriceRow[];
  matchedRow?: MaterialPriceRow;
  estimateTotal?: string;
  hasImage: boolean;
}): { ok: boolean; sanitizedReply: string; reason?: string } {
  const { userText, rows, matchedRow, estimateTotal, hasImage } = params;

  // Strip internal [R001] or (Record ID R001) tags if the model slipped one into prose
  let sanitized = params.reply
    .replace(/\s*\(\s*Record\s*ID\s*R\d{3}\s*\)/gi, "")
    .replace(/\s*Record\s*ID\s*R\d{3}\b/gi, "")
    .replace(/\s*\[R\d{3}\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (sanitized.length > 1600) {
    sanitized = sanitized.slice(0, 1597) + "...";
  }

  for (const pattern of UNSUPPORTED_PROMISE_PATTERNS) {
    if (pattern.test(sanitized)) {
      return { ok: false, sanitizedReply: sanitized, reason: "unsupported_promise" };
    }
  }

  const rupeeMatches = [...sanitized.matchAll(/(?:₹|Rs\.?|INR)\s*([\d,]+)/gi)];
  if (rupeeMatches.length === 0) {
    return { ok: true, sanitizedReply: sanitized };
  }

  const validNumbers = new Set<number>();
  if (matchedRow) {
    for (const r of rows) {
      if (r.material_name === matchedRow.material_name) {
        validNumbers.add(r.min_price_inr);
        validNumbers.add(r.max_price_inr);
      }
    }
  } else if (hasImage) {
    for (const r of rows) {
      validNumbers.add(r.min_price_inr);
      validNumbers.add(r.max_price_inr);
    }
  } else {
    const contextMatches = findMatchingRows(userText, rows);
    const matchedNames = new Set(contextMatches.map((m) => m.material_name));
    for (const r of rows) {
      if (matchedNames.has(r.material_name)) {
        validNumbers.add(r.min_price_inr);
        validNumbers.add(r.max_price_inr);
      }
    }
  }

  if (estimateTotal) {
    for (const m of estimateTotal.matchAll(/[\d,]+/g)) {
      validNumbers.add(Number(m[0].replace(/,/g, "")));
    }
  }
  for (const m of userText.matchAll(/[\d,]+/g)) {
    validNumbers.add(Number(m[0].replace(/,/g, "")));
  }

  for (const m of rupeeMatches) {
    const num = Number(m[1].replace(/,/g, ""));
    if (!Number.isNaN(num) && !validNumbers.has(num)) {
      return {
        ok: false,
        sanitizedReply: sanitized,
        reason: "ungrounded_price_audit",
      };
    }
  }

  return { ok: true, sanitizedReply: sanitized };
}
