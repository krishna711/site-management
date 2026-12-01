import { asc, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { pages, projects, tasks } from "@/db/schema";

const CreateProjectSchema = z.object({
  name: z.string().min(1).max(191),
  domain: z.string().min(3).max(255),
  wpUrl: z.string().url().optional().or(z.literal("")),
  gscProperty: z.string().max(255).optional().or(z.literal("")),
  ga4PropertyId: z.string().max(100).optional().or(z.literal("")),
  seoPlugin: z
    .enum(["seopress", "yoast", "rankmath", "other"])
    .default("seopress"),
  hasWpRocket: z.boolean().default(true),
});

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./i, "")
    .toLowerCase();
}

export async function GET() {
  const [rows, pageCounts, taskCounts] = await Promise.all([
    db.select().from(projects).orderBy(asc(projects.name)),
    db
      .select({
        projectId: pages.projectId,
        count: sql<number>`count(*)`,
      })
      .from(pages)
      .groupBy(pages.projectId),
    db
      .select({
        projectId: tasks.projectId,
        count: sql<number>`count(*)`,
      })
      .from(tasks)
      .groupBy(tasks.projectId),
  ]);

  const pageMap = new Map(
    pageCounts.map((r) => [r.projectId, Number(r.count)])
  );
  const taskMap = new Map(
    taskCounts.map((r) => [r.projectId, Number(r.count)])
  );

  const enriched = rows.map((p) => ({
    ...p,
    pagesCount: pageMap.get(p.id) ?? 0,
    tasksCount: taskMap.get(p.id) ?? 0,
  }));

  return NextResponse.json({ projects: enriched });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const data = CreateProjectSchema.parse(body);

    const cleanedDomain = data.domain
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .toLowerCase();
    const normalizedNew = normalizeDomain(cleanedDomain);

    const existing = await db
      .select({ id: projects.id, name: projects.name, domain: projects.domain })
      .from(projects);

    const duplicate = existing.find(
      (p) => normalizeDomain(p.domain) === normalizedNew
    );

    if (duplicate) {
      return NextResponse.json(
        {
          error: `Domain "${cleanedDomain}" is already added as "${duplicate.name}" (${duplicate.domain}).`,
        },
        { status: 409 }
      );
    }

    const [inserted] = await db
      .insert(projects)
      .values({
        name: data.name.trim(),
        domain: cleanedDomain,
        wpUrl: data.wpUrl || null,
        gscProperty: data.gscProperty || null,
        ga4PropertyId: data.ga4PropertyId || null,
        seoPlugin: data.seoPlugin,
        hasWpRocket: data.hasWpRocket,
      })
      .$returningId();

    return NextResponse.json({ id: inserted.id }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
