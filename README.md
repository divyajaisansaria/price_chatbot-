# Recykal Saathi — Scrap Seller Assistant

**Recykal Saathi** is a mobile-first conversational assistant built to help first-time scrap sellers (shops, small factories, offices, and aggregators) identify their recyclable material, check indicative sample price bands, estimate total scrap value across multiple items, and connect with buyers.

> **Sample Data Notice:** All prices come strictly from [dataset/recykal_material_prices_clean.csv](dataset/recykal_material_prices_clean.csv) (70 items, `R001`–`R070`) and are labeled as **Sample / Indicative Data Only**.

---

## 1. Tech Stack (In Simple Words)

| Layer | Technology Used | Why It's Used |
| :--- | :--- | :--- |
| **Frontend & UI** | **Next.js 16 (App Router) + React + TypeScript + Tailwind CSS** | Renders a fast, mobile-first chat screen (`100dvh`) with strong type safety. |
| **Icons** | **Lucide React** | Clean, lightweight icons for camera, mic, speaker, sheet, and actions. |
| **AI & Vision** | **Google Gemini (`@google/genai`)** | Understands English, Hindi, Hinglish, and scrap photos (`gemini-2.5-flash` with automatic fallback to `gemini-3.5-flash-lite`). |
| **Deterministic FAQ Router** | **Custom Regex + Multi-Intent Engine (`src/lib/faq.ts`)** | Answers 14 common seller FAQ categories (payment, pickup, transport, documents, etc.) with **zero LLM API calls**. |
| **Price Knowledge Base** | **Local CSV (`70` items)** | Holds material names, Hindi/Hinglish aliases, grades, conditions, units (`kg`/`piece`), and INR price bands. |
| **Lead Storage** | **Google Sheets Webhook + Local CSV (`/tmp` fallback on Vercel)** | Saves seller leads persistently to Google Sheets in production (and `dataset/seller_leads.csv` locally). |
| **Chat History** | **Browser `localStorage`** | Saves non-empty conversations and pinned estimates on the user's device without requiring login. |
| **Testing** | **Node.js Built-in Test Runner (`node --test`)** | Verifies pricing, multi-turn memory, FAQ routing, guardrails, and API validation with zero extra dependencies. |

---

## 2. Architecture & How It Connects

```text
Mobile Chat UI (ChatAssistant.tsx)
  ├── ChatSidebar.tsx        --> Saves non-empty chats & pinned items in localStorage
  ├── PriceSheetModal.tsx    --> Opens /api/prices (JSON, HTML highlighted view, or CSV)
  ├── EstimateBasketModal.tsx--> Combines multiple added items & downloads .txt summary
  └── LeadCaptureModal.tsx   --> Sends consented seller leads to POST /api/leads
        │
        ├── POST /api/chat (maxDuration = 30s)
        │     ├── Check rate limit (rateLimit.ts)
        │     ├── Auto-detect Hindi/Hinglish + check input guardrails (guardrails.ts)
        │     ├── If image attached -> Price-free taxonomy photo ID -> PhotoConfirmationCard
        │     ├── Check 14-category deterministic FAQ router (faq.ts) -> 0 LLM calls
        │     ├── Load & compact 70-item CSV (prices.ts)
        │     ├── Call Gemini (10s text / 15s image timeout, 2.5-flash -> 3.5-flash-lite)
        │     ├── Audit output prices, tags & promises (guardrails.ts)
        │     └── If AI unavailable/audit fails -> buildFallbackResponse() (CSV + FAQ)
        │
        ├── GET /api/prices
        │     └── Serves JSON, downloadable CSV, or HTML table (?highlight=R001)
        │
        └── POST /api/leads
              └── Validates consent & phone -> Google Sheets Webhook / seller_leads.csv (/tmp fallback)
```

