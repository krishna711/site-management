export interface PageSpeedData {
  performanceScore: number | null;
  lcpMs: number | null;
  cls: number | null;
  inpMs: number | null;
}

export async function fetchPageSpeed(
  url: string,
  strategy: "mobile" | "desktop" = "mobile"
): Promise<PageSpeedData | null> {
  const endpoint = new URL(
    "https://www.googleapis.com/pagespeedonline/v5/runPagespeed"
  );
  endpoint.searchParams.set("url", url);
  endpoint.searchParams.set("strategy", strategy);
  endpoint.searchParams.set("category", "performance");

  const apiKey = process.env.PAGESPEED_API_KEY?.trim();
  if (apiKey) {
    endpoint.searchParams.set("key", apiKey);
  }

  try {
    const res = await fetch(endpoint.toString(), {
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) {
      console.warn(`PageSpeed API returned ${res.status}`);
      return null;
    }

    const data = await res.json();
    const lighthouse = data.lighthouseResult;
    const score = lighthouse?.categories?.performance?.score;
    const audits = lighthouse?.audits ?? {};

    const lcpMs =
      typeof audits["largest-contentful-paint"]?.numericValue === "number"
        ? Math.round(audits["largest-contentful-paint"].numericValue)
        : null;
    const cls =
      typeof audits["cumulative-layout-shift"]?.numericValue === "number"
        ? Number(audits["cumulative-layout-shift"].numericValue.toFixed(3))
        : null;
    const inpMs =
      typeof audits["interaction-to-next-paint"]?.numericValue === "number"
        ? Math.round(audits["interaction-to-next-paint"].numericValue)
        : null;

    return {
      performanceScore: typeof score === "number" ? Math.round(score * 100) : null,
      lcpMs,
      cls,
      inpMs,
    };
  } catch (err) {
    console.warn("PageSpeed fetch failed:", err);
    return null;
  }
}
