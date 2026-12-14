import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  pages,
  projects,
  tasks,
  verificationLogs,
  type VerificationRule,
} from "@/db/schema";
import { crawlPage, type CrawlResult } from "@/lib/crawler/page-crawler";

export interface VerificationResult {
  passed: boolean;
  observedValue: string;
  notes: string;
}

export function evaluateRule(
  rule: VerificationRule,
  crawl: CrawlResult
): VerificationResult {
  const expected = (rule.expected ?? "").trim();
  const expectedLower = expected.toLowerCase();

  switch (rule.type) {
    case "status_code_200": {
      const passed = crawl.statusCode === 200;
      return {
        passed,
        observedValue: `HTTP ${crawl.statusCode}`,
        notes: passed ? "Page returned 200 OK." : `Expected 200, got ${crawl.statusCode}.`,
      };
    }

    case "title_contains": {
      const actual = crawl.title ?? "";
      if (!expected) {
        const passed = actual.length >= 20;
        return {
          passed,
          observedValue: actual || "(missing)",
          notes: passed
            ? "Title is present and >= 20 characters."
            : "Title is still missing or too short.",
        };
      }
      const passed = actual.toLowerCase().includes(expectedLower);
      return {
        passed,
        observedValue: actual || "(missing)",
        notes: passed
          ? `Title contains "${expected}".`
          : `Title does not contain "${expected}".`,
      };
    }

    case "title_equals": {
      const actual = (crawl.title ?? "").trim();
      const passed = actual.toLowerCase() === expectedLower;
      return {
        passed,
        observedValue: actual || "(missing)",
        notes: passed ? "Title matches expected value." : "Title does not match expected.",
      };
    }

    case "meta_desc_contains": {
      const actual = crawl.metaDesc ?? "";
      if (!expected) {
        const passed = actual.length >= 50;
        return {
          passed,
          observedValue: actual || "(missing)",
          notes: passed
            ? "Meta description is present."
            : "Meta description is still missing or too short.",
        };
      }
      const passed = actual.toLowerCase().includes(expectedLower);
      return {
        passed,
        observedValue: actual || "(missing)",
        notes: passed
          ? `Meta description contains "${expected}".`
          : `Meta description does not contain "${expected}".`,
      };
    }

    case "meta_desc_equals": {
      const actual = (crawl.metaDesc ?? "").trim();
      const passed = actual.toLowerCase() === expectedLower;
      return {
        passed,
        observedValue: actual || "(missing)",
        notes: passed
          ? "Meta description matches expected."
          : "Meta description does not match.",
      };
    }

    case "canonical_equals": {
      const actual = (crawl.canonical ?? "").trim();
      const passed = actual === expected;
      return {
        passed,
        observedValue: actual || "(missing)",
        notes: passed ? "Canonical matches expected." : "Canonical mismatch.",
      };
    }

    case "schema_type_present": {
      const SCHEMA_SUBTYPES: Record<string, string[]> = {
        localbusiness: [
          "localbusiness",
          "autorepair",
          "automotivebusiness",
          "store",
          "professionalservice",
          "homeandconstructionbusiness",
          "healthandbeautybusiness",
          "restaurant",
          "lodgingbusiness",
          "financialservice",
          "legalservice",
          "medicalbusiness",
        ],
        article: ["article", "blogposting", "newsarticle", "techarticle"],
      };
      const accepted = SCHEMA_SUBTYPES[expectedLower] ?? [expectedLower];
      const matchedType = crawl.schemaTypes.find((t) =>
        accepted.includes(t.toLowerCase())
      );
      const passed = Boolean(matchedType);
      return {
        passed,
        observedValue: crawl.schemaTypes.join(", ") || "(none)",
        notes: passed
          ? `Schema type "${matchedType}" is live (satisfies "${expected}").`
          : `Schema type "${expected}" not found on page.`,
      };
    }

    case "heading_contains": {
      const matched = crawl.headings.find((h) =>
        h.text.toLowerCase().includes(expectedLower)
      );
      return {
        passed: Boolean(matched),
        observedValue: matched ? `${matched.tag}: ${matched.text}` : "(not found)",
        notes: matched
          ? `Heading matching "${expected}" found.`
          : `No heading contains "${expected}".`,
      };
    }

    case "link_text_present": {
      const matched = crawl.links.find((l) =>
        l.text.toLowerCase().includes(expectedLower)
      );
      return {
        passed: Boolean(matched),
        observedValue: matched
          ? `Link "${matched.text}" -> ${matched.href}`
          : "(link not found)",
        notes: matched
          ? `Link with anchor text "${expected}" is live.`
          : `No <a> link with anchor text "${expected}" found.`,
      };
    }

    case "text_present": {
      // Handle legacy AI rules that accidentally put "Link to ... such as X" in text_present
      const linkPhraseMatch = expected.match(
        /(?:such as|like)\s+['"]?([a-z0-9 &/-]{3,50})['"]?/i
      );
      if (
        /^(?:link to|add relevant internal links)/i.test(expected) &&
        linkPhraseMatch?.[1]
      ) {
        const anchor = linkPhraseMatch[1].trim();
        const matched = crawl.links.find((l) =>
          l.text.toLowerCase().includes(anchor.toLowerCase())
        );
        return {
          passed: Boolean(matched),
          observedValue: matched
            ? `Link "${matched.text}" -> ${matched.href}`
            : `(link "${anchor}" not found)`,
          notes: matched
            ? `Link with anchor text "${anchor}" is live.`
            : `No <a> link with anchor text "${anchor}" found.`,
        };
      }

      const passed = crawl.markdownContent.toLowerCase().includes(expectedLower);
      return {
        passed,
        observedValue: passed ? `Found "${expected}"` : "Snippet not found in body",
        notes: passed
          ? "Expected content snippet is live on the page."
          : `Could not find "${expected}" in page content.`,
      };
    }

    case "robots_allows_ai": {
      const passed = crawl.aiBotsBlocked.length === 0;
      return {
        passed,
        observedValue: passed
          ? "No AI bots blocked"
          : `Blocked: ${crawl.aiBotsBlocked.join(", ")}`,
        notes: passed
          ? "robots.txt allows AI crawlers."
          : `Still blocking: ${crawl.aiBotsBlocked.join(", ")}.`,
      };
    }

    case "llms_txt_present": {
      return {
        passed: crawl.hasLlmsTxt,
        observedValue: crawl.hasLlmsTxt ? "/llms.txt found" : "/llms.txt missing",
        notes: crawl.hasLlmsTxt
          ? "/llms.txt is live."
          : "/llms.txt is still missing or empty.",
      };
    }
  }
}

export async function verifyTaskLive(taskId: number): Promise<VerificationResult> {
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new Error(`Task ${taskId} not found`);

  const [page] = await db.select().from(pages).where(eq(pages.id, task.pageId));
  if (!page) throw new Error(`Page ${task.pageId} not found`);

  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, task.projectId));

  const crawl = await crawlPage(page.url, {
    bypassWpRocket: project?.hasWpRocket ?? true,
  });

  const result = evaluateRule(task.verificationRuleJson, crawl);

  await db.insert(verificationLogs).values({
    taskId: task.id,
    passed: result.passed,
    observedValue: result.observedValue,
    notes: result.notes,
  });

  await db
    .update(tasks)
    .set({
      status: result.passed ? "verified" : "failed",
      verifiedAt: result.passed ? new Date() : null,
    })
    .where(eq(tasks.id, task.id));

  return result;
}
