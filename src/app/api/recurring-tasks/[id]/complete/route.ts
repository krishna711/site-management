import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { recurringTaskLogs, recurringTasks } from "@/db/schema";
import { getCurrentUsernameFromRequest } from "@/lib/auth/session";

const CompleteSchema = z.object({
  comment: z.string().max(2000).nullable().optional(),
});

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function computeNextDueDate(
  currentDue: string,
  frequency: "daily" | "weekly" | "biweekly" | "monthly" | "once"
): string | null {
  if (frequency === "once") return null;

  const baseDate = /^\d{4}-\d{2}-\d{2}$/.test(currentDue)
    ? new Date(`${currentDue}T00:00:00`)
    : new Date();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Advance from today if already overdue so you don't get stuck in the past
  const start = baseDate > today ? baseDate : today;
  const next = new Date(start);

  if (frequency === "daily") next.setDate(next.getDate() + 1);
  if (frequency === "weekly") next.setDate(next.getDate() + 7);
  if (frequency === "biweekly") next.setDate(next.getDate() + 14);
  if (frequency === "monthly") next.setMonth(next.getMonth() + 1);

  return formatDate(next);
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const taskId = Number(id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return NextResponse.json({ error: "Invalid task id" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const { comment } = CompleteSchema.parse(body);
    const completedBy = await getCurrentUsernameFromRequest(req);

    const [task] = await db
      .select()
      .from(recurringTasks)
      .where(eq(recurringTasks.id, taskId));
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    const trimmedComment = comment?.trim() || null;
    const nextDue = computeNextDueDate(task.nextDueDate, task.frequency);

    await db.insert(recurringTaskLogs).values({
      recurringTaskId: task.id,
      projectId: task.projectId,
      title: task.title,
      completedBy,
      comment: trimmedComment,
      dueDate: task.nextDueDate,
      nextDueDate: nextDue,
    });

    await db
      .update(recurringTasks)
      .set({
        lastCompletedAt: new Date(),
        lastCompletedBy: completedBy,
        lastComment: trimmedComment,
        ...(nextDue ? { nextDueDate: nextDue } : { isActive: false }),
      })
      .where(eq(recurringTasks.id, task.id));

    return NextResponse.json({
      ok: true,
      nextDueDate: nextDue,
      isActive: Boolean(nextDue),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Completion failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
