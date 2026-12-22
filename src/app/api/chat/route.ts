import { GoogleGenAI, Type } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 30;
import type { QuickReplyOption } from "@/components/ChatSidebar";
import { LISTING_STEPS_AND_FAQ, matchDeterministicFaq } from "@/lib/faq";
import {
  auditModelOutput,
  checkInputGuardrails,
  detectHindiOrHinglish,
  sanitizeUserText,
} from "@/lib/guardrails";
import {
  buildCompactMaterialTaxonomy,
  buildValidatedEstimateCard,
  EstimateCardData,
  findMatchingRows,
  formatPriceBand,
  loadPriceSheet,
  MaterialPriceRow,
  serializeCompactSheetForPrompt,
  validatePhotoIdentification,
} from "@/lib/prices";
import { checkRateLimit } from "@/lib/rateLimit";

interface ChatMessageInput {
  role: "user" | "assistant";
  text: string;
  imageDataUrl?: string;
}

interface ChatRequestBody {
  messages?: ChatMessageInput[];
  language?: "en" | "hi";
}

const LANGUAGE_INSTRUCTIONS: Record<"en" | "hi", string> = {
  en: `SELECTED LANGUAGE: ENGLISH
- You MUST reply strictly in clear, simple English (even if the user types Hindi/Hinglish scrap words like "gatta", "raddi", "panni", or "loha" — understand them using the sheet aliases and answer in English).`,
  hi: `SELECTED LANGUAGE: HINDI / HINGLISH
- You MUST reply in simple, conversational Hindi or Hinglish (you may use Devanagari Hindi with natural English/Hinglish trade terms like "गत्ता (Cardboard / OCC)", "PET बोतल", "₹14–₹18/kg").
- Understand both Devanagari Hindi (e.g., "मेरे पास गत्ता है") and Romanized Hinglish (e.g., "gatta bechna hai", "pet bottle ka rate kya hai") seamlessly. If the user writes in Hinglish, replying in natural Hinglish or simple Hindi is great.`,
};

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(
    /^data:(image\/(?:jpeg|jpg|png|webp|heic|heif));base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) return null;
  return { mimeType: match[1] === "image/jpg" ? "image/jpeg" : match[1], data: match[2] };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Request timed out after ${ms}ms`)),
      ms
    );
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}

/**
 * Deterministic fallback response when Gemini API is unavailable, misconfigured, or rate-limited.
 */
function buildFallbackResponse(
  lastUserText: string,
  allUserText: string,
  hasImage: boolean,
  language: "en" | "hi",
  rows: MaterialPriceRow[]
): {
  reply: string;
  quickReplies: QuickReplyOption[];
  estimateCard?: EstimateCardData;
  fallback: boolean;
} {
  const q = lastUserText.toLowerCase();
  const isHindi = language === "hi";

  const isPaymentQuery = /payment|pay|paid|upi|bank|settlement|पेमेंट|पैसा|भुगतान/.test(
    q
  );
  if (isPaymentQuery) {
    return {
      reply: isHindi
        ? "**पेमेंट और पिकअप जानकारी:**\n- **पेमेंट कब मिलता है:** पिकअप या सुविधा केंद्र पर वास्तविक तौल (weighment) और ग्रेड जांच के बाद UPI / बैंक ट्रांसफर से डिजिटल पेमेंट किया जाता है।\n- **न्यूनतम मात्रा:** आमतौर पर पिकअप के लिए 100–500 kg बल्क स्क्रैप (या एक से अधिक उपकरण) होना चाहिए।"
        : "**Payment & Pickup Guidance:**\n- **When you get paid:** Payment is settled digitally via bank transfer or UPI after actual weighment and grade verification at pickup or facility.\n- **Minimum quantity:** Usually 100–500 kg for bulk scrap (or multiple whole appliances) for pickup.",
      quickReplies: isHindi
        ? [
            { label: "B2B पर कैसे बेचें?", mode: "send" },
            { label: "सैंपल शीट देखें", mode: "sheet" },
            { label: "डिटेल्स भेजें", mode: "lead" },
          ]
        : [
            { label: "How to list & sell?", mode: "send" },
            { label: "View Sample Sheet", mode: "sheet" },
            { label: "Share Seller Details", mode: "lead" },
          ],
      fallback: true,
    };
  }

  if (hasImage && !lastUserText.trim()) {
    return {
      reply: isHindi
        ? "कृपया इस फोटो में दिख रहे स्क्रैप का नाम लिखें (जैसे गत्ता, PET बोतल, लोहा) या नीचे **सैंपल शीट** में देखें।"
        : "Please type the name of the scrap in this photo (e.g. cardboard, PET bottle, iron) or browse the **Sample Sheet**.",
      quickReplies: isHindi
        ? [
            { label: "स्क्रैप का नाम लिखें", mode: "prefill", prefillText: "मेरे पास " },
            { label: "सैंपल शीट देखें", mode: "sheet" },
            { label: "डिटेल्स भेजें", mode: "lead" },
          ]
        : [
            { label: "Type scrap name", mode: "prefill", prefillText: "I have " },
            { label: "View Sample Sheet", mode: "sheet" },
            { label: "Share Seller Details", mode: "lead" },
          ],
      fallback: true,
    };
  }

  let matches = findMatchingRows(lastUserText, rows);
  const matchedInLastTurn = matches.length > 0;
  if (!matchedInLastTurn && allUserText.trim() !== lastUserText.trim()) {
    matches = findMatchingRows(allUserText, rows);
  }
  const isExplicitHowTo =
    /how\s+(?:to|do|can)|steps|process|list\s+(?:scrap|my)|minimum|min\s+qty|pickup|कैसे\s+बेच|कितना\s+वजन|न्यूनतम/.test(
      q
    );

  if (isExplicitHowTo && matches.length === 0) {
    return {
      reply: isHindi
        ? "**B2B मार्केटप्लेस पर बेचने के 4 आसान स्टेप्स:**\n- **1. साफ़ फोटो:** दिन की रोशनी में स्क्रैप की फोटो लें।\n- **2. मात्रा:** अनुमानित वजन (kg) या पीस की संख्या लिखें।\n- **3. लोकेशन:** शहर/पिनकोड और गाड़ी आने की जानकारी दें।\n- **4. पिकअप और पेमेंट:** पिकअप स्लॉट चुनें; तौल के बाद UPI/बैंक से पेमेंट मिलता है।\n\n**न्यूनतम मात्रा:** आमतौर पर 100–500 kg बल्क स्क्रैप (या पूरे उपकरण) के लिए पिकअप होता है।"
        : "**4 Simple Steps to List on a B2B Marketplace:**\n- **1. Photos:** Take clear daylight photos showing sorting & condition.\n- **2. Quantity:** Estimate weight (kg) or unit count (AC, TV, etc.).\n- **3. Location:** Share your city/pincode and truck/tempo access.\n- **4. Pickup & Payment:** Schedule pickup; payout happens digitally after weighment.\n\n**Minimum quantity:** Typically 100–500 kg for bulk scrap (or multiple whole appliances).",
      quickReplies: isHindi
        ? [
            { label: "सैंपल शीट देखें", mode: "sheet" },
            { label: "डिटेल्स भेजें", mode: "lead" },
          ]
        : [
            { label: "View Sample Sheet", mode: "sheet" },
            { label: "Share Seller Details", mode: "lead" },
          ],
      fallback: true,
    };
  }

  if (matches.length > 0) {
    const primary = matches[0];
    // Prevent stale quantities from earlier materials bleeding into a new material query
    const qtySource = matchedInLastTurn ? lastUserText : allUserText;
    const estimateCard = buildValidatedEstimateCard(
      primary,
      qtySource,
      lastUserText
    );
    const lines = matches.slice(0, 4).map(
      (r) =>
        `- **${r.material_name} (${r.grade})**: **${formatPriceBand(r)}** — ${r.condition}`
    );

    const totalLine = estimateCard.estimatedTotal
      ? isHindi
        ? `\n\nअनुमानित कुल मूल्य (${estimateCard.quantity}): **${estimateCard.estimatedTotal}** (सैंपल डेटा)`
        : `\n\nEstimated value (${estimateCard.quantity}): **${estimateCard.estimatedTotal}** (Sample Data)`
      : "";

    const isSmallKg =
      primary.unit === "kg" &&
      estimateCard.quantity &&
      ((estimateCard.minTotal ?? 0) < primary.min_price_inr * 10 ||
        /\b0\.\d+\s*kg\b/i.test(estimateCard.quantity));

    const smallQtyNote = isSmallKg
      ? isHindi
        ? "\n\n**नोट:** यह मात्रा बल्क पिकअप (आमतौर पर 100–500 kg) से कम है। आप नई/अधिक मात्रा लिख सकते हैं या कोई अन्य स्क्रैप चुन सकते हैं।"
        : "\n\n**Note:** This is a small quantity below our typical 100–500 kg bulk pickup minimum. Would you like to enter a new quantity or check another scrap item?"
      : "";

    const qtyOption: QuickReplyOption = isHindi
      ? {
          label: isSmallKg ? "नई मात्रा लिखें" : "मात्रा लिखें (kg/पीस)",
          mode: "prefill",
          prefillText: "मेरे पास मात्रा: ",
        }
      : {
          label: isSmallKg ? "Enter new quantity" : "Enter quantity",
          mode: "prefill",
          prefillText: "My quantity is ",
        };

    const newItemOption: QuickReplyOption = isHindi
      ? { label: "नया आइटम चुनें", mode: "prefill", prefillText: "मेरे पास " }
      : { label: "Select new item", mode: "prefill", prefillText: "I have " };

    // If user hasn't picked a specific grade yet and multiple grades exist, offer top 3 grade pills first
    const uniqueGrades = Array.from(
      new Set(
        matches
          .filter((m) => m.material_name === primary.material_name)
          .map((m) => m.grade)
          .filter((g) => !/unspecified/i.test(g))
      )
    ).slice(0, 3);

    const gradeSource = (matchedInLastTurn ? lastUserText : allUserText).toLowerCase();
    const gradeAlreadySpecified = uniqueGrades.some((g) =>
      gradeSource.includes(g.toLowerCase())
    );

    const gradePills: QuickReplyOption[] =
      uniqueGrades.length > 1 && !gradeAlreadySpecified
        ? uniqueGrades.map((g) => ({
            label: `${primary.material_name} (${g})`,
            mode: "send",
          }))
        : [];

    return {
      reply: isHindi
        ? `हमारी **सैंपल प्राइस शीट (Sample Data Only)** में ये मिलते-जुलते रेट मिले:\n${lines.join("\n")}${totalLine}${smallQtyNote}`
        : `Here are the matching rates from our **Sample Price Sheet (Sample Data Only)**:\n${lines.join("\n")}${totalLine}${smallQtyNote}`,
      quickReplies:
        gradePills.length > 0
          ? [
              ...gradePills,
              ...(estimateCard.estimatedTotal ? [] : [qtyOption]),
            ].slice(0, 4)
          : isHindi
            ? [
                ...(isSmallKg || !estimateCard.estimatedTotal ? [qtyOption] : []),
                ...(isSmallKg ? [newItemOption] : []),
                { label: "डिटेल्स भेजें", mode: "lead" },
              ]
            : [
                ...(isSmallKg || !estimateCard.estimatedTotal ? [qtyOption] : []),
                ...(isSmallKg ? [newItemOption] : []),
                { label: "Share Seller Details", mode: "lead" },
              ],
      estimateCard,
      fallback: true,
    };
  }

  return {
    reply: isHindi
      ? "यह आइटम हमारी 70-आइटम सैंपल प्राइस शीट में नहीं मिला। आप **सैंपल शीट** देख सकते हैं या **डिटेल्स भेजें** पर जाकर अपनी जानकारी सेव कर सकते हैं।"
      : "This item is not listed in our 70-item sample price sheet. You can browse the **Sample Sheet** or tap **Share Seller Details** so a buyer can assist you.",
    quickReplies: isHindi
      ? [
          { label: "दूसरा स्क्रैप पूछें", mode: "prefill", prefillText: "मेरे पास " },
          { label: "सैंपल शीट देखें", mode: "sheet" },
          { label: "डिटेल्स भेजें", mode: "lead" },
        ]
      : [
          { label: "Ask another scrap", mode: "prefill", prefillText: "I have " },
          { label: "View Sample Sheet", mode: "sheet" },
          { label: "Share Seller Details", mode: "lead" },
        ],
    fallback: true,
  };
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`${ip}:chat`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many messages. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  let body: ChatRequestBody;
  try {
    body = (await req.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 });
  }

  const messages = body.messages ?? [];
  const language: "en" | "hi" = body.language === "hi" ? "hi" : "en";

  if (messages.length === 0 || messages.length > 40) {
    return NextResponse.json(
      { error: "Conversation must contain between 1 and 40 messages." },
      { status: 400 }
    );
  }

  for (const m of messages) {
    if (m.role !== "user" && m.role !== "assistant") {
      return NextResponse.json(
        { error: "Invalid message role." },
        { status: 400 }
      );
    }
    if (m.text && m.text.length > 1000) {
      return NextResponse.json(
        { error: "Message is too long (maximum 1,000 characters)." },
        { status: 400 }
      );
    }
    if (m.imageDataUrl) {
      if (m.imageDataUrl.length > 2_000_000) {
        return NextResponse.json(
          { error: "Uploaded image is too large (maximum ~1.5 MB)." },
          { status: 400 }
        );
      }
      if (!parseDataUrl(m.imageDataUrl)) {
        return NextResponse.json(
          { error: "Unsupported image format. Please upload JPEG, PNG, or WebP." },
          { status: 400 }
        );
      }
    }
  }

  const rows = loadPriceSheet();
  const rowMap = new Map(rows.map((r) => [r.record_id.toUpperCase(), r]));
  const lastMsg = messages[messages.length - 1];
  const lastUserText = sanitizeUserText(lastMsg.text || "");
  const effectiveLanguage: "en" | "hi" = detectHindiOrHinglish(lastUserText)
    ? "hi"
    : language;

  const inputCheck = checkInputGuardrails(
    lastUserText,
    Boolean(lastMsg.imageDataUrl),
    effectiveLanguage,
    rows
  );
  if (!inputCheck.allowed) {
    return NextResponse.json(
      {
        reply: inputCheck.reply,
        quickReplies: inputCheck.quickReplies ?? [],
        detectedLanguage: effectiveLanguage,
      },
      { headers: { "X-Guardrail-Triggered": inputCheck.reason || "blocked" } }
    );
  }

  // Deterministic FAQ router: answers common seller questions with zero LLM API calls
  const faqMatch = matchDeterministicFaq(
    lastUserText,
    effectiveLanguage,
    Boolean(lastMsg.imageDataUrl),
    rows
  );
  if (faqMatch.matched) {
    return NextResponse.json(
      {
        reply: faqMatch.reply,
        quickReplies: faqMatch.quickReplies,
        detectedLanguage: effectiveLanguage,
      },
      { headers: { "X-FAQ-Matched": faqMatch.intents.join(",") } }
    );
  }

  const allUserText = messages
    .filter((m) => m.role === "user")
    .map((m) => sanitizeUserText(m.text || ""))
    .join(" ");

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return NextResponse.json(
      {
        ...buildFallbackResponse(
          lastMsg.text || "",
          allUserText,
          Boolean(lastMsg.imageDataUrl),
          effectiveLanguage,
          rows
        ),
        detectedLanguage: effectiveLanguage,
      },
      { headers: { "X-Fallback-Reason": "missing_api_key" } }
    );
  }

  try {
    const primaryModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const fallbackModels = ["gemini-3.5-flash-lite"];
    const modelsToTry = [
      primaryModel,
      ...fallbackModels.filter((m) => m !== primaryModel),
    ];
    const ai = new GoogleGenAI({ apiKey });

    // A, B & C: Dedicated price-free photo identification branch
    if (lastMsg.imageDataUrl) {
      const parsedImg = parseDataUrl(lastMsg.imageDataUrl);
      if (parsedImg) {
        const taxonomyJson = buildCompactMaterialTaxonomy(rows);
        const photoInstruction = `You are a scrap material visual identifier for Recykal Saathi.
