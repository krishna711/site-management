import * as cheerio from "cheerio";

const MAX_CHILD_SITEMAPS = 20;
const MAX_URLS = 500;

export type SitemapContentType = "page" | "post" | "cpt" | "other";

export interface SitemapItem {
  url: string;
  type: SitemapContentType;
}

async function fetchXml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
      headers: {
        "User-Agent": "SEOManagementBot/1.0",
        Accept: "application/xml,text/xml,text/plain,*/*",
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text.includes("<loc>")) return null;
    return text;
  } catch {
    return null;
  }
}

function parseLocs(xml: string): { sitemaps: string[]; urls: string[] } {
  const $ = cheerio.load(xml, { xmlMode: true });
  const sitemaps: string[] = [];
  const urls: string[] = [];

  $("sitemap > loc").each((_, el) => {
    const loc = $(el).text().trim();
    if (loc.startsWith("http")) sitemaps.push(loc);
  });

  $("url > loc").each((_, el) => {
    const loc = $(el).text().trim();
    if (loc.startsWith("http")) urls.push(loc);
  });

  return { sitemaps, urls };
}

function classifySitemapType(sitemapUrl: string): SitemapContentType {
  const lower = sitemapUrl.toLowerCase();
  if (/\/page[-_]sitemap|posts-page-|\/page\d*\.xml/.test(lower)) {
    return "page";
  }
  if (/\/(category|post_tag|tag|author|users|taxonomies)[-_]?/.test(lower)) {
    return "other";
  }
  if (/\/post[-_]sitemap|posts-post-|\/post\d*\.xml/.test(lower)) {
    return "post";
  }
  return "cpt";
}

/**
 * Prioritize WordPress sitemaps:
 * 0 = Pages, 1 = Custom Post Types, 2 = Blog Posts, 3 = Taxonomies / Authors
 */
function getSitemapPriority(sitemapUrl: string): number {
  const type = classifySitemapType(sitemapUrl);
  if (type === "page") return 0;
  if (type === "cpt") return 1;
  if (type === "post") return 2;
  return 3;
}

export async function discoverSitemapUrls(
  domain: string,
  explicitSitemapUrl?: string
): Promise<{ sitemapUrl: string; urls: string[]; items: SitemapItem[] }> {
  const candidates = explicitSitemapUrl?.trim()
    ? [explicitSitemapUrl.trim()]
    : [
        `https://${domain}/sitemaps.xml`, // SEOPress default
        `https://${domain}/sitemap_index.xml`,
        `https://${domain}/wp-sitemap.xml`,
        `https://${domain}/sitemap.xml`,
      ];

  let foundSitemapUrl = "";
  let rootXml: string | null = null;

  for (const candidate of candidates) {
    const xml = await fetchXml(candidate);
    if (xml) {
      foundSitemapUrl = candidate;
      rootXml = xml;
      break;
    }
  }

  if (!rootXml || !foundSitemapUrl) {
    throw new Error(
      explicitSitemapUrl
        ? `Could not fetch a valid XML sitemap at ${explicitSitemapUrl}`
        : `No XML sitemap found on ${domain} (checked /sitemaps.xml, /sitemap_index.xml, /wp-sitemap.xml, /sitemap.xml)`
    );
  }

  const collected = new Map<string, SitemapItem>();
  const rootParsed = parseLocs(rootXml);
  const rootType =
    rootParsed.sitemaps.length === 0 && explicitSitemapUrl
      ? classifySitemapType(foundSitemapUrl)
      : "other";

  for (const u of rootParsed.urls) {
    if (collected.size >= MAX_URLS) break;
    if (!collected.has(u)) collected.set(u, { url: u, type: rootType });
  }

  const prioritizedSitemaps = [...rootParsed.sitemaps].sort(
    (a, b) => getSitemapPriority(a) - getSitemapPriority(b)
  );

  for (const childUrl of prioritizedSitemaps.slice(0, MAX_CHILD_SITEMAPS)) {
    if (collected.size >= MAX_URLS) break;
    const childXml = await fetchXml(childUrl);
    if (!childXml) continue;
    const childType = classifySitemapType(childUrl);
    const childParsed = parseLocs(childXml);
    for (const u of childParsed.urls) {
      if (collected.size >= MAX_URLS) break;
      if (!collected.has(u)) collected.set(u, { url: u, type: childType });
    }
  }

  const items = Array.from(collected.values());
  return {
    sitemapUrl: foundSitemapUrl,
    urls: items.map((i) => i.url),
    items,
  };
}
