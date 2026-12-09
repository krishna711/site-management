import { and, eq, isNotNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { pages, projects } from "@/db/schema";
import { discoverSitemapUrls } from "@/lib/crawler/sitemap";

const SitemapReqSchema = z.object({
  sitemapUrl: z.string().url().optional().or(z.literal("")),
});

function normalizeUrlKey(raw: string): string {
  return raw.trim().replace(/\/+$/, "").toLowerCase();
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const projectId = Number(id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      return NextResponse.json({ error: "Invalid project id" }, { status: 400 });
    }

    const [project] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, projectId));
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const { sitemapUrl } = SitemapReqSchema.parse(body);

    const [result, crawledRows] = await Promise.all([
      discoverSitemapUrls(project.domain, sitemapUrl || undefined),
      db
        .select({ url: pages.url })
        .from(pages)
        .where(
          and(eq(pages.projectId, projectId), isNotNull(pages.lastCrawledAt))
        ),
    ]);

    const crawledSet = new Set(crawledRows.map((r) => normalizeUrlKey(r.url)));
    const pendingItems = result.items.filter(
      (item) => !crawledSet.has(normalizeUrlKey(item.url))
    );
    const alreadyScannedCount = result.items.length - pendingItems.length;

    const totalByType = {
      all: result.items.length,
      page: result.items.filter((i) => i.type === "page").length,
      post: result.items.filter((i) => i.type === "post").length,
      cpt: result.items.filter((i) => i.type === "cpt").length,
    };

    return NextResponse.json({
      sitemapUrl: result.sitemapUrl,
      totalFound: result.items.length,
      alreadyScannedCount,
      totalByType,
      pendingItems,
      pendingUrls: pendingItems.map((i) => i.url),
      urls: result.urls,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load sitemap";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
