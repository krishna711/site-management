import { NextResponse } from "next/server";
import { z } from "zod";
import { scanAndAuditPage } from "@/lib/services/scan-page";

const BatchScanSchema = z.object({
  urls: z.array(z.string().url()).min(1).max(10),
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
    const { urls } = BatchScanSchema.parse(body);

    const results: {
      url: string;
      ok: boolean;
      tasksCreated?: number;
      source?: string;
      error?: string;
    }[] = [];

    // Process 2 URLs at a time to avoid overwhelming WordPress or AI rate limits
    const concurrency = 2;
    for (let i = 0; i < urls.length; i += concurrency) {
      const chunk = urls.slice(i, i + concurrency);
      const chunkResults = await Promise.all(
        chunk.map(async (url) => {
          try {
            const res = await scanAndAuditPage(projectId, url);
            return {
              url,
              ok: true,
              tasksCreated: res.tasksCreated,
              source: res.source,
            };
          } catch (err) {
            return {
              url,
              ok: false,
              error: err instanceof Error ? err.message : "Scan failed",
            };
          }
        })
      );
      results.push(...chunkResults);
    }

    const succeeded = results.filter((r) => r.ok).length;
    const tasksCreated = results.reduce(
      (sum, r) => sum + (r.tasksCreated ?? 0),
      0
    );

    return NextResponse.json({
      processed: results.length,
      succeeded,
      failed: results.length - succeeded,
      tasksCreated,
      results,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Batch scan failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
