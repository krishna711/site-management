import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { projects, recurringTasks } from "@/db/schema";

const CreateRecurringTaskSchema = z.object({
  title: z.string().min(2).max(255),
  description: z.string().max(2000).nullable().optional(),
  scope: z.enum(["all_sites", "single_site"]).default("all_sites"),
  projectId: z.number().int().positive().nullable().optional(),
  frequency: z
    .enum(["daily", "weekly", "biweekly", "monthly", "once"])
    .default("weekly"),
  nextDueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function GET() {
  const today = todayIsoDate();
  const rows = await db
    .select({
      id: recurringTasks.id,
      title: recurringTasks.title,
      description: recurringTasks.description,
      scope: recurringTasks.scope,
      projectId: recurringTasks.projectId,
      projectName: projects.name,
      frequency: recurringTasks.frequency,
      nextDueDate: recurringTasks.nextDueDate,
      lastCompletedAt: recurringTasks.lastCompletedAt,
      lastCompletedBy: recurringTasks.lastCompletedBy,
      lastComment: recurringTasks.lastComment,
      isActive: recurringTasks.isActive,
      createdAt: recurringTasks.createdAt,
    })
    .from(recurringTasks)
    .leftJoin(projects, eq(recurringTasks.projectId, projects.id))
    .orderBy(asc(recurringTasks.nextDueDate), asc(recurringTasks.title));

  const dueTasks = rows.filter((t) => t.isActive && t.nextDueDate <= today);

  return NextResponse.json({
    today,
    dueCount: dueTasks.length,
    dueTitles: dueTasks.slice(0, 3).map((t) => t.title),
    tasks: rows,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const data = CreateRecurringTaskSchema.parse(body);

    const [inserted] = await db
      .insert(recurringTasks)
      .values({
        title: data.title.trim(),
        description: data.description?.trim() || null,
        scope: data.scope,
        projectId: data.scope === "single_site" ? data.projectId ?? null : null,
        frequency: data.frequency,
        nextDueDate: data.nextDueDate || todayIsoDate(),
        isActive: true,
      })
      .$returningId();

    return NextResponse.json({ id: inserted.id }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
