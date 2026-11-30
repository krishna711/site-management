import { NextResponse } from "next/server";
import { z } from "zod";
import { scanAndAuditPage } from "@/lib/services/scan-page";
import { getScanQueue } from "@/lib/queue/queues";

const ScanRequestSchema = z.object({
  url: z.string().url(),
  mode: z.enum(["sync", "queue"]).default("sync"),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const projectId = Number(id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      return NextResponse.json({ error: "Invalid project id" }, { status: 400 });
    }

    const body = await req.json();
    const { url, mode } = ScanRequestSchema.parse(body);

    if (mode === "queue") {
      const queue = getScanQueue();
      const job = await queue.add("scan-page", { projectId, url });
      return NextResponse.json({ queued: true, jobId: job.id }, { status: 202 });
    }

    const result = await scanAndAuditPage(projectId, url);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Scan failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
