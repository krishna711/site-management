import { Worker } from "bullmq";
import {
  getRedisConnection,
  type ScanJobData,
  type VerifyJobData,
} from "@/lib/queue/queues";
import { scanAndAuditPage } from "@/lib/services/scan-page";
import { verifyTaskLive } from "@/lib/verifier/verify-task";

const connection = getRedisConnection();

const scanWorker = new Worker<ScanJobData>(
  "scan-audit",
  async (job) => {
    console.log(`[scan-audit] Scanning ${job.data.url} (project ${job.data.projectId})`);
    return await scanAndAuditPage(job.data.projectId, job.data.url);
  },
  { connection, concurrency: 3 }
);

const verifyWorker = new Worker<VerifyJobData>(
  "verify-task",
  async (job) => {
    console.log(`[verify-task] Verifying task ${job.data.taskId}`);
    return await verifyTaskLive(job.data.taskId);
  },
  { connection, concurrency: 5 }
);

scanWorker.on("failed", (job, err) => {
  console.error(`[scan-audit] Job ${job?.id} failed:`, err);
});

verifyWorker.on("failed", (job, err) => {
  console.error(`[verify-task] Job ${job?.id} failed:`, err);
});

console.log("SEO Management BullMQ workers started (scan-audit, verify-task)");