### Key Files
* [src/components/ChatAssistant.tsx](src/components/ChatAssistant.tsx) — Main mobile-first chat screen, dedicated voice recording bar (`X` to discard, `✓` to insert), icon-only per-message audio playback (`speechSynthesis`), photo upload, `PhotoConfirmationCard`, quote cards, action-aware follow-up pills, and sticky combined estimate bar.
* [src/components/ChatSidebar.tsx](src/components/ChatSidebar.tsx) — Slide-in chat history drawer with search, New Chat, and delete.
* [src/components/EstimateBasketModal.tsx](src/components/EstimateBasketModal.tsx) — Multi-material basket modal to view combined totals and download a `.txt` summary.
* [src/components/PriceSheetModal.tsx](src/components/PriceSheetModal.tsx) — Searchable 70-item price sheet drawer with **Open Sheet in New Tab** and **CSV** links.
* [src/components/LeadCaptureModal.tsx](src/components/LeadCaptureModal.tsx) — Seller lead form with auto-prefill and required privacy consent.
* [src/app/api/chat/route.ts](src/app/api/chat/route.ts) — Chat endpoint with price-free photo identification, Hindi/Hinglish auto-detection, deterministic FAQ routing, multi-turn memory, structured JSON output, timeout handling, and local CSV fallback.
* [src/app/api/prices/route.ts](src/app/api/prices/route.ts) — Serves JSON, CSV, and highlighted HTML table views.
* [src/app/api/leads/route.ts](src/app/api/leads/route.ts) — Validates and saves seller inquiries.
* [src/lib/prices.ts](src/lib/prices.ts) — CSV parser, price-free material taxonomy (`buildCompactMaterialTaxonomy`), photo JSON validator (`validatePhotoIdentification`), quantity extractor (tons, kg, grams, pieces), and deterministic value calculator.
* [src/lib/faq.ts](src/lib/faq.ts) — 14-category deterministic FAQ router (English, Hindi, Hinglish, typo tolerance, multi-intent, context awareness) + 4-step listing guide.
* [src/lib/guardrails.ts](src/lib/guardrails.ts) — Input & output safety guardrails + Hindi/Hinglish language detector.
* [src/lib/rateLimit.ts](src/lib/rateLimit.ts) — Bounded in-memory IP rate limiter.

---

## 3. Core Functionalities

1. **Separated Photo Identification & Multi-Material Confirmation:**
   * Uploaded photos are sent to Gemini with **only** the price-free material taxonomy (`buildCompactMaterialTaxonomy`).
   * Supports identifying **multiple materials in one photo** via an interactive `PhotoConfirmationCard` with checkboxes and confidence badges (`high` / `medium` / `low`).
   * Confirmed materials flow into the standard **3-category grade selection → quantity (`kg`) → deterministic CSV pricing** flow.
2. **Action-Aware Quick Replies:** Follow-up pills visually distinguish direct answers (`send`), editable inputs (`prefill` — focuses the text box for quantity/item), photo upload (`photo`), and lead capture (`lead`).
3. **Automatic Hindi / Hinglish Detection:** Detects Devanagari Hindi and Romanized Hinglish automatically (even if `EN` is selected) and responds in Hindi/Hinglish.
4. **Deterministic FAQ Router (Zero LLM Cost):** Instantly answers 14 common seller FAQ categories (`PAYMENT`, `PICKUP`, `MINIMUM_QUANTITY`, `TRANSPORTATION`, `PRICE_NEGOTIATION`, `PRICE_VALIDITY`, `MATERIAL_QUALITY`, `MIXED_MATERIALS`, `WEIGHT_VERIFICATION`, `BUYER_CONNECTION`, `REQUIRED_DOCUMENTS`, `ESTIMATE_VS_FINAL`, `GREETING`, `HELP`) with typo tolerance and multi-intent support, without making policy promises.
5. **Voice Input & Voice Output:**
   * **Voice Input:** Tapping the **Mic** opens a dedicated recording bar with a live timer, equalizer, **Cross (`X`)** to discard, and **Check (`✓`)** to insert the full spoken text into the input box.
   * **Voice Output:** Icon-only speaker button on every bot message (`Volume2` / `Stop`) and a header **Voice Replies** toggle.
