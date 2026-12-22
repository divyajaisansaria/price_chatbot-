import type { QuickReplyOption } from "@/components/ChatSidebar";
import { findMatchingRows, MaterialPriceRow } from "./prices";

export const LISTING_STEPS_AND_FAQ = `
MARKETPLACE LISTING STEPS (4 SIMPLE STEPS):
1. Photos: Take 3-4 clear daylight photos showing the material clearly, its packaging (baled, loose, bags, or whole units), and any contamination or sorting.
2. Quantity & Packaging: Estimate total weight (kg or tonnes) or unit count (for ACs, fridges, TVs, laptops, batteries, UPS) and note how it is packed.
3. Location & Access: Share your city/pincode and whether a tempo or truck can reach the loading point.
4. Pickup & Payment: Pickup availability, transport charges, minimum quantity, weight verification, and payment terms are confirmed with the buyer based on material, quantity, and location.

POLICY DISCLAIMER:
- Do NOT promise guaranteed free pickup, fixed payment timelines, or fixed minimum quantities—these depend on the buyer, location, material, and quantity.
- All prices in the sheet are SAMPLE / INDICATIVE rates only, not guaranteed purchase prices.
`;

export type FaqIntent =
  | "PAYMENT"
  | "PICKUP"
  | "MINIMUM_QUANTITY"
  | "TRANSPORTATION"
  | "PRICE_NEGOTIATION"
  | "PRICE_VALIDITY"
  | "MATERIAL_QUALITY"
  | "MIXED_MATERIALS"
  | "WEIGHT_VERIFICATION"
  | "BUYER_CONNECTION"
  | "REQUIRED_DOCUMENTS"
  | "ESTIMATE_VS_FINAL"
  | "GREETING"
  | "HELP";

export interface FaqEntry {
  intent: FaqIntent;
  patterns: RegExp[];
  responses: {
    en: string;
    hi: string;
    hinglish: string;
  };
  quickReplies?: {
    en: QuickReplyOption[];
    hi: QuickReplyOption[];
  };
}

