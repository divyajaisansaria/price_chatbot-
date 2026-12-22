import fs from "node:fs";
import path from "node:path";

export interface MaterialPriceRow {
  record_id: string;
  material_name: string;
  aliases: string[];
  grade: string;
  condition: string;
  unit: string;
  min_price_inr: number;
  max_price_inr: number;
}

let cachedRows: MaterialPriceRow[] | null = null;

/**
 * Parse a single CSV line respecting double-quoted fields and escaped quotes.
 */
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current.trim());
  return fields;
}

/**
 * Load all material price rows from dataset/recykal_material_prices_clean.csv.
 */
export function loadPriceSheet(): MaterialPriceRow[] {
  if (cachedRows) return cachedRows;

  const csvPath = path.join(
    process.cwd(),
    "dataset",
    "recykal_material_prices_clean.csv"
  );
  const raw = fs.readFileSync(csvPath, "utf-8");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    cachedRows = [];
    return cachedRows;
  }

  const rows: MaterialPriceRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 8) continue;

    const minPrice = Number(cols[6]);
    const maxPrice = Number(cols[7]);
    if (Number.isNaN(minPrice) || Number.isNaN(maxPrice)) continue;

    rows.push({
      record_id: cols[0],
      material_name: cols[1],
      aliases: cols[2]
        .split(";")
        .map((a) => a.trim())
        .filter(Boolean),
      grade: cols[3],
      condition: cols[4],
      unit: cols[5],
      min_price_inr: minPrice,
      max_price_inr: maxPrice,
    });
  }

  cachedRows = rows;
  return cachedRows;
}

export function formatPriceBand(row: MaterialPriceRow): string {
  if (row.min_price_inr === row.max_price_inr) {
    return `₹${row.min_price_inr}/${row.unit}`;
  }
  return `₹${row.min_price_inr}–₹${row.max_price_inr}/${row.unit}`;
}

export interface EstimateCardData {
  recordId: string;
  material: string;
  condition: string;
  quantity: string;
  rate: string;
  estimatedTotal: string;
  minTotal?: number;
  maxTotal?: number;
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

/**
 * Extract numeric quantity and unit from user text (e.g., "100 kg", "50kg", "3 pieces", "2 ton").
 */
export function extractQuantity(
  text: string,
  expectedUnit: string
): { amount: number; label: string } | null {
  // Strip currency expressions like "₹100/kg" or "Rs. 50/kg" so prices are never parsed as quantities
  const cleaned = text.replace(
    /(?:₹|rs\.?|inr)\s*\d+(?:\.\d+)?(?:\s*\/\s*[a-z]+)?/gi,
    " "
  );
  const unitLower = expectedUnit.toLowerCase();

  if (unitLower === "kg") {
    const tonMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:tons?|tonnes?|mt)\b/i);
    if (tonMatch) {
      const tons = Number(tonMatch[1]);
      if (tons > 0) {
        const kg = tons * 1000;
        return { amount: kg, label: `${tons} ton (${kg.toLocaleString("en-IN")} kg)` };
      }
    }
    const kgMatch = cleaned.match(
      /(\d+(?:\.\d+)?)\s*(?:kgs?|kilos?|kilograms?|किलो)\b/i
    );
    if (kgMatch) {
      const kg = Number(kgMatch[1]);
      if (kg > 0) {
        return { amount: kg, label: `${kg} kg` };
      }
    }
    const gramMatch = cleaned.match(
      /(\d+(?:\.\d+)?)\s*(?:grams?|gms?|g|ग्राम)\b/i
    );
    if (gramMatch) {
      const grams = Number(gramMatch[1]);
      if (grams > 0) {
        const kg = Number((grams / 1000).toFixed(3));
        return { amount: kg, label: `${grams} g (${kg} kg)` };
      }
    }
  } else {
    const pieceMatch = cleaned.match(
      /(\d+(?:\.\d+)?)\s*(?:pcs?|pieces?|units?|nos?|नग|पीस)\b/i
    );
    if (pieceMatch) {
      const qty = Number(pieceMatch[1]);
      if (qty > 0) {
        return { amount: qty, label: `${qty} ${expectedUnit}` };
      }
    }
    const bareNum = cleaned.match(/\b(\d+)\b/);
    if (bareNum && !/\bton\b/i.test(cleaned)) {
      const qty = Number(bareNum[1]);
      if (qty > 0 && qty <= 500) {
        return { amount: qty, label: `${qty} ${expectedUnit}` };
      }
    }
  }

  return null;
}

