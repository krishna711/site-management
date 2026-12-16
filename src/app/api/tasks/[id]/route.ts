import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { tasks, verificationLogs } from "@/db/schema";
import { getCurrentUsernameFromRequest } from "@/lib/auth/session";

const UpdateTaskSchema = z.object({
  status: z.enum([
    "open",
    "in_progress",
    "implemented",
    "verified",
    "failed",
    "dismissed",
  ]),
  comment: z.string().max(2000).nullable().optional(),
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
    const { status, comment } = UpdateTaskSchema.parse(body);
    const updatedBy = await getCurrentUsernameFromRequest(req);

    const updateValues: {
      status: typeof status;
      statusComment?: string | null;
      updatedBy: string;
      verifiedAt?: Date | null;
    } = { status, updatedBy };

    if (comment !== undefined) {
      const trimmed = comment?.trim() || null;
      updateValues.statusComment = trimmed;
    }

    if (status === "verified") {
      updateValues.verifiedAt = new Date();
      await db.insert(verificationLogs).values({
        taskId,
        passed: true,
        observedValue: "Manual verification",
        notes: updateValues.statusComment || "Manually verified",
      });
    }

    await db.update(tasks).set(updateValues).where(eq(tasks.id, taskId));
    return NextResponse.json({ ok: true, status });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Update failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
