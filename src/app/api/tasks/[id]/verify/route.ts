import { NextResponse } from "next/server";
import { verifyTaskLive } from "@/lib/verifier/verify-task";
import { getCurrentUsernameFromRequest } from "@/lib/auth/session";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const taskId = Number(id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return NextResponse.json({ error: "Invalid task id" }, { status: 400 });
    }

    const verifiedBy = await getCurrentUsernameFromRequest(req);
    const result = await verifyTaskLive(taskId, verifiedBy);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Verification failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