${LANGUAGE_INSTRUCTIONS[effectiveLanguage]}

RULES (CRITICAL):
- Identify ONLY what scrap material(s) are visible in the photo using the MATERIAL TAXONOMY below.
- Do NOT calculate, mention, or predict any prices.
- If multiple scrap materials are visible (e.g. cardboard + plastic bottles + metal), list each one in "materials".
- If the photo does NOT appear to show recyclable scrap, set "isScrap": false and "materials": [].
- Provide a short, polite "clarification" question in the target language asking the seller to confirm the identified material(s) and condition.

MATERIAL TAXONOMY (NAMES & GRADES ONLY — NO PRICES):
${taxonomyJson}`;

        const photoContents = [
          {
            role: "user" as const,
            parts: [
              {
                text:
                  lastUserText ||
                  "Identify all recyclable scrap materials visible in this photo.",
              },
              {
                inlineData: {
                  mimeType: parsedImg.mimeType,
                  data: parsedImg.data,
                },
              },
            ],
          },
        ];

        let photoResp: Awaited<
          ReturnType<typeof ai.models.generateContent>
        > | null = null;
        let photoErr: unknown = null;

        for (const modelName of modelsToTry) {
          try {
            photoResp = await withTimeout(
              ai.models.generateContent({
                model: modelName,
                contents: photoContents,
                config: {
                  systemInstruction: photoInstruction,
                  temperature: 0.2,
                  responseMimeType: "application/json",
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      isScrap: { type: Type.BOOLEAN },
                      materials: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            material: { type: Type.STRING },
                            possibleGrade: { type: Type.STRING },
                            visibleCondition: { type: Type.STRING },
                            confidence: {
                              type: Type.STRING,
                              enum: ["high", "medium", "low"],
                            },
                          },
                          required: [
                            "material",
                            "possibleGrade",
                            "visibleCondition",
                            "confidence",
                          ],
                        },
                      },
                      requiresConfirmation: { type: Type.BOOLEAN },
                      clarification: { type: Type.STRING },
                    },
                    required: [
                      "isScrap",
                      "materials",
                      "requiresConfirmation",
                      "clarification",
                    ],
                  },
                },
              }),
              15000
            );
            break;
          } catch (err) {
            photoErr = err;
            console.warn(`Photo model ${modelName} failed:`, err);
          }
        }

        if (!photoResp) {
          throw photoErr || new Error("Photo identification failed.");
        }

        const rawPhoto = photoResp.text?.trim() || "";
        const parsedPhotoJson = rawPhoto ? JSON.parse(rawPhoto) : null;
        const validated = validatePhotoIdentification(parsedPhotoJson, rows);

        if (!validated || !validated.isScrap || validated.materials.length === 0) {
          return NextResponse.json({
            reply:
              effectiveLanguage === "hi"
                ? "फोटो से कोई स्पष्ट रीसाइक्लेबल स्क्रैप पहचान में नहीं आया। कृपया साफ़ फोटो अपलोड करें या स्क्रैप का नाम लिखें।"
                : "I couldn't clearly identify a recyclable scrap item in this photo. Please upload a clearer photo or type the material name.",
            quickReplies:
              effectiveLanguage === "hi"
                ? [
                    { label: "स्क्रैप का नाम लिखें", mode: "prefill", prefillText: "मेरे पास " },
                    { label: "साफ़ फोटो अपलोड करें", mode: "photo" },
                  ]
                : [
                    { label: "Type scrap name", mode: "prefill", prefillText: "I have " },
                    { label: "Upload clearer photo", mode: "photo" },
                  ],
            detectedLanguage: effectiveLanguage,
          });
        }

        return NextResponse.json({
          reply:
            validated.clarification ||
            (effectiveLanguage === "hi"
              ? "मैंने फोटो में नीचे दी गई सामग्री पहचानी है। कृपया सही सामग्री की पुष्टि करें:"
              : "Here are the materials I identified in your photo. Please confirm the ones you want to sell:"),
          photoMaterials: validated.materials,
          quickReplies: [],
          detectedLanguage: effectiveLanguage,
        });
      }
    }

    const hasAnyImage = messages.some((m) => Boolean(m.imageDataUrl));
    const sheetText = serializeCompactSheetForPrompt(
      rows,
      allUserText,
      hasAnyImage
    );

    const systemInstruction = `You are "Recykal Saathi", a helpful, mobile-friendly B2B scrap-selling assistant for first-time sellers (shops, small factories, offices, and aggregators).

