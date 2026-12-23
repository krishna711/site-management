import { and, asc, desc, eq, gte, lt, ne, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { pages, projects, recurringTaskLogs, tasks, users } from "@/db/schema";
import { getAuthConfig, getCurrentUsernameFromRequest } from "@/lib/auth/session";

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
  const userParam = searchParams.get("user");

  const currentUser = await getCurrentUsernameFromRequest(req);
  const auth = getAuthConfig();
  const { start, end } = getDayBounds(dateParam);

  const conditions: SQL[] = [
    or(
      and(gte(tasks.updatedAt, start), lt(tasks.updatedAt, end)),
      and(gte(tasks.verifiedAt, start), lt(tasks.verifiedAt, end))
    )!,
  ];

  const recurringConditions: SQL[] = [
    and(
      gte(recurringTaskLogs.completedAt, start),
      lt(recurringTaskLogs.completedAt, end)
    )!,
  ];

  if (projectId && projectId !== "all") {
    conditions.push(eq(tasks.projectId, Number(projectId)));
    recurringConditions.push(eq(recurringTaskLogs.projectId, Number(projectId)));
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
    conditions.push(ne(tasks.status, "open"));
  }

  if (userParam && userParam !== "all") {
    conditions.push(eq(tasks.updatedBy, userParam));
    recurringConditions.push(eq(recurringTaskLogs.completedBy, userParam));
  }

  const [rows, recLogs, dbUsers] = await Promise.all([
    db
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
        updatedBy: tasks.updatedBy,
        impactScore: tasks.impactScore,
        verifiedAt: tasks.verifiedAt,
        updatedAt: tasks.updatedAt,
      })
      .from(tasks)
      .leftJoin(pages, eq(tasks.pageId, pages.id))
      .leftJoin(projects, eq(tasks.projectId, projects.id))
      .where(and(...conditions))
      .orderBy(desc(tasks.updatedAt))
      .limit(500),
    status && status !== "all" && status !== "verified"
      ? Promise.resolve([])
      : db
          .select({
            id: recurringTaskLogs.id,
            recurringTaskId: recurringTaskLogs.recurringTaskId,
            projectId: recurringTaskLogs.projectId,
            projectName: projects.name,
            title: recurringTaskLogs.title,
            completedBy: recurringTaskLogs.completedBy,
            comment: recurringTaskLogs.comment,
            dueDate: recurringTaskLogs.dueDate,
            nextDueDate: recurringTaskLogs.nextDueDate,
            completedAt: recurringTaskLogs.completedAt,
          })
          .from(recurringTaskLogs)
          .leftJoin(projects, eq(recurringTaskLogs.projectId, projects.id))
          .where(and(...recurringConditions))
          .orderBy(desc(recurringTaskLogs.completedAt))
          .limit(200),
    db
      .select({ username: users.username })
      .from(users)
      .orderBy(asc(users.username)),
  ]);

  const userSet = new Set<string>([auth.username, currentUser]);
  for (const u of dbUsers) userSet.add(u.username);
  for (const r of rows) {
    if (r.updatedBy) userSet.add(r.updatedBy);
  }
  for (const r of recLogs) {
    if (r.completedBy) userSet.add(r.completedBy);
  }

  return NextResponse.json({
    date: dateParam,
    currentUser,
    users: Array.from(userSet).sort((a, b) => a.localeCompare(b)),
    tasks: rows,
    recurringLogs: recLogs,
  });
}
