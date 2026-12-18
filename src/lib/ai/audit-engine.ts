import { z } from "zod";
import type { CrawlResult } from "@/lib/crawler/page-crawler";
import type { GscPageData } from "@/lib/google/gsc";
import type { PageSpeedData } from "@/lib/google/pagespeed";
import type { BusinessProfile, VerificationRule } from "@/db/schema";
import { wrapJsonLdIfNeeded } from "@/lib/format-schema";

const VerificationRuleSchema = z.object({
  type: z.enum([
    "status_code_200",
    "title_contains",
    "title_equals",
    "meta_desc_contains",
    "meta_desc_equals",
    "canonical_equals",
    "schema_type_present",
    "heading_contains",
    "link_text_present",
    "text_present",
    "robots_allows_ai",
    "llms_txt_present",
  ]),
  expected: z.string().optional(),
});

function coerceToString(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === "string") return val;
  if (typeof val === "object") return JSON.stringify(val, null, 2);
  return String(val);
}

const SuggestedTaskSchema = z.object({
  pillar: z.enum(["SEO", "AEO", "GEO"]),
  priority: z.enum(["high", "medium", "low"]),
  title: z.string().min(3).max(240),
  issueDetail: z.string().min(5),
  currentValue: z.preprocess(coerceToString, z.string().nullable().optional()),
  suggestedValue: z.preprocess(coerceToString, z.string().min(3)),
  impactScore: z.coerce.number().min(1).max(100),
  verificationRule: VerificationRuleSchema,
});

const AuditOutputSchema = z.object({
  tasks: z.array(SuggestedTaskSchema).min(1).max(15),
});

export type GeneratedTask = z.infer<typeof SuggestedTaskSchema>;

function buildDeterministicBaselineTasks(
  crawl: CrawlResult,
  pageSpeed: PageSpeedData | null
): GeneratedTask[] {
  const tasks: GeneratedTask[] = [];

  if (!crawl.title || crawl.title.length < 20) {
    tasks.push({
      pillar: "SEO",
      priority: "high",
      title: "Add or expand SEO title tag",
      issueDetail:
        "The page is missing a descriptive <title> tag or it is too short (<20 chars).",
      currentValue: crawl.title ?? "(missing)",
      suggestedValue:
        "Write a 50–60 character title including the primary keyword near the beginning.",
      impactScore: 85,
      verificationRule: { type: "title_contains", expected: "" },
    });
  }

  if (!crawl.metaDesc) {
    tasks.push({
      pillar: "SEO",
      priority: "medium",
      title: "Add SEOPress meta description",
      issueDetail: "No meta description found on the page.",
      currentValue: "(missing)",
      suggestedValue:
        "Add a compelling 140–155 character meta description with a clear value proposition.",
      impactScore: 65,
      verificationRule: { type: "meta_desc_contains", expected: "" },
    });
  }

  if (crawl.schemaTypes.length === 0) {
    tasks.push({
      pillar: "AEO",
      priority: "high",
      title: "Add structured JSON-LD schema (Article / FAQPage)",
      issueDetail:
        "No JSON-LD schema detected. Answer engines rely on structured schema to extract entities and Q&A.",
      currentValue: "0 schema types",
      suggestedValue:
        "Enable SEOPress structured data or add FAQPage / Article JSON-LD schema.",
      impactScore: 80,
      verificationRule: { type: "schema_type_present", expected: "FAQPage" },
    });
  }

  if (!crawl.hasLlmsTxt) {
    tasks.push({
      pillar: "GEO",
      priority: "low",
      title: "Publish /llms.txt for AI crawlers",
      issueDetail:
        "Site does not have an /llms.txt file guiding generative AI engines to key pages.",
      currentValue: "Missing /llms.txt",
      suggestedValue:
        "Create /llms.txt at site root listing your core services, guides, and canonical URLs.",
      impactScore: 45,
      verificationRule: { type: "llms_txt_present" },
    });
  }

  if (crawl.aiBotsBlocked.length > 0) {
    tasks.push({
      pillar: "GEO",
      priority: "high",
      title: `Unblock AI bots in robots.txt (${crawl.aiBotsBlocked.join(", ")})`,
      issueDetail: `robots.txt is blocking generative AI crawlers: ${crawl.aiBotsBlocked.join(", ")}.`,
      currentValue: `Blocked: ${crawl.aiBotsBlocked.join(", ")}`,
      suggestedValue:
        "Remove Disallow: / rules for GPTBot, ClaudeBot, PerplexityBot, and Google-Extended unless intentionally gated.",
      impactScore: 85,
      verificationRule: { type: "robots_allows_ai" },
    });
  }

  if (pageSpeed?.lcpMs && pageSpeed.lcpMs > 3000) {
    tasks.push({
      pillar: "SEO",
      priority: "high",
      title: `Improve Mobile LCP (${(pageSpeed.lcpMs / 1000).toFixed(1)}s > 2.5s)`,
      issueDetail:
        "Mobile Largest Contentful Paint exceeds Core Web Vitals threshold.",
      currentValue: `${pageSpeed.lcpMs} ms`,
      suggestedValue:
        "In WP Rocket, enable Preload Critical Images, Delay JS execution, and verify hero image sizing/WebP.",
      impactScore: 78,
      verificationRule: { type: "status_code_200" },
    });
  }

  return tasks;
}