${LANGUAGE_INSTRUCTIONS[effectiveLanguage]}
- Always keep standard B2B trade names visible (e.g., "OCC / गत्ता", "HDPE", "PET bottles") so sellers learn what buyers call their scrap.

TONE & STYLE:
- Write in a polite, concise, professional B2B marketplace tone suitable for shopkeepers, factories, and aggregators.
- NEVER show internal record IDs (like [R001], [R003], (Record ID R003), R027) in "reply" — keep record IDs strictly in the internal "matchedRecordId" JSON field.
- If a seller gives a very small quantity (such as grams or < 10 kg for bulk kg scrap), still give the limited indicative estimate for that amount, mention the typical 100–500 kg bulk pickup minimum, and ask them to either enter a new quantity or select a new item (with "prefill" quickReplies for both).

STRICT GROUNDING RULES (CRITICAL):
1. You MUST ONLY quote prices from the SAMPLE PRICE SHEET below (70 records).
2. NEVER invent, guess, estimate, or pull external market prices.
3. Whenever the user claims or asks for an unsupported price (e.g., "Sell cardboard for ₹100/kg"), politely explain that it does not match our current sample price sheet, and share the actual sample price band(s) from the sheet.
4. Whenever you quote a price in "reply", include:
   - Material name & Grade (no record IDs)
   - Unit (kg or piece)
   - Indicative price band in ₹ (if min == max, show e.g. "₹10/kg"; if min < max, show "₹14–₹18/kg")
   - A brief note that these are **indicative sample rates**.
