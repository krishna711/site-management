import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  crawlSnapshots,
  gscPageMetrics,
  pages,
  projects,
  tasks,
  verificationLogs,
} from "@/db/schema";
import { crawlPage } from "@/lib/crawler/page-crawler";
import { fetchGscPageMetrics } from "@/lib/google/gsc";
import { fetchPageSpeed } from "@/lib/google/pagespeed";
import { generateAuditTasks } from "@/lib/ai/audit-engine";
import { evaluateRule, resolveEffectiveRule } from "@/lib/verifier/verify-task";
import { isSameSiteDomain } from "@/lib/domain-match";
import { isDuplicateOfExisting, type TaskComparable } from "@/lib/tasks/dedupe";

export async function scanAndAuditPage(projectId: number, rawUrl: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project) throw new Error(`Project ${projectId} not found`);

  const url = rawUrl.trim();
  if (!isSameSiteDomain(url, project.domain)) {
    throw new Error(
      `Domain mismatch: "${url}" does not belong to "${project.domain}".`
    );
  }

  // Upsert page record
  let [page] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.projectId, projectId), eq(pages.url, url)));

  if (!page) {
    const [inserted] = await db
      .insert(pages)
      .values({ projectId, url })
      .$returningId();
    [page] = await db.select().from(pages).where(eq(pages.id, inserted.id));
  }

  // Run crawl, GSC, and PageSpeed in parallel
  const [crawl, gscResult, pageSpeed] = await Promise.all([
    crawlPage(url, { bypassWpRocket: false }),
    project.gscProperty
      ? fetchGscPageMetrics(project.gscProperty, url)
      : Promise.resolve({
          data: null,
          error: "GSC Property not set on this site",
        }),
    fetchPageSpeed(url, "mobile"),
  ]);

  const gsc = gscResult.data;

  await db.insert(crawlSnapshots).values({
    pageId: page.id,
    statusCode: crawl.statusCode,
    title: crawl.title,
    metaDesc: crawl.metaDesc,
    canonical: crawl.canonical,
    robotsMeta: crawl.robotsMeta,
    h1: crawl.h1,
    headingsJson: crawl.headings,
    schemaTypesJson: crawl.schemaTypes,
    schemaRawJson: crawl.schemaRaw,
    wordCount: crawl.wordCount,
    internalLinksCount: crawl.internalLinksCount,
    externalLinksCount: crawl.externalLinksCount,
    missingAltCount: crawl.missingAltCount,
    hasLlmsTxt: crawl.hasLlmsTxt,
    aiBotsBlockedJson: crawl.aiBotsBlocked,
    markdownContent: crawl.markdownContent,
    lcpMs: pageSpeed?.lcpMs ?? null,
    cls: pageSpeed?.cls ?? null,
    inpMs: pageSpeed?.inpMs ?? null,
    performanceScore: pageSpeed?.performanceScore ?? null,
  });

  if (gsc) {
    await db.insert(gscPageMetrics).values({
      pageId: page.id,
      dateRangeDays: 28,
      clicks: gsc.clicks,
      impressions: gsc.impressions,
      ctr: gsc.ctr,
      avgPosition: gsc.avgPosition,
      topQueriesJson: gsc.topQueries,
    });
  }

  await db
    .update(pages)
    .set({ lastCrawledAt: new Date() })
    .where(eq(pages.id, page.id));

  // Load existing tasks for this page and auto-verify any that are now live
  const existingTasks = await db
    .select()
    .from(tasks)
    .where(eq(tasks.pageId, page.id));

  let autoVerifiedCount = 0;
  for (const existing of existingTasks) {
    if (
      existing.status === "open" ||
      existing.status === "in_progress" ||
      existing.status === "implemented" ||
      existing.status === "failed"
    ) {
      const effectiveRule = resolveEffectiveRule(
        existing.verificationRuleJson,
        existing.suggestedValue
      );
      const check = evaluateRule(effectiveRule, crawl);
      if (check.passed) {
        autoVerifiedCount++;
        existing.status = "verified";
        await db.insert(verificationLogs).values({
          taskId: existing.id,
          passed: true,
          observedValue: check.observedValue,
          notes: `Auto-verified during re-scan: ${check.notes}`,
        });
        await db
          .update(tasks)
          .set({ status: "verified", verifiedAt: new Date() })
          .where(eq(tasks.id, existing.id));
      }
    }
  }

  const audit = await generateAuditTasks(
    crawl,
    gsc,
    pageSpeed,
    existingTasks.map((t) => ({
      title: t.title,
      pillar: t.pillar,
      status: t.status,
      ruleType: t.verificationRuleJson.type,
    })),
    project.businessProfileJson
  );

  const trackedExisting: TaskComparable[] = existingTasks.map((t) => ({
    pillar: t.pillar,
    title: t.title,
    currentValue: t.currentValue,
    verificationRuleJson: t.verificationRuleJson,
  }));

  const insertedTasks = [];
  let skippedDuplicates = 0;

  for (const t of audit.tasks) {
    const comparable: TaskComparable = {
      pillar: t.pillar,
      title: t.title,
      currentValue: t.currentValue ?? null,
      verificationRuleJson: t.verificationRule,
    };

    if (isDuplicateOfExisting(comparable, trackedExisting)) {
      skippedDuplicates++;
      continue;
    }

    const [res] = await db
      .insert(tasks)
      .values({
        projectId,
        pageId: page.id,
        pillar: t.pillar,
        priority: t.priority,
        status: "open",
        title: t.title,
        issueDetail: t.issueDetail,
        currentValue: t.currentValue ?? null,
        suggestedValue: t.suggestedValue,
        verificationRuleJson: t.verificationRule,
        impactScore: t.impactScore,
      })
      .$returningId();

    insertedTasks.push(res.id);
    trackedExisting.push(comparable);
  }

  return {
    pageId: page.id,
    url,
    source: audit.source,
    tasksCreated: insertedTasks.length,
    skippedDuplicates,
    autoVerifiedCount,
    statusCode: crawl.statusCode,
    performanceScore: pageSpeed?.performanceScore ?? null,
    gscConnected: Boolean(gsc),
    gscClicks: gsc?.clicks ?? 0,
    gscImpressions: gsc?.impressions ?? 0,
    gscError: gscResult.error ?? null,
  };
}
