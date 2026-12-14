import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { verifyTaskLive } from "@/lib/verifier/verify-task";

function isAuthorizedCron(req: Request): boolean {
  const cronSecret = (process.env.CRON_SECRET ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
  if (!cronSecret) return false;
  const { searchParams } = new URL(req.url);
  const querySecret = searchParams.get("secret");
  const headerSecret = req.headers.get("x-cron-secret");
  return querySecret === cronSecret || headerSecret === cronSecret;
}

async function runRegressionChecks(projectId?: number, limit = 20) {
  const conditions = [eq(tasks.status, "verified")];
  if (projectId && Number.isInteger(projectId) && projectId > 0) {
    conditions.push(eq(tasks.projectId, projectId));
  }

  const verifiedTasks = await db
    .select({ id: tasks.id, title: tasks.title })
    .from(tasks)
    .where(and(...conditions))
    .orderBy(asc(tasks.verifiedAt))
    .limit(Math.min(limit, 50));

  let passed = 0;
  let regressed = 0;
  const regressions: { taskId: number; title: string; notes: string }[] = [];

  for (const t of verifiedTasks) {
    try {
      const res = await verifyTaskLive(t.id);
      if (res.passed) {
        passed++;
      } else {
        regressed++;
        regressions.push({
          taskId: t.id,
          title: t.title,
          notes: res.notes,
        });
      }
    } catch (err) {
      regressed++;
      regressions.push({
        taskId: t.id,
        title: t.title,
        notes: err instanceof Error ? err.message : "Verification error",
      });
    }
  }

  return {
    checked: verifiedTasks.length,
    passed,
    regressed,
    regressions,
  };
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const projectId =
      typeof body.projectId === "number" ? body.projectId : undefined;
    const limit = typeof body.limit === "number" ? body.limit : 20;
    const result = await runRegressionChecks(projectId, limit);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Regression check failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Supports cPanel Cron Jobs with ?secret=CRON_SECRET
export async function GET(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const projectIdParam = searchParams.get("projectId");
  const projectId = projectIdParam ? Number(projectIdParam) : undefined;
  const result = await runRegressionChecks(projectId, 25);
  return NextResponse.json(result);
}
