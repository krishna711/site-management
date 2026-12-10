import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { notes } from "@/db/schema";

const UpdateNoteSchema = z.object({
  content: z.string().min(1, "Note cannot be empty"),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const noteId = Number(id);
    if (!Number.isInteger(noteId) || noteId <= 0) {
      return NextResponse.json({ error: "Invalid note id" }, { status: 400 });
    }

    const body = await req.json();
    const data = UpdateNoteSchema.parse(body);

    await db
      .update(notes)
      .set({ content: data.content.trim() })
      .where(eq(notes.id, noteId));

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
    const noteId = Number(id);
    if (!Number.isInteger(noteId) || noteId <= 0) {
      return NextResponse.json({ error: "Invalid note id" }, { status: 400 });
    }

    await db.delete(notes).where(eq(notes.id, noteId));
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Delete failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