/**
 * Validate an estimate card against the authoritative 70-row CSV dataset
 * and deterministically compute the total estimated scrap value.
 * Only checks lastUserText (or Gemini's current-turn quantityText) to prevent
 * stale quantities from earlier materials bleeding into a new query.
 */
export function buildValidatedEstimateCard(
  row: MaterialPriceRow,
  quantityText?: string,
  lastUserText?: string
): EstimateCardData {
  const rate = formatPriceBand(row);
  let qty = quantityText
    ? extractQuantity(quantityText, row.unit)
    : null;
  if (!qty && lastUserText) {
    qty = extractQuantity(lastUserText, row.unit);
  }

  let estimatedTotal = "";
  let minTotal: number | undefined;
  let maxTotal: number | undefined;
  if (qty) {
    minTotal = Math.round(qty.amount * row.min_price_inr);
    maxTotal = Math.round(qty.amount * row.max_price_inr);
    estimatedTotal =
      minTotal === maxTotal
        ? formatInr(minTotal)
        : `${formatInr(minTotal)}–${formatInr(maxTotal)}`;
  }

  return {
    recordId: row.record_id,
    material: `${row.material_name} (${row.grade})`,
    condition: row.condition,
    quantity: qty ? qty.label : "",
    rate,
    estimatedTotal,
    minTotal,
    maxTotal,
  };
}

export interface PhotoIdentifiedMaterial {
  material: string;
  possibleGrade: string;
  visibleCondition: string;
  confidence: "high" | "medium" | "low";
  matchedCsvName?: string;
}

export interface PhotoIdentificationResult {
  isScrap: boolean;
  materials: PhotoIdentifiedMaterial[];
  requiresConfirmation: boolean;
  clarification: string;
}

/**
 * Build a compact price-free material taxonomy from the CSV for photo identification.
 * Gemini sees only material names and grades — zero prices.
 */
export function buildCompactMaterialTaxonomy(rows: MaterialPriceRow[]): string {
  const byName = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!byName.has(r.material_name)) {
      byName.set(r.material_name, new Set());
    }
    byName.get(r.material_name)!.add(r.grade);
  }
  const taxonomy = Array.from(byName.entries()).map(([name, grades]) => ({
    material: name,
    grades: Array.from(grades),
  }));
  return JSON.stringify(taxonomy);
}

/**
 * Strict runtime validator for Gemini's photo identification JSON output,
 * mapping each identified item to the closest CSV material_name.
 */
export function validatePhotoIdentification(
  raw: unknown,
  rows: MaterialPriceRow[]
): PhotoIdentificationResult | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const isScrap = Boolean(obj.isScrap);
  const requiresConfirmation =
    typeof obj.requiresConfirmation === "boolean"
      ? obj.requiresConfirmation
      : true;
  const clarification =
    typeof obj.clarification === "string" ? obj.clarification.trim() : "";

  const materials: PhotoIdentifiedMaterial[] = [];
  if (Array.isArray(obj.materials)) {
    for (const item of obj.materials.slice(0, 6)) {
      if (!item || typeof item !== "object") continue;
      const m = item as Record<string, unknown>;
      const material = typeof m.material === "string" ? m.material.trim() : "";
      if (!material) continue;

      const possibleGrade =
        typeof m.possibleGrade === "string" ? m.possibleGrade.trim() : "";
      const visibleCondition =
        typeof m.visibleCondition === "string" ? m.visibleCondition.trim() : "";
      const conf =
        m.confidence === "high" || m.confidence === "medium" || m.confidence === "low"
          ? m.confidence
          : "medium";

      const csvMatch = findMatchingRows(
        `${material} ${possibleGrade}`,
        rows
      )[0];

      materials.push({
        material: csvMatch ? csvMatch.material_name : material,
        possibleGrade: possibleGrade || csvMatch?.grade || "Grade unconfirmed",
        visibleCondition: visibleCondition || "Visible in photo",
        confidence: conf,
        matchedCsvName: csvMatch?.material_name,
      });
    }
  }

  return {
    isScrap,
    materials,
    requiresConfirmation,
    clarification,
  };
}