export const FAQ_ENTRIES: FaqEntry[] = [
  {
    intent: "PAYMENT",
    patterns: [
      /\b(?:paym[ae]nt|paymnt|paid|payout)\b.*(?:when|how|mode|method|time|get|receive|kab|kaise|kese|milega|hoga)/i,
      /\b(?:when|how)\b.*(?:paid|paym[ae]nt|paymnt|money)/i,
      /\b(?:paise|paisa|bhugtan|payment)\b.*(?:kab|kaise|kese|milega|milta|hoga)/i,
      /भुगतान|पैसे\s*कब|पेमेंट\s*(?:कब|कैसे)/,
    ],
    responses: {
      en: "Payment terms and methods are confirmed with the buyer before collection.",
      hi: "भुगतान की शर्तें और तरीका पिकअप से पहले खरीदार के साथ तय किया जाता है।",
      hinglish:
        "Payment terms aur method collection se pehle buyer ke saath confirm kiye jaate hain.",
    },
  },
  {
    intent: "PICKUP",
    patterns: [
      /\b(?:doorstep|home|shop|factory)\b.*\b(?:pikup|pickup|collect)/i,
      /\b(?:pikup|pickup)\b.*(?:available|hoga|milega|kaise|ghar|from)/i,
      /\b(?:ghar|dukan|factory)\b.*\b(?:pikup|pickup|uthayenge)/i,
      /पिकअप\s*(?:होगा|मिलेगा|कैसे)|घर\s*से\s*पिकअप/,
    ],
    responses: {
      en: "Pickup availability depends on your location, material, and quantity.",
      hi: "पिकअप की उपलब्धता आपकी लोकेशन, सामग्री और मात्रा पर निर्भर करती है।",
      hinglish:
        "Pickup availability aapki location, material aur quantity par depend karti hai.",
    },
  },
  {
    intent: "MINIMUM_QUANTITY",
    patterns: [
      /\b(?:min(?:imum)?)\b.*\b(?:qty|quantity|weight|scrap|kitna|ktna|chahiye)/i,
      /\b(?:kitna|ktna|kam\s*se\s*kam)\b.*\b(?:scrap|weight|wajan|chahiye|hona)/i,
      /न्यूनतम\s*मात्रा|कम\s*से\s*कम\s*कितना/,
    ],
    responses: {
      en: "Minimum quantity depends on the material and buyer requirements.",
      hi: "न्यूनतम मात्रा सामग्री और खरीदार की आवश्यकताओं पर निर्भर करती है।",
      hinglish:
        "Minimum quantity aapke material aur buyer ki requirements par depend karti hai.",
    },
  },
  {
    intent: "TRANSPORTATION",
    patterns: [
      /\b(?:transport(?:ation)?|delivery|freight|gaadi|tempo|truck)\b.*\b(?:charge|charges|cost|fee|kitna|kitne|free)/i,
      /\b(?:transport(?:ation)?)\b.*\b(?:hain|hai|lagega)/i,
      /ट्रांसपोर्ट\s*(?:चार्ज|खर्च|किराया)/,
    ],
    responses: {
      en: "Transportation charges depend on distance, quantity, and buyer terms.",
      hi: "ट्रांसपोर्ट शुल्क दूरी, मात्रा और खरीदार की शर्तों पर निर्भर करता है।",
      hinglish:
        "Transportation charges distance, quantity aur buyer terms par depend karte hain.",
    },
  },
  {
    intent: "PRICE_NEGOTIATION",
    patterns: [
      /\b(?:negotiat|bargain|badh|badega|increase|more\s*price|higher\s*rate)\b/i,
      /\b(?:rate|price)\b.*\b(?:badh|badhega|kam\s*zyada|negotiat)/i,
      /रेट\s*बढ़|मोलभाव|भाव\s*बढ़/,
    ],
    responses: {
      en: "The final price depends on material quality, quantity, and buyer negotiation.",
      hi: "अंतिम कीमत सामग्री की गुणवत्ता, मात्रा और खरीदार से बातचीत पर निर्भर करती है।",
      hinglish:
        "Final price material quality, quantity aur buyer ke saath negotiation par depend karta hai.",
    },
  },
  {
    intent: "PRICE_VALIDITY",
    patterns: [
      /\b(?:valid(?:ity)?|expire|kab\s*tak)\b.*\b(?:rate|price|quote|valid)/i,
      /\b(?:rate|price)\b.*\b(?:kab\s*tak|valid(?:ity)?|change)/i,
      /रेट\s*कब\s*तक|कब\s*तक\s*वैध/,
    ],
    responses: {
      en: "Estimated scrap prices may change with market conditions.",
      hi: "अनुमानित स्क्रैप कीमतें बाजार की स्थिति के अनुसार बदल सकती हैं।",
      hinglish:
        "Estimated scrap prices market conditions ke hisaab se change ho sakte hain.",
    },
  },
  {
    intent: "MATERIAL_QUALITY",
    patterns: [
      /\b(?:gila|geela|wet|moisture|dirty|ganda|contaminated)\b.*\b(?:chalega|acceptable|accept|price|rate|hoga)/i,
      /\b(?:quality|condition|moisture)\b.*\b(?:affect|matter|chalega)/i,
      /गीला\s*(?:गत्ता|कार्डबोर्ड)|गंदा\s*(?:स्क्रैप|गत्ता)/,
    ],
    responses: {
      en: "Material condition, moisture, and contamination affect acceptance and pricing.",
      hi: "सामग्री की स्थिति, नमी और गंदगी स्वीकार्यता और कीमत को प्रभावित करते हैं।",
      hinglish:
        "Material condition, moisture aur contamination acceptance aur pricing ko affect karte hain.",
    },
  },
  {
    intent: "MIXED_MATERIALS",
    patterns: [
      /\b(?:alag[\s-]*alag|multiple|mixed|different)\b.*\b(?:scrap|materials?|items?)\b.*\b(?:bech|sell|combine|ek\s*saath)/i,
      /अलग[\s-]*अलग\s*स्क्रैप|एक\s*साथ\s*बेच/,
    ],
    responses: {
      en: "You can estimate multiple materials separately and add each to your estimate to combine them into a single summary.",
      hi: "आप अलग-अलग सामग्रियों का अनुमान लगाकर उन्हें 'लिस्ट में जोड़ें' से एक साथ जोड़ सकते हैं।",
      hinglish:
        "Aap alag-alag materials ko alag estimate karke 'Add to Estimate' se ek combined summary bana sakte hain.",
    },
  },
  {
    intent: "WEIGHT_VERIFICATION",
    patterns: [
      /\b(?:waight|weight|weighment|wajan|vajan|taul)\b.*\b(?:check|verify|kaise|kese|how|hoga)/i,
      /वजन\s*(?:कैसे|जांच)|तौल\s*कैसे/,
    ],
    responses: {
      en: "Final weight should be verified during the transaction.",
      hi: "अंतिम वजन की जांच लेन-देन के समय की जानी चाहिए।",
      hinglish:
        "Final weight transaction ke dauran verify kiya jaana chahiye.",
    },
  },
  {
    intent: "BUYER_CONNECTION",
    patterns: [
      /\b(?:buyer|buyers|khareedar|kharidar)\b.*\b(?:kaise|kese|how|milega|milenge|connect|find)/i,
      /खरीदार\s*कैसे|बायर\s*कैसे/,
    ],
    responses: {
      en: "Share your material, quantity, and location via **Share Seller Details** to connect with relevant buyers.",
      hi: "संबंधित खरीदारों से जुड़ने के लिए **डिटेल्स भेजें** पर अपनी सामग्री, मात्रा और शहर साझा करें।",
      hinglish:
        "Relevant buyers se connect hone ke liye **Share Seller Details** par apna material, quantity aur location share karein.",
    },
    quickReplies: {
      en: [{ label: "Share Seller Details", mode: "lead" }],
      hi: [{ label: "डिटेल्स भेजें", mode: "lead" }],
    },
  },
  {
    intent: "REQUIRED_DOCUMENTS",
    patterns: [
      /\b(?:docum[ae]nt|documnt|documents|paperwork|gst|invoice|bill|id)\b.*\b(?:need|required|chahiye|lagega|koi)/i,
      /\b(?:koi)\b.*\b(?:docum[ae]nt|documnt|documents|kagaz)\b/i,
      /दस्तावेज़|डॉक्यूमेंट|कागज़ात/,
    ],
    responses: {
      en: "Documentation requirements depend on the buyer and transaction type.",
      hi: "दस्तावेज़ों की आवश्यकता खरीदार और लेन-देन के प्रकार पर निर्भर करती है।",
      hinglish:
        "Documentation requirements buyer aur transaction type par depend karti hain.",
    },
  },
  {
    intent: "ESTIMATE_VS_FINAL",
    patterns: [
      /\b(?:final\s*price|exact\s*price|guaranteed\s*price|pakka\s*rate)\b/i,
      /\b(?:kya\s*(?:ye|yeh)\s*final)\b/i,
      /फाइनल\s*प्राइस|पक्का\s*रेट/,
    ],
    responses: {
      en: "This is an estimated sample value, not a guaranteed purchase price.",
      hi: "यह केवल एक अनुमानित सैंपल मूल्य है, गारंटीड खरीद मूल्य नहीं।",
      hinglish:
        "Yeh sirf ek estimated sample value hai, guaranteed purchase price nahi.",
    },
  },
  {
    intent: "GREETING",
    patterns: [
      /^(?:hi+|hello+|hey+|namaste|namaskar|hii+|hola|नमस्ते|नमस्कार)[!.\s]*$/i,
    ],
    responses: {
      en: "Hello! Tell me what scrap material you want to sell, or upload a photo.",
      hi: "नमस्ते! बताइए आप कौन सा स्क्रैप बेचना चाहते हैं, या उसकी फोटो अपलोड करें।",
      hinglish:
        "Namaste! Batayein aap kaun sa scrap bechna chahte hain, ya photo upload karein.",
    },
    quickReplies: {
      en: [
        { label: "I have cardboard boxes to sell", mode: "send" },
        { label: "Upload scrap photo", mode: "photo" },
      ],
      hi: [
        { label: "मेरे पास गत्ता (cardboard) है", mode: "send" },
        { label: "फोटो अपलोड करें", mode: "photo" },
      ],
    },
  },
  {
    intent: "HELP",
    patterns: [
      /\b(?:how\s+does\s+this\s+work|how\s+to\s+use|help\s+me|kaise\s+kaam\s+karta)\b/i,
      /यह\s*कैसे\s*काम\s*करता|मदद/,
    ],
    responses: {
      en: "Enter your scrap material, quantity, and condition (or upload a photo) to get an indicative sample estimate and listing steps.",
      hi: "सांकेतिक सैंपल अनुमान और बेचने के स्टेप्स पाने के लिए अपनी स्क्रैप सामग्री, मात्रा और स्थिति लिखें (या फोटो अपलोड करें)।",
      hinglish:
        "Indicative sample estimate aur listing steps paane ke liye apna scrap material, quantity aur condition likhein (ya photo upload karein).",
    },
    quickReplies: {
      en: [
        { label: "I have cardboard boxes to sell", mode: "send" },
        { label: "Upload scrap photo", mode: "photo" },
      ],
      hi: [
        { label: "मेरे पास गत्ता (cardboard) है", mode: "send" },
        { label: "फोटो अपलोड करें", mode: "photo" },
      ],
    },
  },
];

