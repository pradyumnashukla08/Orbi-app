import type { Worker } from "bullmq";
import { env } from "../config/env.js";
import { Job } from "../modules/jobs/job.model.js";
import { processFileById } from "../modules/processing/processing.service.js";
import { File } from "../modules/file/file.model.js";
import { closeBullConnection, closeBullQueue, createExtractWorker, isQueueReady, type CaptureJobMessage } from "./bullmq.js";

type BullWorkerState = {
  worker?: Worker<CaptureJobMessage>;
  started: boolean;
  starting: boolean;
  stopping: boolean;
};

const globalState = globalThis as typeof globalThis & { __orbiBullWorkerState?: BullWorkerState };
const state: BullWorkerState = globalState.__orbiBullWorkerState ?? { started: false, starting: false, stopping: false };
globalState.__orbiBullWorkerState = state;

const processCaptureJob = async (payload: CaptureJobMessage): Promise<void> => {
  if (!payload.jobId || !payload.fileId) {
    throw new Error("Invalid capture job payload");
  }

  console.log(`[WORKER] received jobId=${payload.jobId} type=${payload.type} fileId=${payload.fileId}`);
  await Job.updateOne(
    { jobId: payload.jobId },
    { $set: { status: "PROCESSING", error: null }, $inc: { attempts: 1 } },
  ).catch(() => undefined);

  await processFileById(payload.fileId);
  const file = await File.findById(payload.fileId).select("processingStatus processingError");
  if (file?.processingStatus === "failed") {
    throw new Error(file.processingError || "Processing failed");
  }

  await Job.updateOne(
    { jobId: payload.jobId },
    { $set: { status: "DONE", resultId: payload.fileId, error: null } },
  ).catch(() => undefined);
  console.log(`[WORKER] completed jobId=${payload.jobId}`);
};

export const isBullWorkerRunning = (): boolean => state.started && !state.stopping;

export const startBullWorker = async (): Promise<boolean> => {
  if (env.WORKER_ENABLED !== "true") return false;
  if (state.started && state.worker) return true;
  if (state.starting) return false;

  if (!env.REDIS_URL?.trim()) return false;
  const ready = await isQueueReady().catch(() => false);
  if (!ready) return false;

  state.starting = true;
  state.stopping = false;
  try {
    if (state.started && state.worker) return true;
    const worker = createExtractWorker(processCaptureJob);
    if (!worker) return false;

    worker.on("ready", () => {
      console.log("[WORKER] BullMQ worker ready.");
    });
    worker.on("failed", (job, error) => {
      const payload = job?.data;
      const jobId = payload?.jobId;
      const attemptsMade = job?.attemptsMade ?? 0;
      const maxAttempts = job?.opts.attempts ?? 3;
      const errMsg = error.message?.slice(0, 500) || "Processing failed";
      console.error(`[WORKER] job failed jobId=${jobId ?? "unknown"} attempt=${attemptsMade}/${maxAttempts}: ${errMsg}`);
      if (!jobId) return;
      if (attemptsMade >= maxAttempts) {
        void Job.updateOne(
          { jobId },
          { $set: { status: "FAILED", error: errMsg } },
        ).catch(() => undefined);
      } else {
        void Job.updateOne(
          { jobId },
          { $set: { status: "QUEUED", error: errMsg } },
        ).catch(() => undefined);
      }
    });
    worker.on("error", (error) => {
      console.error("[WORKER] BullMQ worker error:", error.message);
    });

    state.worker = worker;
    state.started = true;
    console.log("[WORKER] Worker started, connected to Redis/BullMQ.");
    return true;
  } finally {
    state.starting = false;
  }
};

export const stopBullWorker = async (): Promise<void> => {
  state.stopping = true;
  const worker = state.worker;
  state.worker = undefined;
  state.started = false;
  state.starting = false;
  if (worker) {
    try { await worker.close(); } catch { void 0; }
  }
  await closeBullQueue();
  await closeBullConnection();
};
