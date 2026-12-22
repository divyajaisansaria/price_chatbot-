# Recykal Saathi — Scrap Seller Assistant

**Recykal Saathi** is a mobile-first conversational assistant built to help first-time scrap sellers (shops, small factories, offices, and aggregators) identify their recyclable material, check indicative sample price bands, estimate total scrap value across multiple items, and learn how to list scrap on a B2B marketplace.

> **Sample Data Notice:** All prices come strictly from [dataset/recykal_material_prices_clean.csv](dataset/recykal_material_prices_clean.csv) (70 items, `R001`–`R070`) and are labeled as **Sample / Indicative Data Only**.

---

## 1. Tech Stack (In Simple Words)

| Layer | Technology Used | Why It's Used |
| :--- | :--- | :--- |
| **Frontend & UI** | **Next.js 16 (App Router) + React + TypeScript + Tailwind CSS** | Renders a fast, mobile-first chat screen (`100dvh`) with strong type safety. |
| **Icons** | **Lucide React** | Clean, lightweight icons for camera, mic, sheet, and actions. |
| **AI & Vision** | **Google Gemini (`@google/genai`)** | Understands English, Hindi, Hinglish, and scrap photos (`gemini-2.5-flash` with automatic fallback to `gemini-3.5-flash-lite`). |
| **Price Knowledge Base** | **Local CSV (`70` items)** | Holds material names, Hindi/Hinglish aliases, grades, conditions, units (`kg`/`piece`), and INR price bands. |
| **Lead Storage** | **Google Sheets Webhook + Local CSV backup** | Saves seller leads persistently to Google Sheets in production (and `dataset/seller_leads.csv` locally). |
| **Chat History** | **Browser `localStorage`** | Saves non-empty conversations on the user's device without requiring login. |
| **Testing** | **Node.js Built-in Test Runner (`node --test`)** | Verifies pricing, multi-turn memory, guardrails, and API validation with zero extra test dependencies. |

---

## 2. Architecture & How It Connects

```text
Mobile Chat UI (ChatAssistant.tsx)
  ├── ChatSidebar.tsx        --> Saves non-empty chats in localStorage
  ├── PriceSheetModal.tsx    --> Opens /api/prices (JSON, HTML highlighted view, or CSV)
  ├── EstimateBasketModal.tsx--> Combines multiple added items & downloads .txt summary
  └── LeadCaptureModal.tsx   --> Sends consented seller leads to POST /api/leads
        │
        ├── POST /api/chat
        │     ├── Check rate limit (rateLimit.ts)
        │     ├── Check input guardrails (guardrails.ts)
        │     ├── Load & compact 70-item CSV (prices.ts) + FAQ (faq.ts)
        │     ├── Call Gemini (9s timeout, 2.5-flash -> 3.5-flash-lite)
        │     ├── Audit output prices & promises (guardrails.ts)
        │     └── If AI unavailable/audit fails -> buildFallbackResponse() (CSV + FAQ)
        │
        ├── GET /api/prices
        │     └── Serves JSON, downloadable CSV, or HTML table (?highlight=R001)
        │
        └── POST /api/leads
              └── Validates consent & phone -> Google Sheets Webhook / seller_leads.csv
```

### Key Files
* [src/components/ChatAssistant.tsx](src/components/ChatAssistant.tsx) — Main mobile-first chat screen, voice input, photo upload, quote cards, and sticky combined estimate bar.
* [src/components/ChatSidebar.tsx](src/components/ChatSidebar.tsx) — Slide-in chat history drawer with search, New Chat, and delete.
* [src/components/EstimateBasketModal.tsx](src/components/EstimateBasketModal.tsx) — Multi-material basket modal to view combined totals and download a `.txt` summary.
* [src/components/PriceSheetModal.tsx](src/components/PriceSheetModal.tsx) — Searchable 70-item price sheet drawer with **Open Sheet in New Tab** and **CSV** links.
* [src/components/LeadCaptureModal.tsx](src/components/LeadCaptureModal.tsx) — Seller lead form with auto-prefill and required privacy consent.
* [src/app/api/chat/route.ts](src/app/api/chat/route.ts) — Chat endpoint with multi-turn memory, structured JSON output, timeout handling, and local CSV fallback.
* [src/app/api/prices/route.ts](src/app/api/prices/route.ts) — Serves JSON, CSV, and highlighted HTML table views.
* [src/app/api/leads/route.ts](src/app/api/leads/route.ts) — Validates and saves seller inquiries.
* [src/lib/prices.ts](src/lib/prices.ts) — CSV parser, compact prompt serializer, quantity extractor, and deterministic value calculator.
* [src/lib/guardrails.ts](src/lib/guardrails.ts) — Input & output safety guardrails.
* [src/lib/rateLimit.ts](src/lib/rateLimit.ts) — In-memory IP rate limiter.
* [src/lib/faq.ts](src/lib/faq.ts) — 4-step marketplace listing guide and FAQ rules.

