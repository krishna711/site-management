import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { projects, rankHistory, trackedKeywords } from "@/db/schema";
import { isDataForSeoConfigured } from "@/lib/dataforseo/client";

const AddKeywordsSchema = z.object({
  projectId: z.number().int().positive(),
  keywords: z.array(z.string().min(1).max(255)).min(1).max(100),
  locationCode: z.number().int().positive().default(2840),
  languageCode: z.string().min(2).max(16).default("en"),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");

  const rows = await db
    .select({
      id: trackedKeywords.id,
      projectId: trackedKeywords.projectId,
      projectName: projects.name,
      projectDomain: projects.domain,
      keyword: trackedKeywords.keyword,
      locationCode: trackedKeywords.locationCode,
      languageCode: trackedKeywords.languageCode,
      lastRank: trackedKeywords.lastRank,
      previousRank: trackedKeywords.previousRank,
      matchedUrl: trackedKeywords.matchedUrl,
      aiOverviewPresent: trackedKeywords.aiOverviewPresent,
      aiOverviewCited: trackedKeywords.aiOverviewCited,
      lastCheckedAt: trackedKeywords.lastCheckedAt,
    })
    .from(trackedKeywords)
    .leftJoin(projects, eq(trackedKeywords.projectId, projects.id))
    .where(
      projectId && projectId !== "all"
        ? eq(trackedKeywords.projectId, Number(projectId))
        : undefined
    )
    .orderBy(asc(trackedKeywords.keyword));

  return NextResponse.json({
    dataForSeoConfigured: isDataForSeoConfigured(),
    keywords: rows,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const data = AddKeywordsSchema.parse(body);

    const existing = await db
      .select({ keyword: trackedKeywords.keyword })
      .from(trackedKeywords)
      .where(eq(trackedKeywords.projectId, data.projectId));

    const existingSet = new Set(
      existing.map((r) => r.keyword.trim().toLowerCase())
    );

    let added = 0;
    for (const rawKw of data.keywords) {
      const kw = rawKw.trim();
      if (!kw || existingSet.has(kw.toLowerCase())) continue;
      existingSet.add(kw.toLowerCase());
      await db.insert(trackedKeywords).values({
        projectId: data.projectId,
        keyword: kw,
        locationCode: data.locationCode,
        languageCode: data.languageCode,
      });
      added++;
    }

    return NextResponse.json({ added }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid keyword id" }, { status: 400 });
  }

  await db.delete(rankHistory).where(eq(rankHistory.keywordId, id));
  await db
    .delete(trackedKeywords)
    .where(and(eq(trackedKeywords.id, id)));

  return NextResponse.json({ ok: true });
}
