import { eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { projects, rankHistory, trackedKeywords } from "@/db/schema";
import {
  checkKeywordSerpAndGeo,
  isDataForSeoConfigured,
} from "@/lib/dataforseo/client";

const CheckSchema = z.object({
  projectId: z.number().int().positive().optional(),
  keywordIds: z.array(z.number().int().positive()).max(25).optional(),
});

export async function POST(req: Request) {
  try {
    if (!isDataForSeoConfigured()) {
      return NextResponse.json(
        {
          error:
            "DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD are not set in your server environment.",
        },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { projectId, keywordIds } = CheckSchema.parse(body);

    const rows = await db
      .select({
        id: trackedKeywords.id,
        projectId: trackedKeywords.projectId,
        projectDomain: projects.domain,
        keyword: trackedKeywords.keyword,
        locationCode: trackedKeywords.locationCode,
        languageCode: trackedKeywords.languageCode,
        lastRank: trackedKeywords.lastRank,
      })
      .from(trackedKeywords)
      .leftJoin(projects, eq(trackedKeywords.projectId, projects.id))
      .where(
        keywordIds && keywordIds.length > 0
          ? inArray(trackedKeywords.id, keywordIds)
          : projectId
            ? eq(trackedKeywords.projectId, projectId)
            : undefined
      )
      .limit(25);

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No tracked keywords found to check." },
        { status: 404 }
      );
    }

    let checked = 0;
    let totalCost = 0;
    let citedCount = 0;
    const errors: string[] = [];

    for (const row of rows) {
      if (!row.projectDomain) continue;
      try {
        const res = await checkKeywordSerpAndGeo({
          keyword: row.keyword,
          projectDomain: row.projectDomain,
          locationCode: row.locationCode,
          languageCode: row.languageCode,
        });

        totalCost += res.cost;
        if (res.aiOverviewCited) citedCount++;
        checked++;

        await db.insert(rankHistory).values({
          keywordId: row.id,
          rankPosition: res.rankPosition,
          matchedUrl: res.matchedUrl,
          aiOverviewPresent: res.aiOverviewPresent,
          aiOverviewCited: res.aiOverviewCited,
        });

        await db
          .update(trackedKeywords)
          .set({
            previousRank: row.lastRank,
            lastRank: res.rankPosition,
            matchedUrl: res.matchedUrl,
            aiOverviewPresent: res.aiOverviewPresent,
            aiOverviewCited: res.aiOverviewCited,
            lastCheckedAt: new Date(),
          })
          .where(eq(trackedKeywords.id, row.id));
      } catch (err) {
        errors.push(
          `${row.keyword}: ${err instanceof Error ? err.message : "failed"}`
        );
      }
    }

    return NextResponse.json({
      checked,
      citedCount,
      totalCost: Number(totalCost.toFixed(4)),
      errors,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Rank check failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
