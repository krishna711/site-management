import { and, desc, eq, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { pages, projects, tasks } from "@/db/schema";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  const priority = searchParams.get("priority");
  const pillar = searchParams.get("pillar");
  const status = searchParams.get("status");

  const conditions: SQL[] = [];
  if (projectId && projectId !== "all") {
    conditions.push(eq(tasks.projectId, Number(projectId)));
  }
  if (priority && priority !== "all") {
    conditions.push(eq(tasks.priority, priority as "high" | "medium" | "low"));
  }
  if (pillar && pillar !== "all") {
    conditions.push(eq(tasks.pillar, pillar as "SEO" | "AEO" | "GEO"));
  }
  if (status && status !== "all") {
    conditions.push(
      eq(
        tasks.status,
        status as
          | "open"
          | "in_progress"
          | "implemented"
          | "verified"
          | "failed"
          | "dismissed"
      )
    );
  }

  const rows = await db
    .select({
      id: tasks.id,
      projectId: tasks.projectId,
      projectName: projects.name,
      pageId: tasks.pageId,
      pageUrl: pages.url,
      pillar: tasks.pillar,
      priority: tasks.priority,
      status: tasks.status,
      title: tasks.title,
      issueDetail: tasks.issueDetail,
      currentValue: tasks.currentValue,
      suggestedValue: tasks.suggestedValue,
      verificationRuleJson: tasks.verificationRuleJson,
      statusComment: tasks.statusComment,
      impactScore: tasks.impactScore,
      verifiedAt: tasks.verifiedAt,
      createdAt: tasks.createdAt,
      updatedAt: tasks.updatedAt,
    })
    .from(tasks)
    .leftJoin(pages, eq(tasks.pageId, pages.id))
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(tasks.impactScore), desc(tasks.createdAt))
    .limit(200);

  return NextResponse.json({ tasks: rows });
}