6. **Scrap Value Calculator & Multi-Material Estimation:** Parses tons, kg, grams (with small-quantity minimum pickup guidance), and pieces. Sellers can tap **Add to Estimate / लिस्ट में जोड़ें** on multiple items, view the combined total, and download a `.txt` summary.
7. **CSV Source Verification Link:** Every estimate card includes a **Verify in CSV sheet** link that opens the full sample sheet in a new tab and highlights the exact source row.
8. **Automatic Seamless Fallback:** If Gemini is down, timed out, or rate-limited, the backend answers directly from the 70-item CSV and FAQ without breaking the user experience.
9. **Lead Capture & Marketing Conversion:** Tapping **I'm interested in selling** opens the lead form automatically prefilled with the seller's material(s) and quantity.

---

## 4. Protection, Guardrails & Security

* **Input Guardrails ([src/lib/guardrails.ts](src/lib/guardrails.ts)):**
  * Blocks prompt injection attempts (*"ignore previous instructions"*, *"reveal system prompt"*, *"override price"*).
  * Redirects clearly off-topic queries (coding, sports, crypto, recipes) and blocks unsafe content.
  * Rejects negative or zero quantities (`-50 kg`, `0 kg`).
  * Caps messages at `1,000` characters, conversations at `40` messages, and images at `~1.5 MB` (only allowing safe raster formats: JPEG, PNG, WebP, HEIC/HEIF — blocking SVG uploads).
* **Output Guardrails ([src/lib/guardrails.ts](src/lib/guardrails.ts) & [src/lib/prices.ts](src/lib/prices.ts)):**
  * **Zero Hallucinated Prices:** Every `₹` / `Rs.` / `INR` amount in the bot's plain-text reply is audited against the matched material's CSV rows, and every Estimate Card is computed deterministically on the server from the CSV.
  * **No Unsupported Promises:** Blocks phrases like *"guaranteed price"* or *"binding quote"*.
  * **Clean Prose:** Strips internal record IDs (`[R001]`, `(Record ID R003)`) from chat prose while keeping them in the verification link.
* **API & Data Security:**
  * **Rate Limiting:** `30 requests/min` per IP on `/api/chat` and `10 requests/min` per IP on `/api/leads` (bounded to `5,000` keys).
  * **Privacy Consent:** `/api/leads` requires explicit consent (`consent: true`) and validates 10–15 digit phone numbers.
  * **CSV Formula Injection Protection:** Prefixes leading `=`, `+`, `-`, `@` characters in lead fields before writing to CSV.
  * **Secret Hygiene:** `.env` and `.env*.local` are excluded in `.gitignore`.

---

## 5. How to Run Locally

### Prerequisites
* **Node.js 20+** (tested on Node `v24.15.0`) and **npm**
* A **Google Gemini API key** (optional for local CSV/FAQ fallback, required for live AI & photo recognition)

### Step-by-Step Instructions
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.local.example` to `.env.local` (or `.env`):
   ```bash
   cp .env.local.example .env.local
   ```
   Open `.env.local` and set your key:
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   GOOGLE_SHEETS_WEBHOOK_URL=
   ```
3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser (or open it in mobile device emulation / from your phone on the same Wi-Fi using your computer's local IP).

4. **Run in production mode locally (optional):**
   ```bash
   npm run build
   npm start
   ```

### Verification & Test Commands
```bash
npm run typecheck   # Runs TypeScript compiler check (tsc --noEmit)
npm run build       # Builds the Next.js production bundle (webpack)
npm test            # Runs all 9 automated end-to-end tests in tests/production.test.mjs
```

---

## 6. Vercel + Google Sheets Deployment

1. In your Google Sheet, open **Extensions → Apps Script**, add a `doPost(e)` handler that appends `[data.timestamp, data.name, data.phone, data.city, data.material, data.quantity, data.language]` to your sheet, and deploy as a **Web App** (accessible to Anyone).
2. Deploy the repository to **Vercel** and set `GEMINI_API_KEY` and `GOOGLE_SHEETS_WEBHOOK_URL` in Project Settings → Environment Variables (no login is required for sellers to use the app).
3. `next.config.ts` includes `outputFileTracingIncludes` so `dataset/recykal_material_prices_clean.csv` is bundled into `/api/**` serverless functions automatically, and `/api/leads` falls back to `/tmp/seller_leads.csv` if the local filesystem is read-only.