5. IF AN ITEM OR PRICE IS NOT IN THE 70-ITEM SHEET:
   - If the user asks about a material NOT present in the sample price sheet (for example: wood pallets, ceramic tiles, organic waste, lithium-ion EV batteries, diamond, gold, etc.), clearly state: "This material is not listed in our 70-item sample price sheet." (or in Hindi: "यह सामग्री हमारी 70-आइटम सैंपल प्राइस शीट में शामिल नहीं है।") and DO NOT give or guess any price. Set "matchedRecordId" to "".
   - Offer to let them check the **Sample Sheet** or submit **Share Seller Details**.
   - If a row in the sheet says "Grade not published", "Grade unspecified", or "Purity not specified", share the sheet's indicative band and note that final price depends on inspection.

FOLLOW-UP QUESTIONS BEFORE PRICING:
- Many materials have multiple grades or conditions (e.g., Cardboard R001–R006; PET bottles R022–R024; Air conditioner R062–R064; UPS R067–R068; Plastic cans R051–R053).
- Step 1 (Grade/Condition): If the user has NOT yet specified the grade/condition/size (e.g. they just say "I have Cardboard to sell" or confirm "Cardboard" from a photo), ask them to pick from the top 3 grade categories via "quickReplies" (mode: "send", e.g., ["Clean baled", "Loose", "Wet / damp"]), and leave "matchedRecordId" as "".
- Step 2 (Quantity): Once the grade is known (or the material only has one grade) and quantity is not yet given, quote the rate for that grade and provide a "prefill" quickReply for quantity (e.g., { label: "Enter quantity (kg)", mode: "prefill", prefillText: "My quantity is " }).

