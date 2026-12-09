import { and, desc, eq, gte, lt, ne, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { pages, projects, tasks } from "@/db/schema";

function getDayBounds(dateStr: string): { start: Date; end: Date } {
  const match = /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
  const base = match ? new Date(`${dateStr}T00:00:00`) : new Date();
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const dateParam =
    searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const projectId = searchParams.get("projectId");
  const status = searchParams.get("status");

  const { start, end } = getDayBounds(dateParam);

  const conditions: SQL[] = [
    or(
      and(gte(tasks.updatedAt, start), lt(tasks.updatedAt, end)),
      and(gte(tasks.verifiedAt, start), lt(tasks.verifiedAt, end))
    )!,
  ];

  if (projectId && projectId !== "all") {
    conditions.push(eq(tasks.projectId, Number(projectId)));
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
  } else {
    // By default, exclude untouched "open" tasks unless they were explicitly updated
    conditions.push(ne(tasks.status, "open"));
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
      statusComment: tasks.statusComment,
      impactScore: tasks.impactScore,
      verifiedAt: tasks.verifiedAt,
      updatedAt: tasks.updatedAt,
    })
    .from(tasks)
    .leftJoin(pages, eq(tasks.pageId, pages.id))
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(...conditions))
    .orderBy(desc(tasks.updatedAt))
    .limit(500);

  return NextResponse.json({
    date: dateParam,
    tasks: rows,
  });
}
