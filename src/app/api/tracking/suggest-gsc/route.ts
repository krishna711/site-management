import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  gscPageMetrics,
  pages,
  projects,
  trackedKeywords,
  type GscQueryRow,
} from "@/db/schema";
import { fetchGscSiteTopQueries } from "@/lib/google/gsc";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = Number(searchParams.get("projectId"));
  if (!Number.isInteger(projectId) || projectId <= 0) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }

  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId));
  if (!project) {
    return NextResponse.json({ error: "Site not found" }, { status: 404 });
  }

  const existingRows = await db
    .select({ keyword: trackedKeywords.keyword })
    .from(trackedKeywords)
    .where(eq(trackedKeywords.projectId, projectId));
  const existingSet = new Set(
    existingRows.map((r) => r.keyword.trim().toLowerCase())
  );

  let queries: GscQueryRow[] = [];
  let source: "gsc_api" | "db_cache" = "gsc_api";
  let gscError: string | undefined;

  if (project.gscProperty) {
    const live = await fetchGscSiteTopQueries(project.gscProperty, 28, 30);
    queries = live.queries;
    gscError = live.error;
  } else {
    gscError = "GSC Property not set on this site";
  }

  // Fallback to cached page-level GSC queries in MySQL if live query returned none
  if (queries.length === 0) {
    source = "db_cache";
    const cached = await db
      .select({ topQueriesJson: gscPageMetrics.topQueriesJson })
      .from(gscPageMetrics)
      .innerJoin(pages, eq(gscPageMetrics.pageId, pages.id))
      .where(eq(pages.projectId, projectId));

    const agg = new Map<string, GscQueryRow>();
    for (const row of cached) {
      for (const q of row.topQueriesJson ?? []) {
        const key = q.query.trim().toLowerCase();
        if (!key) continue;
        const prev = agg.get(key);
        if (prev) {
          prev.clicks += q.clicks;
          prev.impressions += q.impressions;
        } else {
          agg.set(key, { ...q });
        }
      }
    }
    queries = Array.from(agg.values())
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 30);
  }

  const filtered = queries.filter(
    (q) => !existingSet.has(q.query.trim().toLowerCase())
  );

  return NextResponse.json({
    source,
    gscError: filtered.length === 0 ? gscError : undefined,
    queries: filtered,
  });
}
