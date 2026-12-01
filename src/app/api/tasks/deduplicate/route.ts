import { desc, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { tasks, verificationLogs } from "@/db/schema";

const SINGLETON_RULE_TYPES = new Set([
  "title_contains",
  "title_equals",
  "meta_desc_contains",
  "meta_desc_equals",
  "canonical_equals",
  "robots_allows_ai",
  "llms_txt_present",
  "status_code_200",
]);

export async function POST() {
  const allTasks = await db
    .select()
    .from(tasks)
    .orderBy(desc(tasks.createdAt));

  const seenKeys = new Set<string>();
  const duplicateIds: number[] = [];

  for (const t of allTasks) {
    const ruleType = t.verificationRuleJson.type;
    const expected = (t.verificationRuleJson.expected ?? "")
      .trim()
      .toLowerCase();
    const normTitle = t.title.toLowerCase().replace(/[^a-z0-9]/g, "");

    const ruleKey = SINGLETON_RULE_TYPES.has(ruleType)
      ? `${t.pageId}:${t.pillar}:${ruleType}`
      : expected
        ? `${t.pageId}:${t.pillar}:${ruleType}:${expected}`
        : `${t.pageId}:${t.pillar}:${normTitle}`;

    if (seenKeys.has(ruleKey)) {
      duplicateIds.push(t.id);
    } else {
      seenKeys.add(ruleKey);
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