export interface ExistingTaskSummary {
  title: string;
  pillar: string;
  status: string;
  ruleType: string;
}

function buildAuditPrompt(
  crawl: CrawlResult,
  gsc: GscPageData | null,
  pageSpeed: PageSpeedData | null,
  existingTasks: ExistingTaskSummary[] = [],
  businessProfile?: BusinessProfile | null
): string {
  return `You are an expert SEO, AEO (Answer Engine Optimization), and GEO (Generative Engine Optimization) strategist auditing a WordPress page (using SEOPress + WP Rocket).

Your goal is IMPLEMENTATION, not vague advice. Provide concrete, ready-to-apply changes grounded in the data below.

### PAGE DATA
- URL: ${crawl.url}
- Status Code: ${crawl.statusCode}
- Title: ${crawl.title ?? "(missing)"}
- Meta Description: ${crawl.metaDesc ?? "(missing)"}
- Canonical: ${crawl.canonical ?? "(missing)"}
- Robots Meta: ${crawl.robotsMeta ?? "(none)"}
- H1: ${crawl.h1 ?? "(missing)"}
- Headings (H1-H3): ${JSON.stringify(crawl.headings.slice(0, 20))}
- Detected JSON-LD Schema Types: ${JSON.stringify(crawl.schemaTypes)}
- Word Count: ${crawl.wordCount}
- Internal Links: ${crawl.internalLinksCount} | External Links: ${crawl.externalLinksCount}
- Images Missing Alt: ${crawl.missingAltCount}
- Site /llms.txt Present: ${crawl.hasLlmsTxt}
- AI Bots Blocked in robots.txt: ${JSON.stringify(crawl.aiBotsBlocked)}

### GOOGLE SEARCH CONSOLE (Last 28 Days)
${gsc ? JSON.stringify(gsc, null, 2) : "Not connected yet."}

### PAGESPEED (Mobile)
${pageSpeed ? JSON.stringify(pageSpeed, null, 2) : "Not available."}

${
  businessProfile
    ? `### VERIFIED BUSINESS PROFILE (USE FOR SCHEMA & LOCAL SEO — NO PLACEHOLDERS)
${JSON.stringify(businessProfile, null, 2)}
`
    : ""
}### PAGE CONTENT (Markdown excerpt)
${crawl.markdownContent.slice(0, 7000)}

${
  existingTasks.length > 0
    ? `### EXISTING TASKS ON THIS PAGE (DO NOT DUPLICATE)
The following tasks already exist or were already verified/implemented on this page. Do NOT repeat or re-suggest them:
${existingTasks.map((t) => `- [${t.status}] (${t.pillar} / ${t.ruleType}) ${t.title}`).join("\n")}
`
    : ""
}### INSTRUCTIONS
Return a JSON object with a "tasks" array (between 4 and 10 high-impact tasks covering SEO, AEO, and GEO).
- Each task MUST target a distinct issue/section — NEVER generate two tasks that rewrite the same currentValue or address the same topic (e.g. two Entity Clarity or two Meta Description tasks on the same page).
- For SEO: Focus on high-impression/low-CTR title & meta rewrites (if GSC data exists), H1/heading alignment, canonicals, internal links to OTHER pages on the site (NEVER suggest self-referencing links or #fragment anchors to the current URL), and WP Rocket CWV fixes.
- For AEO: Focus on question-based H2s, concise 40-60 word direct-answer summary blocks, and copy-pasteable FAQPage/HowTo JSON-LD schema.
- For GEO: Focus on entity clarity, E-E-A-T/author signals, cited stats/facts, llms.txt, and AI crawler accessibility.
- Every task MUST include a concrete "suggestedValue" (exact rewritten text, HTML/Markdown block, or JSON-LD snippet wrapped in <script type="application/ld+json">...</script>) and a "verificationRule" from:
  - { "type": "title_contains", "expected": "<short distinctive phrase from suggested title>" }
  - { "type": "meta_desc_contains", "expected": "<short distinctive phrase>" }
  - { "type": "schema_type_present", "expected": "FAQPage" } (or Article, Product, HowTo, etc.)
  - { "type": "heading_contains", "expected": "<short heading text>" }
  - { "type": "link_text_present", "expected": "<exact anchor text of added internal link, e.g. Brake Repair>" }
  - { "type": "text_present", "expected": "<short exact phrase that will literally appear on the live webpage>" }
  - { "type": "robots_allows_ai" }
  - { "type": "llms_txt_present" }
  - { "type": "status_code_200" }
  IMPORTANT: Never put instructional text (e.g. "Add relevant internal links" or "Link to related services...") in verificationRule.expected — only put the exact anchor text, heading, title, or content phrase that will exist on the live page.

Respond ONLY with valid JSON matching:
{
  "tasks": [
    {
      "pillar": "SEO" | "AEO" | "GEO",
      "priority": "high" | "medium" | "low",
      "title": "short action title",
      "issueDetail": "why this matters using the page/GSC/CWV data",
      "currentValue": "current text or state",
      "suggestedValue": "exact ready-to-implement rewrite or JSON-LD",
      "impactScore": 1-100,
      "verificationRule": { "type": "...", "expected": "..." }
    }
  ]
}`;
}

