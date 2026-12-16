import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { getAuthConfig, getCurrentUsernameFromRequest } from "@/lib/auth/session";

const CreateUserSchema = z.object({
  username: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-zA-Z0-9._-]+$/, "Use letters, numbers, ., _, or - only"),
  password: z.string().min(4).max(200),
  role: z.enum(["admin", "member"]).default("member"),
});

async function requireAdmin(req: Request): Promise<boolean> {
  const auth = getAuthConfig();
  if (!auth.enabled) return true;
  const current = await getCurrentUsernameFromRequest(req);
  if (current === auth.username) return true;
  const [row] = await db
    .select({ role: users.role })
    .from(users)
    .where(eq(users.username, current));
  return row?.role === "admin";
}

export async function GET() {
  const auth = getAuthConfig();
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(asc(users.username));

  return NextResponse.json({
    primaryAdmin: auth.username,
    users: rows,
  });
}

export async function POST(req: Request) {
  if (!(await requireAdmin(req))) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const data = CreateUserSchema.parse(body);
    const auth = getAuthConfig();

    if (data.username.toLowerCase() === auth.username.toLowerCase()) {
      return NextResponse.json(
        { error: "Cannot duplicate primary admin username" },
        { status: 409 }
      );
    }

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, data.username));
    if (existing) {
      return NextResponse.json(
        { error: `User "${data.username}" already exists` },
        { status: 409 }
      );
    }

    const [inserted] = await db
      .insert(users)
      .values({
        username: data.username,
        passwordHash: hashPassword(data.password),
        role: data.role,
      })
      .$returningId();

    return NextResponse.json({ id: inserted.id }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  if (!(await requireAdmin(req))) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user id" }, { status: 400 });
  }

  await db.delete(users).where(eq(users.id, id));
  return NextResponse.json({ ok: true });
}
