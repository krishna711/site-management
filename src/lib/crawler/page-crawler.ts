import * as cheerio from "cheerio";
import TurndownService from "turndown";

export interface CrawlResult {
  url: string;
  statusCode: number;
  title: string | null;
  metaDesc: string | null;
  canonical: string | null;
  robotsMeta: string | null;
  h1: string | null;
  headings: { tag: string; text: string }[];
  schemaTypes: string[];
  schemaRaw: unknown[];
  wordCount: number;
  internalLinksCount: number;
  externalLinksCount: number;
  links: { text: string; href: string }[];
  missingAltCount: number;
  hasLlmsTxt: boolean;
  aiBotsBlocked: string[];
  markdownContent: string;
  fullText: string;
  rawHtml: string;
}

const AI_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ClaudeBot",
  "anthropic-ai",
  "PerplexityBot",
  "Google-Extended",
  "CCBot",
];

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
});

function buildFetchUrl(rawUrl: string, bypassWpRocket: boolean): string {
  if (!bypassWpRocket) return rawUrl;
  const parsed = new URL(rawUrl);
  parsed.searchParams.set("nowprocket", "1");
  return parsed.toString();
}

function extractSchemaTypes(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) extractSchemaTypes(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (typeof obj["@type"] === "string") {
    out.add(obj["@type"]);
  } else if (Array.isArray(obj["@type"])) {
    for (const t of obj["@type"]) {
      if (typeof t === "string") out.add(t);
    }
  }
  if (obj["@graph"]) {
    extractSchemaTypes(obj["@graph"], out);
  }
}

async function checkSiteGeoSignals(origin: string): Promise<{
  hasLlmsTxt: boolean;
  aiBotsBlocked: string[];
}> {
  let hasLlmsTxt = false;
  const aiBotsBlocked: string[] = [];

  try {
    const llmsRes = await fetch(`${origin}/llms.txt`, {
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "SEOManagementBot/1.0" },
    });
    if (llmsRes.ok) {
      const text = await llmsRes.text();
      hasLlmsTxt = text.trim().length > 20 && !text.trim().startsWith("<!DOCTYPE");
    }
  } catch {
    // Ignore network errors for optional llms.txt
  }

  try {
    const robotsRes = await fetch(`${origin}/robots.txt`, {
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "SEOManagementBot/1.0" },
    });
    if (robotsRes.ok) {
      const robotsTxt = await robotsRes.text();
      const lines = robotsTxt.split(/\r?\n/);
      let currentAgent = "";
      for (const rawLine of lines) {
        const line = rawLine.split("#")[0].trim();
        if (!line) continue;
        const lower = line.toLowerCase();
        if (lower.startsWith("user-agent:")) {
          currentAgent = line.slice("user-agent:".length).trim();
        } else if (lower.startsWith("disallow:")) {
          const path = line.slice("disallow:".length).trim();
          if (path === "/") {
            const matchedBot = AI_BOTS.find(
              (bot) => bot.toLowerCase() === currentAgent.toLowerCase()
            );
            if (matchedBot && !aiBotsBlocked.includes(matchedBot)) {
              aiBotsBlocked.push(matchedBot);
            }
          }
        }
      }
    }
  } catch {
    // Ignore network errors for robots.txt
  }

  return { hasLlmsTxt, aiBotsBlocked };
}

export async function crawlPage(
  url: string,
  options: { bypassWpRocket?: boolean } = {}
): Promise<CrawlResult> {
  const targetUrl = buildFetchUrl(url, Boolean(options.bypassWpRocket));
  const parsedTarget = new URL(url);

  const response = await fetch(targetUrl, {
    redirect: "follow",
    signal: AbortSignal.timeout(20000),
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; SEOManagementBot/1.0; +https://localhost)",
      Accept: "text/html,application/xhtml+xml",
    },
  });

  const statusCode = response.status;
  const rawHtml = await response.text();
  const $ = cheerio.load(rawHtml);

  const title = $("title").first().text().trim() || null;
  const metaDesc =
    $('meta[name="description"]').attr("content")?.trim() || null;
  const canonical =
    $('link[rel="canonical"]').attr("href")?.trim() || null;
  const robotsMeta =
    $('meta[name="robots"]').attr("content")?.trim() || null;
  const h1 = $("h1").first().text().replace(/\s+/g, " ").trim() || null;

  const headings: { tag: string; text: string }[] = [];
  $("h1, h2, h3").each((_, el) => {
    const tag = el.tagName.toLowerCase();
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (text) headings.push({ tag, text });
  });

  const schemaTypesSet = new Set<string>();
  const schemaRaw: unknown[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const jsonText = $(el).html()?.trim();
    if (!jsonText) return;
    try {
      const parsed = JSON.parse(jsonText);
      schemaRaw.push(parsed);
      extractSchemaTypes(parsed, schemaTypesSet);
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  let internalLinksCount = 0;
  let externalLinksCount = 0;
  const links: { text: string; href: string }[] = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")?.trim();
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
      return;
    }
    const linkText = $(el).text().replace(/\s+/g, " ").trim();
    if (linkText) {
      links.push({ text: linkText, href });
    }
    try {
      const linkUrl = new URL(href, parsedTarget.origin);
      if (linkUrl.hostname === parsedTarget.hostname) {
        internalLinksCount++;
      } else {
        externalLinksCount++;
      }
    } catch {
      // Ignore invalid URLs
    }
  });

  let missingAltCount = 0;
  $("img").each((_, el) => {
    const alt = $(el).attr("alt");
    if (alt === undefined || alt.trim() === "") {
      missingAltCount++;
    }
  });

  // Full visible text (includes <header>, <footer>, hero banners) for live verification
  const fullTextClone = $.load(rawHtml);
  fullTextClone("script, style, noscript, svg, iframe").remove();
  const fullText = fullTextClone("body")
    .text()
    .replace(/\s+/g, " ")
    .trim();

  // Clean DOM before generating Markdown for LLM consumption
  const contentClone = $.load(rawHtml);
  contentClone("script, style, noscript, svg, iframe, nav, footer, header").remove();
  const mainHtml =
    contentClone("main").html() ||
    contentClone("article").html() ||
    contentClone("body").html() ||
    "";
  const markdownContent = turndown.turndown(mainHtml).slice(0, 15000);
  const wordCount = markdownContent
    .split(/\s+/)
    .filter((w) => w.length > 0).length;

  const { hasLlmsTxt, aiBotsBlocked } = await checkSiteGeoSignals(
    parsedTarget.origin
  );

  return {
    url,
    statusCode,
    title,
    metaDesc,
    canonical,
    robotsMeta,
    h1,
    headings: headings.slice(0, 40),
    schemaTypes: Array.from(schemaTypesSet),
    schemaRaw,
    wordCount,
    internalLinksCount,
    externalLinksCount,
    links,
    missingAltCount,
    hasLlmsTxt,
    aiBotsBlocked,
    markdownContent,
    fullText,
    rawHtml,
  };
}
