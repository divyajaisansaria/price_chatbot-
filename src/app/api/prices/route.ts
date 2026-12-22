import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { formatPriceBand, loadPriceSheet } from "@/lib/prices";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(req: NextRequest) {
  try {
    const format = req.nextUrl.searchParams.get("format");

    if (format === "csv") {
      const csvPath = path.join(
        process.cwd(),
        "dataset",
        "recykal_material_prices_clean.csv"
      );
      const csv = fs.readFileSync(csvPath, "utf-8");
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'inline; filename="recykal_material_prices_clean.csv"',
        },
      });
    }

    const rows = loadPriceSheet();

    if (format === "html") {
      const highlightParam = req.nextUrl.searchParams.get("highlight") || "";
      const highlightedIds = new Set(
        highlightParam
          .split(",")
          .map((id) => id.trim().toUpperCase())
          .filter(Boolean)
      );

      const tableRows = rows
        .map((r) => {
          const isHighlighted = highlightedIds.has(r.record_id.toUpperCase());
          return `<tr id="${escapeHtml(r.record_id)}" class="${isHighlighted ? "highlighted" : ""}">
            <td>${escapeHtml(r.record_id)}${isHighlighted ? ' <span class="vbadge">Source</span>' : ""}</td>
            <td><strong>${escapeHtml(r.material_name)}</strong></td>
            <td>${escapeHtml(r.grade)}</td>
            <td>${escapeHtml(r.condition)}</td>
            <td>${escapeHtml(r.unit)}</td>
            <td><strong>${escapeHtml(formatPriceBand(r))}</strong></td>
            <td class="aliases">${escapeHtml(r.aliases.join("; "))}</td>
          </tr>`;
        })
        .join("");

      const firstHighlight = [...highlightedIds][0] || "";

      const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Recykal Saathi — Sample Price Sheet</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 20px; background: #f8faf9; color: #0f172a; }
    .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
    .badge { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .btn { background: #047857; color: #fff; text-decoration: none; padding: 8px 14px; border-radius: 10px; font-size: 13px; font-weight: 600; }
    .wrap { overflow-x: auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; box-shadow: 0 2px 8px rgba(0,0,0,0.04); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { background: #065f46; color: #fff; text-align: left; padding: 10px 12px; position: sticky; top: 0; white-space: nowrap; z-index: 2; }
    td { padding: 9px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
    tr:hover td { background: #f0fdf4; }
    tr.highlighted td { background: #dcfce7; border-top: 2px solid #059669; border-bottom: 2px solid #059669; }
    .vbadge { display: inline-block; background: #059669; color: #fff; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 999px; margin-left: 4px; vertical-align: middle; }
    .aliases { color: #64748b; font-size: 12px; max-width: 280px; }
  </style>
</head>
<body>
  <div class="bar">
    <div>
      <h1 style="margin:0 0 6px;font-size:18px;">Sample Material Price Sheet (${rows.length} Items)</h1>
      <span class="badge">SAMPLE DATA ONLY — Indicative Rates, Not Live Quotes</span>
    </div>
    <a class="btn" href="/api/prices?format=csv" download="recykal_material_prices_clean.csv">Download CSV</a>
  </div>
  <div class="wrap">
    <table>
      <thead>
        <tr>
          <th>ID</th>
          <th>Material</th>
          <th>Grade</th>
          <th>Condition</th>
          <th>Unit</th>
          <th>Indicative Price</th>
          <th>Common Trade Names / Aliases</th>
        </tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table>
  </div>
  ${
    firstHighlight
      ? `<script>document.getElementById(${JSON.stringify(firstHighlight)})?.scrollIntoView({ behavior: "smooth", block: "center" });</script>`
      : ""
  }
</body>
</html>`;

      return new NextResponse(html, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    return NextResponse.json({
      label: "SAMPLE DATA — INDICATIVE PRICES ONLY",
      count: rows.length,
      rows,
    });
  } catch (error) {
    console.error("Failed to load price sheet:", error);
    return NextResponse.json(
      { error: "Failed to load sample price sheet." },
      { status: 500 }
    );
  }
}
