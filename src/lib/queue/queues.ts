import { Queue } from "bullmq";
import IORedis from "ioredis";

const globalForRedis = globalThis as unknown as {
  redisConn?: IORedis;
};

export function getRedisConnection(): IORedis {
  if (!globalForRedis.redisConn) {
    globalForRedis.redisConn = new IORedis(
      process.env.REDIS_URL || "redis://localhost:6379",
      { maxRetriesPerRequest: null }
    );
  }
  return globalForRedis.redisConn;
}

export interface ScanJobData {
  projectId: number;
  url: string;
}

export interface VerifyJobData {
  taskId: number;
}

export function getScanQueue() {
  return new Queue<ScanJobData>("scan-audit", {
    connection: getRedisConnection(),
  });
}

export function getVerifyQueue() {
  return new Queue<VerifyJobData>("verify-task", {
    connection: getRedisConnection(),
  });
}