function cleanEnv(value: string | undefined): string {
  return (value ?? "").trim().replace(/^["']|["']$/g, "");
}

function isConfiguredKey(value: string | undefined): boolean {
  const cleaned = cleanEnv(value).toLowerCase();
  if (!cleaned) return false;
  return !["na", "n/a", "none", "null", "false", "unset"].includes(cleaned);
}

async function callGemini(prompt: string): Promise<string> {
  const apiKey = cleanEnv(process.env.GEMINI_API_KEY);
  const model = cleanEnv(process.env.GEMINI_MODEL) || "gemini-3.8-flash";
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.3,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Empty response from Gemini");
  return text;
}

async function callOpenAI(prompt: string): Promise<string> {
  const apiKey = cleanEnv(process.env.OPENAI_API_KEY);
  const model = cleanEnv(process.env.OPENAI_MODEL) || "gpt-4o-mini";
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      temperature: 0.3,
      messages: [
        {
          role: "system",
          content: "You are an expert SEO, AEO, and GEO strategist. Output valid JSON only.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("Empty response from OpenAI");
  return text;
}

function normalizeVerificationRule(task: GeneratedTask): VerificationRule {
  const rule = task.verificationRule;
  const exp = (rule.expected ?? "").trim();

  // If suggestedValue is JSON-LD schema, always verify with schema_type_present
  if (
    /application\/ld\+json|"@context"|"@type"/i.test(task.suggestedValue) &&
    rule.type !== "schema_type_present"
  ) {
    const typeMatch = task.suggestedValue.match(/"@type"\s*:\s*"([^"]+)"/);
    if (typeMatch?.[1]) {
      return { type: "schema_type_present", expected: typeMatch[1].trim() };
    }
  }

  const isLinkTask =
    /link|anchor/i.test(task.title) ||
    /^(?:link to|add relevant internal links)/i.test(exp);

  if (
    (rule.type === "text_present" || rule.type === "link_text_present") &&
    isLinkTask
  ) {
    // Prefer markdown link anchor [Anchor Text](url) from suggestedValue
    const mdLink = task.suggestedValue.match(/\[([^\]]{2,60})\]\(https?:\/\/[^)]+\)/);
    if (mdLink?.[1]) {
      return { type: "link_text_present", expected: mdLink[1].trim() };
    }
    // Or HTML <a ...>Anchor Text</a>
    const htmlLink = task.suggestedValue.match(/<a\b[^>]*>([^<]{2,60})<\/a>/i);
    if (htmlLink?.[1]) {
      return { type: "link_text_present", expected: htmlLink[1].trim() };
    }
    // Or single-quoted phrase like 'Wheel Alignment'
    const quoted = task.suggestedValue.match(/'([^']{2,60})'/);
    if (quoted?.[1]) {
      return { type: "link_text_present", expected: quoted[1].trim() };
    }
    // Or "such as Brake Repair"
    const suchAs = exp.match(/(?:such as|like)\s+['"]?([a-z0-9 &/-]{2,50})['"]?/i);
    if (suchAs?.[1]) {
      return { type: "link_text_present", expected: suchAs[1].trim() };
    }
  }

  return rule;
}

function isSelfReferencingLinkTask(task: GeneratedTask, pageUrl: string): boolean {
  if (!/link|anchor/i.test(task.title)) return false;
  let currentPath = "";
  try {
    currentPath = new URL(pageUrl).pathname.replace(/\/+$/, "").toLowerCase();
  } catch {
    return false;
  }
  const hrefMatches = Array.from(
    task.suggestedValue.matchAll(/(?:href=['"]|\]\()(https?:\/\/[^'")\s]+|#[^'")\s]+)/gi)
  ).map((m) => m[1]);

  if (hrefMatches.length === 0) return false;
  return hrefMatches.every((href) => {
    if (href.startsWith("#")) return true;
    try {
      const targetPath = new URL(href).pathname
        .replace(/\/+$/, "")
        .toLowerCase();
      return targetPath === currentPath;
    } catch {
      return false;
    }
  });
}

export async function generateAuditTasks(
  crawl: CrawlResult,
  gsc: GscPageData | null,
  pageSpeed: PageSpeedData | null,
  existingTasks: ExistingTaskSummary[] = [],
  businessProfile?: BusinessProfile | null
): Promise<{ tasks: GeneratedTask[]; source: "ai" | "baseline" }> {
  const provider = (cleanEnv(process.env.AI_PROVIDER) || "gemini").toLowerCase();
  const hasGemini = isConfiguredKey(process.env.GEMINI_API_KEY);
  const hasOpenAI = isConfiguredKey(process.env.OPENAI_API_KEY);

  if (!hasGemini && !hasOpenAI) {
    return {
      tasks: buildDeterministicBaselineTasks(crawl, pageSpeed),
      source: "baseline",
    };
  }

  const prompt = buildAuditPrompt(
    crawl,
    gsc,
    pageSpeed,
    existingTasks,
    businessProfile
  );
  const runners: (() => Promise<string>)[] =
    provider === "openai"
      ? [
          ...(hasOpenAI ? [() => callOpenAI(prompt)] : []),
          ...(hasGemini ? [() => callGemini(prompt)] : []),
        ]
      : [
          ...(hasGemini ? [() => callGemini(prompt)] : []),
          ...(hasOpenAI ? [() => callOpenAI(prompt)] : []),
        ];

  let lastError: unknown;
  for (const run of runners) {
    try {
      const rawJson = await run();
      const parsed = AuditOutputSchema.parse(JSON.parse(rawJson));
      const tasks = parsed.tasks
        .filter((t) => !isSelfReferencingLinkTask(t, crawl.url))
        .map((t) => ({
          ...t,
          suggestedValue: wrapJsonLdIfNeeded(t.suggestedValue),
          verificationRule: normalizeVerificationRule(t),
        }));
      return { tasks, source: "ai" };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("AI audit failed");
}

export type { VerificationRule };
