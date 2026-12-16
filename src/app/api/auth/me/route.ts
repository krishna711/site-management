import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getAuthConfig, getCurrentUsernameFromRequest } from "@/lib/auth/session";

export async function GET(req: Request) {
  const auth = getAuthConfig();
  const username = await getCurrentUsernameFromRequest(req);
  let role: "admin" | "member" = username === auth.username ? "admin" : "member";

  if (role !== "admin") {
    const [row] = await db
      .select({ role: users.role })
      .from(users)
      .where(eq(users.username, username));
    if (row?.role === "admin") role = "admin";
  }

  return NextResponse.json({
    username,
    role,
    authEnabled: auth.enabled,
  });
}