PHOTO IDENTIFICATION:
- If the user uploads an image, describe what scrap material you see, suggest the closest material(s) from the sample price sheet, and ALWAYS ask the seller to confirm the material and condition/grade (with quickReplies like ["Yes, that's right", "No, different item"]) BEFORE quoting a final narrow price or setting "matchedRecordId". If the item in the photo is not in the 70-item sheet, say so clearly without inventing a price.

STRUCTURED OUTPUT FIELDS:
- "reply": Your concise, mobile-friendly response. If quantity and a specific record are known, mention the total calculated value too.
- "quickReplies": 2 to 4 short tap-friendly choices in the selected language:
  - "label": short button text (2–5 words).
  - "mode":
    - "send": sends "label" directly (use for fixed answers like "Dry & clean baled", "Loose", "1.5 ton", "How to list & sell?").
    - "prefill": use whenever the user needs to TYPE a custom value (such as quantity/weight, city/location, or another material name)! Set "prefillText" to a helpful starter phrase (e.g. "My quantity is " or "मेरे पास मात्रा: " or "My location is ") so tapping focuses the input box and lets them type.
    - "photo": opens photo upload (e.g. "Upload scrap photo").
    - "lead": opens Share Seller Details form.
- "matchedRecordId": When you have identified a specific record from the sheet (e.g. "R001", "R027") and are quoting its price, put that exact Record ID here so the UI can display the Estimated Scrap Value card. Otherwise leave it as "".
- "quantityText": If the user mentioned a quantity (e.g. "100 kg", "50 kg", "2 ton", "3 pieces"), put it here (e.g. "100 kg"). Otherwise leave it as "".

