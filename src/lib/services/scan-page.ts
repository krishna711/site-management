import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  crawlSnapshots,
  gscPageMetrics,
  pages,
  projects,
  tasks,
} from "@/db/schema";
import { crawlPage } from "@/lib/crawler/page-crawler";
import { fetchGscPageMetrics } from "@/lib/google/gsc";
import { fetchPageSpeed } from "@/lib/google/pagespeed";
import { generateAuditTasks } from "@/lib/ai/audit-engine";

export async function scanAndAuditPage(projectId: number, rawUrl: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project) throw new Error(`Project ${projectId} not found`);

  const url = rawUrl.trim();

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

  const audit = await generateAuditTasks(crawl, gsc, pageSpeed);

  const insertedTasks = [];
  for (const t of audit.tasks) {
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
  }

  return {
    pageId: page.id,
    url,
    source: audit.source,
    tasksCreated: insertedTasks.length,
    statusCode: crawl.statusCode,
    performanceScore: pageSpeed?.performanceScore ?? null,
    gscConnected: Boolean(gsc),
    gscClicks: gsc?.clicks ?? 0,
    gscImpressions: gsc?.impressions ?? 0,
    gscError: gscResult.error ?? null,
  };
}
