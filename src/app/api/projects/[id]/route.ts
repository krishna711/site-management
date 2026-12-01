import { eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  crawlSnapshots,
  gscPageMetrics,
  pages,
  projects,
  tasks,
  verificationLogs,
} from "@/db/schema";

export async function DELETE(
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
      return NextResponse.json({ error: "Site not found" }, { status: 404 });
    }

    const [projectPages, projectTasks] = await Promise.all([
      db
        .select({ id: pages.id })
        .from(pages)
        .where(eq(pages.projectId, projectId)),
      db
        .select({ id: tasks.id })
        .from(tasks)
        .where(eq(tasks.projectId, projectId)),
    ]);

    const { searchParams } = new URL(req.url);
    const force = searchParams.get("force") === "true";

    if (!force && (projectPages.length > 0 || projectTasks.length > 0)) {
      return NextResponse.json(
        {
          error: `Cannot delete "${project.name}" because it has ${projectPages.length} crawled pages and ${projectTasks.length} tasks.`,
        },
        { status: 409 }
      );
    }

    const taskIds = projectTasks.map((t) => t.id);
    if (taskIds.length > 0) {
      await db
        .delete(verificationLogs)
        .where(inArray(verificationLogs.taskId, taskIds));
      await db.delete(tasks).where(eq(tasks.projectId, projectId));
    }

    const pageIds = projectPages.map((p) => p.id);
    if (pageIds.length > 0) {
      await db
        .delete(crawlSnapshots)
        .where(inArray(crawlSnapshots.pageId, pageIds));
      await db
        .delete(gscPageMetrics)
        .where(inArray(gscPageMetrics.pageId, pageIds));
      await db.delete(pages).where(eq(pages.projectId, projectId));
    }

    await db.delete(projects).where(eq(projects.id, projectId));

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Delete failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
