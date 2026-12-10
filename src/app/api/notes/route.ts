import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { notes } from "@/db/schema";

const CreateNoteSchema = z.object({
  content: z.string().min(1, "Note cannot be empty"),
  noteDate: z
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
  const rows = await db
    .select()
    .from(notes)
    .orderBy(desc(notes.noteDate), desc(notes.createdAt))
    .limit(500);

  return NextResponse.json({ notes: rows });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const data = CreateNoteSchema.parse(body);

    const [inserted] = await db
      .insert(notes)
      .values({
        content: data.content.trim(),
        noteDate: data.noteDate || todayIsoDate(),
      })
      .$returningId();

    return NextResponse.json({ id: inserted.id }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save note";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