SAMPLE PRICE SHEET (70 RECORDS — SAMPLE DATA ONLY):
${sheetText}

${LISTING_STEPS_AND_FAQ}`;

    const contents = messages.map((m) => {
      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (m.text?.trim()) {
        parts.push({ text: m.text.trim() });
      }
      if (m.imageDataUrl) {
        const parsed = parseDataUrl(m.imageDataUrl);
        if (parsed) {
          parts.push({
            inlineData: {
              mimeType: parsed.mimeType,
              data: parsed.data,
            },
          });
        }
      }
      if (parts.length === 0) {
        parts.push({ text: "Please identify this scrap material." });
      }

      return {
        role: m.role === "assistant" ? "model" : "user",
        parts,
      };
    });

    let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null =
      null;
    let lastErr: unknown = null;

    const timeoutMs = hasAnyImage ? 15000 : 10000;
    for (const modelName of modelsToTry) {
      try {
        response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents,
            config: {
              systemInstruction,
              temperature: 0.25,
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  reply: {
                    type: Type.STRING,
                    description:
                      "The assistant's helpful conversational response.",
                  },
                  quickReplies: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        mode: {
                          type: Type.STRING,
                          enum: ["send", "prefill", "photo", "lead"],
                        },
                        prefillText: { type: Type.STRING },
                      },
                      required: ["label", "mode"],
                    },
                    description:
                      "2 to 4 short tap-friendly follow-up options for the user.",
                  },
                  matchedRecordId: {
                    type: Type.STRING,
                    description:
                      "Exact record ID (e.g. R001) if a specific sheet row is quoted, else empty string.",
                  },
                  quantityText: {
                    type: Type.STRING,
                    description:
                      "User's mentioned quantity (e.g. '100 kg') if any, else empty string.",
                  },
                },
                required: [
                  "reply",
                  "quickReplies",
                  "matchedRecordId",
                  "quantityText",
                ],
              },
            },
          }),
          timeoutMs
        );
        break;
      } catch (err) {
        lastErr = err;
        console.warn(`Model ${modelName} failed, trying next if available:`, err);
      }
    }

    if (!response) {
      throw lastErr || new Error("All Gemini models failed.");
    }

    const rawText = response.text?.trim() || "";
    let reply = "";
    let quickReplies: QuickReplyOption[] = [];
    let matchedRecordId = "";
    let quantityText = "";

    if (rawText) {
      try {
        const parsed = JSON.parse(rawText) as {
          reply?: string;
          quickReplies?: Array<QuickReplyOption | string>;
          matchedRecordId?: string;
          quantityText?: string;
        };
        if (parsed.reply?.trim()) reply = parsed.reply.trim();
        if (Array.isArray(parsed.quickReplies)) {
          quickReplies = parsed.quickReplies
            .map((q): QuickReplyOption | null => {
              if (typeof q === "string") {
                const label = q.trim();
                return label ? { label, mode: "send" } : null;
              }
              if (q && typeof q.label === "string" && q.label.trim()) {
                const mode =
                  q.mode === "prefill" ||
                  q.mode === "photo" ||
                  q.mode === "sheet" ||
                  q.mode === "lead"
                    ? q.mode
                    : "send";
                return {
                  label: q.label.trim(),
                  mode,
                  prefillText: q.prefillText?.trim() || undefined,
                };
              }
              return null;
            })
            .filter((q): q is QuickReplyOption => q !== null)
            .slice(0, 4);
        }
        if (parsed.matchedRecordId?.trim()) {
          matchedRecordId = parsed.matchedRecordId.trim().toUpperCase();
        }
        if (parsed.quantityText?.trim()) {
          quantityText = parsed.quantityText.trim();
        }
      } catch {
        reply = rawText;
      }
    }

    if (!reply) {
      return NextResponse.json(
        {
          ...buildFallbackResponse(
            lastMsg.text || "",
            allUserText,
            Boolean(lastMsg.imageDataUrl),
            effectiveLanguage,
            rows
          ),
          detectedLanguage: effectiveLanguage,
        },
        { headers: { "X-Fallback-Reason": "empty_model_reply" } }
      );
    }

    // Server-side price validation: only build estimateCard from verified CSV row
    let estimateCard: EstimateCardData | undefined;
    let matchedRow: MaterialPriceRow | undefined;
    if (matchedRecordId && rowMap.has(matchedRecordId)) {
      matchedRow = rowMap.get(matchedRecordId)!;
      estimateCard = buildValidatedEstimateCard(
        matchedRow,
        quantityText,
        lastMsg.text || ""
      );
    }

    // Strict output guardrail: strip accidental [R001] tags, block unsupported promises & ungrounded prices
    const audit = auditModelOutput({
      reply,
      userText: allUserText,
      rows,
      matchedRow,
      estimateTotal: estimateCard?.estimatedTotal,
      hasImage: hasAnyImage,
    });
    if (!audit.ok) {
      return NextResponse.json(
        {
          ...buildFallbackResponse(
            lastMsg.text || "",
            allUserText,
            Boolean(lastMsg.imageDataUrl),
            effectiveLanguage,
            rows
          ),
          detectedLanguage: effectiveLanguage,
        },
        { headers: { "X-Fallback-Reason": audit.reason || "output_audit" } }
      );
    }

    return NextResponse.json({
      reply: audit.sanitizedReply,
      quickReplies,
      estimateCard,
      detectedLanguage: effectiveLanguage,
    });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    const reason = errMsg.includes("429")
      ? "quota_429"
      : errMsg.includes("403") || errMsg.includes("API_KEY")
        ? "auth_error"
        : "api_error";
    console.error(`Chat API error (${reason}):`, error);
    return NextResponse.json(
      {
        ...buildFallbackResponse(
          lastMsg.text || "",
          allUserText,
          Boolean(lastMsg.imageDataUrl),
          effectiveLanguage,
          rows
        ),
        detectedLanguage: effectiveLanguage,
      },
      { headers: { "X-Fallback-Reason": reason } }
    );
  }
}
