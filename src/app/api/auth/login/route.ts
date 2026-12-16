import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { verifyPassword } from "@/lib/auth/password";
import {
  createSessionToken,
  getAuthConfig,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";

export async function POST(req: Request) {
  const auth = getAuthConfig();
  if (!auth.enabled) {
    return NextResponse.json({ ok: true });
  }

  try {
    const body = await req.json();
    const username = String(body.username ?? "").trim();
    const password = String(body.password ?? "");

    let authenticated = false;

    // 1. Check primary admin from env
    if (username === auth.username && password === auth.password) {
      authenticated = true;
    } else if (username && password) {
      // 2. Check multi-user table in MySQL
      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.username, username));
      if (user && verifyPassword(password, user.passwordHash)) {
        authenticated = true;
      }
    }

    if (!authenticated) {
      return NextResponse.json(
        { error: "Invalid username or password" },
        { status: 401 }
      );
    }

    const token = await createSessionToken(username, auth.secret);
    const res = NextResponse.json({ ok: true, username });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