export interface FaqMatchResult {
  matched: boolean;
  intents: FaqIntent[];
  reply: string;
  quickReplies: QuickReplyOption[];
}

/**
 * Deterministic FAQ router: matches single or multiple FAQ intents without any LLM API call.
 * Context-aware: avoids intercepting queries that include a specific quantity + material
 * (e.g. "100 kg dry baled cardboard") or photo uploads.
 */
export function matchDeterministicFaq(
  text: string,
  language: "en" | "hi",
  hasImage: boolean,
  rows: MaterialPriceRow[]
): FaqMatchResult {
  const clean = text.trim();
  if (!clean || hasImage) {
    return { matched: false, intents: [], reply: "", quickReplies: [] };
  }

  // Context awareness: if user provides a concrete quantity + material, let estimation flow handle it
  const hasConcreteQty = /\d+(?:\.\d+)?\s*(?:kgs?|kilos?|tons?|tonnes?|grams?|gms?|pcs?|pieces?|किलो|ग्राम)/i.test(
    clean
  );
  const materialMatches = findMatchingRows(clean, rows);
  if (hasConcreteQty && materialMatches.length > 0) {
    return { matched: false, intents: [], reply: "", quickReplies: [] };
  }

  const matchedEntries: FaqEntry[] = [];
  for (const entry of FAQ_ENTRIES) {
    if (entry.patterns.some((p) => p.test(clean))) {
      matchedEntries.push(entry);
    }
  }

  if (matchedEntries.length === 0) {
    return { matched: false, intents: [], reply: "", quickReplies: [] };
  }

  const hasDevanagari = /[\u0900-\u097F]/.test(clean);
  const variant: "en" | "hi" | "hinglish" =
    language === "en" ? "en" : hasDevanagari ? "hi" : "hinglish";

  const topEntries = matchedEntries.slice(0, 3);
  const reply =
    topEntries.length === 1
      ? topEntries[0].responses[variant]
      : topEntries.map((e) => `- ${e.responses[variant]}`).join("\n");

  const quickReplies: QuickReplyOption[] = [];
  for (const entry of topEntries) {
    const opts = entry.quickReplies?.[language] ?? [];
    for (const opt of opts) {
      if (!quickReplies.some((q) => q.label === opt.label)) {
        quickReplies.push(opt);
      }
    }
  }

  if (quickReplies.length === 0) {
    quickReplies.push(
      language === "hi"
        ? { label: "स्क्रैप का रेट पूछें", mode: "prefill", prefillText: "मेरे पास " }
        : { label: "Check scrap rate", mode: "prefill", prefillText: "I have " },
      language === "hi"
        ? { label: "डिटेल्स भेजें", mode: "lead" }
        : { label: "Share Seller Details", mode: "lead" }
    );
  }

  return {
    matched: true,
    intents: topEntries.map((e) => e.intent),
    reply,
    quickReplies: quickReplies.slice(0, 4),
  };
}
