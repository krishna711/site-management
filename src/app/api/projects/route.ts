import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { projects } from "@/db/schema";

const CreateProjectSchema = z.object({
  name: z.string().min(1).max(191),
  domain: z.string().min(3).max(255),
  wpUrl: z.string().url().optional().or(z.literal("")),
  gscProperty: z.string().max(255).optional().or(z.literal("")),
  ga4PropertyId: z.string().max(100).optional().or(z.literal("")),
  seoPlugin: z.enum(["seopress", "yoast", "rankmath", "other"]).default("seopress"),
  hasWpRocket: z.boolean().default(true),
});

export async function GET() {
  const rows = await db
    .select()
    .from(projects)
    .orderBy(desc(projects.createdAt));
  return NextResponse.json({ projects: rows });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const data = CreateProjectSchema.parse(body);

    const [inserted] = await db
      .insert(projects)
      .values({
        name: data.name,
        domain: data.domain.replace(/^https?:\/\//, "").replace(/\/$/, ""),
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
