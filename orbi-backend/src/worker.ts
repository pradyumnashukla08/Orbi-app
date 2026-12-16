import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { startBullWorker, stopBullWorker } from "./queue/bullmq.worker.js";
import { closeRedis } from "./queue/redis.js";
import { startProcessingWorker, stopProcessingWorker } from "./modules/processing/processing.worker.js";
import { flushQueuedJobs } from "./queue/publisher.js";

const start = async () => {
  await connectDatabase();
  console.log("[WORKER] Starting standalone worker...");
  const started = await startBullWorker();
  if (started) {
    stopProcessingWorker();
    await flushQueuedJobs().catch(() => undefined);
  } else {
    console.warn("[WORKER] Redis/BullMQ unavailable, running in fallback poller mode.");
    startProcessingWorker();
  }

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[WORKER] ${signal} received, shutting down...`);
    await stopBullWorker();
    stopProcessingWorker();
    await closeRedis();
    await disconnectDatabase();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
};

start().catch((err) => {
  console.error("[WORKER] failed to start", err);
  process.exit(1);
});
