import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";

interface LeadPayload {
  name?: string;
  phone?: string;
  city?: string;
  material?: string;
  quantity?: string;
  language?: string;
  consent?: boolean;
}

function escapeCsvField(value: string): string {
  let clean = value.replace(/\r?\n/g, " ").trim();
  // Prevent CSV/spreadsheet formula injection
  if (/^[=+\-@]/.test(clean)) {
    clean = `'${clean}`;
  }
  if (clean.includes(",") || clean.includes('"')) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`${ip}:leads`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many submissions. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  try {
    const body = (await req.json()) as LeadPayload;
    const name = (body.name ?? "").trim();
    const phone = (body.phone ?? "").trim();
    const city = (body.city ?? "").trim();
    const material = (body.material ?? "").trim();
    const quantity = (body.quantity ?? "").trim();
    const language = body.language === "hi" ? "hi" : "en";
    const consent = Boolean(body.consent);

    if (!consent) {
      return NextResponse.json(
        { error: "Please confirm consent before submitting your contact details." },
        { status: 400 }
      );
    }

    if (name.length < 2 || name.length > 80) {
      return NextResponse.json(
        { error: "Please enter a valid name (2–80 characters)." },
        { status: 400 }
      );
    }

    const digitsOnly = phone.replace(/\D/g, "");
    if (digitsOnly.length < 10 || digitsOnly.length > 15) {
      return NextResponse.json(
        { error: "Please enter a valid 10–15 digit phone or WhatsApp number." },
        { status: 400 }
      );
    }

    if (city.length < 2 || city.length > 80) {
      return NextResponse.json(
        { error: "Please enter a valid city or pincode." },
        { status: 400 }
      );
    }

    if (material.length < 2 || material.length > 120) {
      return NextResponse.json(
        { error: "Please specify the scrap material." },
        { status: 400 }
      );
    }

    if (quantity.length < 1 || quantity.length > 60) {
      return NextResponse.json(
        { error: "Please enter an approximate quantity." },
        { status: 400 }
      );
    }

    const timestamp = new Date().toISOString();
    let googleSheetsSynced = false;

    const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim();
    if (webhookUrl && webhookUrl.startsWith("http")) {
      const sheetRes = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          timestamp,
          name,
          phone,
          city,
          material,
          quantity,
          language,
        }),
      });
      if (!sheetRes.ok) {
        throw new Error(`Google Sheets webhook returned ${sheetRes.status}`);
      }
      googleSheetsSynced = true;
    }

    // Also persist locally in dataset/seller_leads.csv (or /tmp/seller_leads.csv on read-only serverless FS)
    const row =
      [
        timestamp,
        escapeCsvField(name),
        escapeCsvField(phone),
        escapeCsvField(city),
        escapeCsvField(material),
        escapeCsvField(quantity),
        escapeCsvField(language),
      ].join(",") + "\n";
    const header = "timestamp,name,phone,city,material,quantity,language\n";

    try {
      const leadsPath = path.join(process.cwd(), "dataset", "seller_leads.csv");
      if (!fs.existsSync(leadsPath)) {
        fs.writeFileSync(leadsPath, header, "utf-8");
      }
      fs.appendFileSync(leadsPath, row, "utf-8");
    } catch (fsErr) {
      if (!googleSheetsSynced) {
        try {
          const tmpPath = path.join("/tmp", "seller_leads.csv");
          if (!fs.existsSync(tmpPath)) {
            fs.writeFileSync(tmpPath, header, "utf-8");
          }
          fs.appendFileSync(tmpPath, row, "utf-8");
        } catch {
          throw fsErr;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      storage: googleSheetsSynced ? "google_sheets" : "local_csv",
      message: googleSheetsSynced
        ? "Lead saved to Google Sheets."
        : "Lead saved to dataset/seller_leads.csv.",
    });
  } catch (error) {
    console.error("Failed to save lead:", error);
    return NextResponse.json(
      { error: "Failed to save seller details." },
      { status: 500 }
    );
  }
}
