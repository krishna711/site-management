import { normalizeHost } from "@/lib/domain-match";

export interface SerpCheckResult {
  rankPosition: number | null;
  matchedUrl: string | null;
  aiOverviewPresent: boolean;
  aiOverviewCited: boolean;
  cost: number;
}

function cleanEnv(value: string | undefined): string {
  return (value ?? "").trim().replace(/^["']|["']$/g, "");
}

export function isDataForSeoConfigured(): boolean {
  const login = cleanEnv(process.env.DATAFORSEO_LOGIN);
  const password = cleanEnv(process.env.DATAFORSEO_PASSWORD);
  const invalid = new Set(["", "na", "n/a", "none", "null", "unset"]);
  return (
    !invalid.has(login.toLowerCase()) && !invalid.has(password.toLowerCase())
  );
}

export async function checkKeywordSerpAndGeo(params: {
  keyword: string;
  projectDomain: string;
  locationCode?: number;
  languageCode?: string;
}): Promise<SerpCheckResult> {
  const login = cleanEnv(process.env.DATAFORSEO_LOGIN);
  const password = cleanEnv(process.env.DATAFORSEO_PASSWORD);

  if (!isDataForSeoConfigured()) {
    throw new Error(
      "DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD are not configured."
    );
  }

  const auth = Buffer.from(`${login}:${password}`).toString("base64");
  const targetHost = normalizeHost(params.projectDomain);

  const res = await fetch(
    "https://api.dataforseo.com/v3/serp/google/organic/live/advanced",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify([
        {
          keyword: params.keyword,
          location_code: params.locationCode ?? 2840,
          language_code: params.languageCode ?? "en",
          device: "desktop",
          os: "windows",
          depth: 50,
          load_async_ai_overview: true,
        },
      ]),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`DataForSEO HTTP ${res.status}: ${errText}`);
  }

  const json = await res.json();
  const task = json.tasks?.[0];
  if (!task || task.status_code !== 20000) {
    throw new Error(
      task?.status_message || json.status_message || "DataForSEO task failed"
    );
  }

  const result = task.result?.[0];
  const items: Array<Record<string, unknown>> = result?.items ?? [];

  let rankPosition: number | null = null;
  let matchedUrl: string | null = null;
  let aiOverviewPresent = false;
  let aiOverviewCited = false;

  for (const item of items) {
    if (item.type === "organic" && rankPosition === null) {
      const url = typeof item.url === "string" ? item.url : "";
      const domain = typeof item.domain === "string" ? item.domain : "";
      const itemHost = normalizeHost(domain || url);
      if (itemHost === targetHost || itemHost.endsWith(`.${targetHost}`)) {
        rankPosition =
          typeof item.rank_group === "number"
            ? item.rank_group
            : typeof item.rank_absolute === "number"
              ? item.rank_absolute
              : null;
        matchedUrl = url || null;
      }
    }

    if (item.type === "ai_overview") {
      aiOverviewPresent = true;
      const references: Array<Record<string, unknown>> = Array.isArray(
        item.references
      )
        ? item.references
        : [];
      const subItems: Array<Record<string, unknown>> = Array.isArray(
        item.items
      )
        ? item.items
        : [];

      const checkRefs = (refs: Array<Record<string, unknown>>) => {
        for (const ref of refs) {
          const refUrl = typeof ref.url === "string" ? ref.url : "";
          const refDomain = typeof ref.domain === "string" ? ref.domain : "";
          const refHost = normalizeHost(refDomain || refUrl);
          if (refHost === targetHost || refHost.endsWith(`.${targetHost}`)) {
            aiOverviewCited = true;
          }
        }
      };

      checkRefs(references);
      for (const sub of subItems) {
        if (Array.isArray(sub.references)) {
          checkRefs(sub.references as Array<Record<string, unknown>>);
        }
      }
    }
  }

  return {
    rankPosition,
    matchedUrl,
    aiOverviewPresent,
    aiOverviewCited,
    cost: typeof task.cost === "number" ? task.cost : 0,
  };
}