/**
 * Compact pipe-delimited serialization (cuts ~60-80% tokens vs full alias dump).
 * When queryText matches specific materials and hasImage is false, includes all grades
 * of the matched materials plus a full list of supported material names.
 */
export function serializeCompactSheetForPrompt(
  rows: MaterialPriceRow[],
  queryText: string,
  hasImage: boolean
): string {
  const allNames = Array.from(new Set(rows.map((r) => r.material_name))).join(
    ", "
  );

  let selected = rows;
  if (!hasImage && queryText.trim()) {
    const matches = findMatchingRows(queryText, rows);
    if (matches.length > 0) {
      const matchedNames = new Set(matches.map((m) => m.material_name));
      selected = rows.filter((r) => matchedNames.has(r.material_name));
    }
  }

  const formattedRows = selected
    .map(
      (r) =>
        `${r.record_id}|${r.material_name}|${r.grade}|${r.condition}|${r.unit}|${r.min_price_inr}-${r.max_price_inr}`
    )
    .join("\n");

  return `SUPPORTED MATERIALS (70-row sheet): ${allNames}\n\nRELEVANT ROWS (id|material|grade|condition|unit|min-max_inr):\n${formattedRows}`;
}

export function serializePriceSheetForPrompt(rows: MaterialPriceRow[]): string {
  return rows
    .map(
      (r) =>
        `${r.record_id} | ${r.material_name} | aliases: ${r.aliases.join(", ")} | grade: ${r.grade} | condition: ${r.condition} | unit: ${r.unit} | price_inr: ${r.min_price_inr}-${r.max_price_inr}`
    )
    .join("\n");
}

const STOP_WORDS = new Set([
  "scrap",
  "have",
  "want",
  "sell",
  "rate",
  "rates",
  "price",
  "prices",
  "old",
  "used",
  "some",
  "need",
  "what",
  "how",
  "much",
  "give",
  "tell",
  "about",
  "item",
  "material",
  "please",
  "this",
  "that",
  "with",
  "for",
  "the",
  "and",
  "mere",
  "paas",
  "hai",
  "kya",
  "ka",
  "ki",
  "ke",
  "bechna",
  "स्क्रैप",
  "पुराना",
  "पुरानी",
  "मेरे",
  "पास",
  "है",
  "का",
  "की",
  "क्या",
  "रेट",
  "बेचना",
]);

const TWO_LETTER_CODES = new Set([
  "ac",
  "ss",
  "pp",
  "ld",
  "hm",
  "ms",
  "tv",
  "pc",
  "aa",
]);

/**
 * Deterministic keyword/alias matcher used as a fallback when the LLM is unavailable.
 */
export function findMatchingRows(
  query: string,
  rows: MaterialPriceRow[]
): MaterialPriceRow[] {
  const normalized = query.toLowerCase().trim();
  if (!normalized) return [];

  const tokens = normalized
    .split(/[\s,?.!।/()-]+/)
    .map((t) => t.trim())
    .filter(
      (t) =>
        !STOP_WORDS.has(t) && (t.length >= 3 || TWO_LETTER_CODES.has(t))
    );

  const scored: { row: MaterialPriceRow; score: number }[] = [];

  for (const row of rows) {
    let score = 0;
    const name = row.material_name.toLowerCase();
    const grade = row.grade.toLowerCase();

    if (normalized.includes(name)) score += 10;
    for (const alias of row.aliases) {
      const a = alias.toLowerCase();
      if (a.length >= 2 && normalized.includes(a)) {
        score += 8;
      }
    }
    for (const tok of tokens) {
      if (name.includes(tok)) score += 3;
      if (grade.includes(tok)) score += 2;
      if (row.aliases.some((a) => a.toLowerCase().includes(tok))) score += 2;
    }

    if (score > 0) {
      scored.push({ row, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 6).map((s) => s.row);
}
