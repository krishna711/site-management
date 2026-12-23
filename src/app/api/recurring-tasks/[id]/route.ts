import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { recurringTaskLogs, recurringTasks } from "@/db/schema";

const UpdateRecurringTaskSchema = z.object({
  title: z.string().min(2).max(255).optional(),
  description: z.string().max(2000).nullable().optional(),
  frequency: z
    .enum(["daily", "weekly", "biweekly", "monthly", "once"])
    .optional(),
  nextDueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const taskId = Number(id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return NextResponse.json({ error: "Invalid task id" }, { status: 400 });
    }

    const body = await req.json();
    const data = UpdateRecurringTaskSchema.parse(body);

    const updates: Record<string, unknown> = {};
    if (data.title !== undefined) updates.title = data.title.trim();
    if (data.description !== undefined)
      updates.description = data.description?.trim() || null;
    if (data.frequency !== undefined) updates.frequency = data.frequency;
    if (data.nextDueDate !== undefined) updates.nextDueDate = data.nextDueDate;
    if (data.isActive !== undefined) updates.isActive = data.isActive;

    await db
      .update(recurringTasks)
      .set(updates)
      .where(eq(recurringTasks.id, taskId));

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Update failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const taskId = Number(id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return NextResponse.json({ error: "Invalid task id" }, { status: 400 });
    }

    await db
      .delete(recurringTaskLogs)
      .where(eq(recurringTaskLogs.recurringTaskId, taskId));
    await db.delete(recurringTasks).where(eq(recurringTasks.id, taskId));

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Delete failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
