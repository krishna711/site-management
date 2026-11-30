import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { discoverSitemapUrls } from "@/lib/crawler/sitemap";

const SitemapReqSchema = z.object({
  sitemapUrl: z.string().url().optional().or(z.literal("")),
});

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

    const result = await discoverSitemapUrls(
      project.domain,
      sitemapUrl || undefined
    );

    return NextResponse.json({
      sitemapUrl: result.sitemapUrl,
      totalFound: result.urls.length,
      urls: result.urls,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load sitemap";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
