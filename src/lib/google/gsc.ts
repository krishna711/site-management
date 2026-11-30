import { google } from "googleapis";
import fs from "node:fs";
import type { GscQueryRow } from "@/db/schema";

export interface GscPageData {
  clicks: number;
  impressions: number;
  ctr: number;
  avgPosition: number;
  topQueries: GscQueryRow[];
}

function loadServiceAccountCredentials(): Record<string, unknown> | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;

  try {
    if (raw.startsWith("{")) {
      return JSON.parse(raw);
    }
    if (fs.existsSync(raw)) {
      return JSON.parse(fs.readFileSync(raw, "utf-8"));
    }
  } catch (err) {
    console.warn("Failed to parse GOOGLE_SERVICE_ACCOUNT_JSON:", err);
  }
  return null;
}

export async function fetchGscPageMetrics(
  siteProperty: string,
  pageUrl: string,
  days = 28
): Promise<GscPageData | null> {
  const credentials = loadServiceAccountCredentials();
  if (!credentials || !siteProperty) {
    return null;
  }

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/webmasters.readonly"],
  });

  const searchconsole = google.searchconsole({ version: "v1", auth });

  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(endDate.getDate() - days);

  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  try {
    const res = await searchconsole.searchanalytics.query({
      siteUrl: siteProperty,
      requestBody: {
        startDate: fmt(startDate),
        endDate: fmt(endDate),
        dimensions: ["query"],
        dimensionFilterGroups: [
          {
            filters: [
              {
                dimension: "page",
                operator: "equals",
                expression: pageUrl,
              },
            ],
          },
        ],
        rowLimit: 20,
      },
    });

    const rows = res.data.rows ?? [];
    let clicks = 0;
    let impressions = 0;
    let weightedPos = 0;

    const topQueries: GscQueryRow[] = rows.map((row) => {
      const c = row.clicks ?? 0;
      const imp = row.impressions ?? 0;
      const pos = row.position ?? 0;
      clicks += c;
      impressions += imp;
      weightedPos += pos * imp;
      return {
        query: row.keys?.[0] ?? "",
        clicks: c,
        impressions: imp,
        ctr: Number(((row.ctr ?? 0) * 100).toFixed(2)),
        position: Number(pos.toFixed(1)),
      };
    });

    const ctr =
      impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0;
    const avgPosition =
      impressions > 0 ? Number((weightedPos / impressions).toFixed(1)) : 0;

    return {
      clicks,
      impressions,
      ctr,
      avgPosition,
      topQueries,
    };
  } catch (err) {
    console.warn("GSC query failed:", err);
    return null;
  }
}
