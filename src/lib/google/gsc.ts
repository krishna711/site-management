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

export interface GscFetchResult {
  data: GscPageData | null;
  error?: string;
}

function cleanEnv(value: string | undefined): string {
  return (value ?? "").trim().replace(/^["']|["']$/g, "");
}

function loadServiceAccountCredentials(): {
  credentials: Record<string, unknown> | null;
  error?: string;
} {
  const raw = cleanEnv(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  if (
    !raw ||
    ["na", "n/a", "none", "null", "false", "unset"].includes(raw.toLowerCase())
  ) {
    return {
      credentials: null,
      error: "GOOGLE_SERVICE_ACCOUNT_JSON env var is not set",
    };
  }

  try {
    if (raw.startsWith("{")) {
      return { credentials: JSON.parse(raw) };
    }
    if (fs.existsSync(raw)) {
      return { credentials: JSON.parse(fs.readFileSync(raw, "utf-8")) };
    }
    return {
      credentials: null,
      error: `GSC JSON file not found at "${raw}"`,
    };
  } catch (err) {
    return {
      credentials: null,
      error: `Invalid GSC JSON: ${err instanceof Error ? err.message : "parse error"}`,
    };
  }
}

function normalizeGscPageUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.pathname) {
      parsed.pathname = "/";
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export async function fetchGscPageMetrics(
  siteProperty: string,
  pageUrl: string,
  days = 28
): Promise<GscFetchResult> {
  if (!siteProperty) {
    return { data: null, error: "GSC Property not set on this site" };
  }

  const loaded = loadServiceAccountCredentials();
  if (!loaded.credentials) {
    return { data: null, error: loaded.error };
  }

  const auth = new google.auth.GoogleAuth({
    credentials: loaded.credentials,
    scopes: ["https://www.googleapis.com/auth/webmasters.readonly"],
  });

  const searchconsole = google.searchconsole({ version: "v1", auth });

  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(endDate.getDate() - days);

  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const normalizedUrl = normalizeGscPageUrl(pageUrl);

  try {
    const res = await searchconsole.searchanalytics.query({
      siteUrl: siteProperty.trim(),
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
                expression: normalizedUrl,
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
      data: {
        clicks,
        impressions,
        ctr,
        avgPosition,
        topQueries,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "GSC API error";
    console.warn("GSC query failed:", message);
    return { data: null, error: message };
  }
}

export async function fetchGscSiteTopQueries(
  siteProperty: string,
  days = 28,
  limit = 25
): Promise<{ queries: GscQueryRow[]; error?: string }> {
  if (!siteProperty) {
    return { queries: [], error: "GSC Property not set on this site" };
  }

  const loaded = loadServiceAccountCredentials();
  if (!loaded.credentials) {
    return { queries: [], error: loaded.error };
  }

  const auth = new google.auth.GoogleAuth({
    credentials: loaded.credentials,
    scopes: ["https://www.googleapis.com/auth/webmasters.readonly"],
  });

  const searchconsole = google.searchconsole({ version: "v1", auth });
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(endDate.getDate() - days);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  try {
    const res = await searchconsole.searchanalytics.query({
      siteUrl: siteProperty.trim(),
      requestBody: {
        startDate: fmt(startDate),
        endDate: fmt(endDate),
        dimensions: ["query"],
        rowLimit: limit,
      },
    });

    const queries: GscQueryRow[] = (res.data.rows ?? [])
      .map((row) => ({
        query: row.keys?.[0] ?? "",
        clicks: row.clicks ?? 0,
        impressions: row.impressions ?? 0,
        ctr: Number(((row.ctr ?? 0) * 100).toFixed(2)),
        position: Number((row.position ?? 0).toFixed(1)),
      }))
      .filter((q) => q.query.length > 0);

    return { queries };
  } catch (err) {
    const message = err instanceof Error ? err.message : "GSC API error";
    return { queries: [], error: message };
  }
}
