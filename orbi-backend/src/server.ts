import type { Server } from "node:http";
import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { startProcessingWorker, stopProcessingWorker } from "./modules/processing/processing.worker.js";
import { closeRedis } from "./queue/redis.js";
import { isBullWorkerRunning, startBullWorker, stopBullWorker } from "./queue/bullmq.worker.js";
import { flushQueuedJobs } from "./queue/publisher.js";
import { isQueueReady } from "./queue/bullmq.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;
const WORKER_RETRY_MS = 10_000;

type EmbeddedWorkerState = {
  started: boolean;
  shuttingDown: boolean;
  warnedMissingRedis: boolean;
  checking: boolean;
  retryTimer?: NodeJS.Timeout;
};

const globalState = globalThis as typeof globalThis & {
  __orbiEmbeddedWorkerState?: EmbeddedWorkerState;
  __orbiShutdownHandlersRegistered?: boolean;
};

const embeddedWorkerState: EmbeddedWorkerState = globalState.__orbiEmbeddedWorkerState ?? {
  started: false,
  shuttingDown: false,
  warnedMissingRedis: false,
  checking: false,
};
globalState.__orbiEmbeddedWorkerState = embeddedWorkerState;

const startEmbeddedWorker = (): void => {
  if (embeddedWorkerState.started) return;
  embeddedWorkerState.started = true;

  if (env.WORKER_ENABLED !== "true") {
    console.log("[WORKER] Disabled by WORKER_ENABLED=false; run `npm run worker` separately if needed.");
    return;
  }

  const ensureWorker = async (): Promise<void> => {
    if (embeddedWorkerState.shuttingDown || embeddedWorkerState.checking) return;
    embeddedWorkerState.checking = true;

    try {
      if (!env.REDIS_URL?.trim()) {
        if (!embeddedWorkerState.warnedMissingRedis) {
          console.warn("[WORKER] REDIS_URL missing, running in fallback poller mode. Jobs stay QUEUED in DB until Redis is available.");
          embeddedWorkerState.warnedMissingRedis = true;
        }
        startProcessingWorker();
        return;
      }

      const ready = await isQueueReady().catch(() => false);
      if (ready) {
        stopProcessingWorker();
        const started = await startBullWorker().catch((error: unknown) => {
          console.error("[WORKER] BullMQ worker start failed; fallback poller remains active:", error);
          return false;
        });
        if (embeddedWorkerState.shuttingDown) return;
        if (started && isBullWorkerRunning()) {
          stopProcessingWorker();
          await flushQueuedJobs().catch((error: unknown) => {
            console.error("[queue] Failed to flush queued jobs:", error);
          });
          return;
        }
      }

      if (!embeddedWorkerState.shuttingDown) {
        startProcessingWorker();
      }
    } finally {
      embeddedWorkerState.checking = false;
    }
  };

  void ensureWorker();
  embeddedWorkerState.retryTimer = setInterval(() => void ensureWorker(), WORKER_RETRY_MS);
  embeddedWorkerState.retryTimer.unref();
};

const registerShutdownHandlers = (server: Server): void => {
  if (globalState.__orbiShutdownHandlersRegistered) return;
  globalState.__orbiShutdownHandlersRegistered = true;

  let shuttingDown = false;

  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    embeddedWorkerState.shuttingDown = true;

    if (embeddedWorkerState.retryTimer) {
      clearInterval(embeddedWorkerState.retryTimer);
      embeddedWorkerState.retryTimer = undefined;
    }

    console.log(`[API] ${signal} received, shutting down gracefully...`);

    const forceExit = setTimeout(() => {
      console.error("[API] Shutdown timed out, forcing exit");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExit.unref();

    const closeResources = async (): Promise<void> => {
      await stopBullWorker();
      stopProcessingWorker();
      await closeRedis();
    };

    void closeResources()
      .catch((error: unknown) => {
        console.error("[API] Error while closing workers:", error);
      })
      .finally(() => {
        server.close(() => {
          void disconnectDatabase()
            .then(() => {
              console.log("[API] Closed remaining connections");
              process.exit(0);
            })
            .catch((error: unknown) => {
              console.error("[API] Error during shutdown:", error);
              process.exit(1);
            });
        });
      });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
};

const startServer = async (): Promise<void> => {
  await connectDatabase();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[API] Server started on port ${env.PORT}`);
    console.log(`[API] Health check: http://localhost:${env.PORT}/api/v1/health`);
  });

  registerShutdownHandlers(server);
  startEmbeddedWorker();
};

process.on("unhandledRejection", (reason) => {
  console.error("[process] Unhandled rejection:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("[process] Uncaught exception:", error);
  process.exit(1);
});

startServer().catch((error: unknown) => {
  console.error("[API] Failed to start:", error);
  process.exit(1);
});
