import { desc, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { tasks, verificationLogs } from "@/db/schema";
import { isDuplicateOfExisting, type TaskComparable } from "@/lib/tasks/dedupe";

export async function POST() {
  const allTasks = await db
    .select()
    .from(tasks)
    .orderBy(desc(tasks.impactScore), desc(tasks.createdAt));

  const keptByPage = new Map<number, TaskComparable[]>();
  const duplicateIds: number[] = [];

  for (const t of allTasks) {
    const existing = keptByPage.get(t.pageId) ?? [];
    const comparable: TaskComparable = {
      pillar: t.pillar,
      title: t.title,
      currentValue: t.currentValue,
      verificationRuleJson: t.verificationRuleJson,
    };

    if (isDuplicateOfExisting(comparable, existing)) {
      duplicateIds.push(t.id);
    } else {
      existing.push(comparable);
      keptByPage.set(t.pageId, existing);
    }
  }

  if (duplicateIds.length > 0) {
    await db
      .delete(verificationLogs)
      .where(inArray(verificationLogs.taskId, duplicateIds));
    await db.delete(tasks).where(inArray(tasks.id, duplicateIds));
  }

  return NextResponse.json({
    removed: duplicateIds.length,
  });
}