---

## 3. Core Functionalities

1. **Identify Scrap & Ask Smart Follow-Ups:** Matches local trade terms (like *gatta*, *raddi*, *loha*, *panni*) and asks clarifying questions (e.g., dry & baled vs. loose vs. wet) before quoting a narrow rate.
2. **Action-Aware Tap-to-Select Pills:** Fixed choices send immediately, while open-ended prompts (like entering quantity or location) prefill and focus the text box so sellers don't have to type from scratch.
3. **English & Hindi / Hinglish Support:** Switching between `EN` and `हिन्दी` translates the UI and keeps bot replies strictly in the chosen language (supporting both Devanagari Hindi and Romanized Hinglish).
4. **Photo & Voice Input:** Sellers can snap/upload a scrap photo (client-resized to max `1024px`) for identification with confirmation, or dictate queries via microphone (`en-IN` / `hi-IN`).
5. **Scrap Value Calculator & Multi-Material Estimation:** Calculates item totals (e.g., `100 kg` × `₹14–₹18/kg` = `₹1,400–₹1,800`). Sellers can tap **Add to Estimate / लिस्ट में जोड़ें** on multiple items, view the combined total, and download a `.txt` summary.
6. **CSV Source Verification Link:** Every estimate card includes a **Verify in CSV sheet** link that opens the full sample sheet in a new tab and highlights the exact source row.
7. **Automatic Seamless Fallback:** If Gemini is down, timed out (`>9s`), or rate-limited, the backend answers directly from the 70-item CSV and FAQ without breaking the user experience.
8. **Lead Capture & Marketing Conversion:** Tapping **I'm interested in selling** opens the lead form automatically prefilled with the seller's material(s) and quantity.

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
  * **Clean Prose:** Strips internal record IDs (`[R001]`) from chat prose while keeping them in the verification link.
* **API & Data Security:**
  * **Rate Limiting:** `30 requests/min` per IP on `/api/chat` and `10 requests/min` per IP on `/api/leads` (bounded memory map).
  * **Privacy Consent:** `/api/leads` requires explicit consent (`consent: true`) and validates 10–15 digit phone numbers.
  * **CSV Formula Injection Protection:** Prefixes leading `=`, `+`, `-`, `@` characters in lead fields before writing to CSV.
  * **Secret Hygiene:** `.env` and `.env*.local` are excluded in `.gitignore`.

---

## 5. Setup, Testing & Deployment

### Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.local.example` to `.env.local` (or `.env`) and add your `GEMINI_API_KEY`.
3. Start the development server:
   ```bash
   npm run dev
   ```

### Verification Commands
```bash
npm run typecheck   # TypeScript check
npm run build       # Production build (webpack)
npm test            # Runs 8 automated end-to-end tests in tests/production.test.mjs
```

### Vercel + Google Sheets Deployment
1. In your Google Sheet, open **Extensions → Apps Script**, add a `doPost(e)` handler that appends `[data.timestamp, data.name, data.phone, data.city, data.material, data.quantity, data.language]` to your sheet, and deploy as a **Web App** (accessible to Anyone).
2. Deploy to Vercel and set `GEMINI_API_KEY` and `GOOGLE_SHEETS_WEBHOOK_URL` in Environment Variables (no login is required for sellers to use the app).
3. `next.config.ts` includes `outputFileTracingIncludes` so `dataset/recykal_material_prices_clean.csv` is bundled into `/api/**` serverless functions automatically.
