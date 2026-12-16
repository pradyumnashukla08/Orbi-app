import { Queue, Worker, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";
import { env } from "../config/env.js";

export const EXTRACT_QUEUE_NAME = "orbi-extract";

export type CaptureJobMessage = {
  jobId: string;
  userId: string;
  type: "image.uploaded" | "note.created" | "event.created";
  fileId?: string;
  filePath?: string;
  fileUrl?: string;
  mimeType?: string;
  originalName?: string;
  collection?: string;
  title?: string;
  createdAt: string;
  retryCount?: number;
};

type QueueState = {
  connection?: Redis;
  queueConnection?: Redis;
  workerConnection?: Redis;
  queue?: Queue<CaptureJobMessage>;
  warnedMissing: boolean;
};

const globalState = globalThis as typeof globalThis & { __orbiBullState?: QueueState };
const state: QueueState = globalState.__orbiBullState ?? { warnedMissing: false };
globalState.__orbiBullState = state;

const hasRedis = (): boolean => Boolean(env.REDIS_URL?.trim());

const baseConnectionOptions = () => ({
  maxRetriesPerRequest: null as null,
  enableReadyCheck: false,
});

const warnMissingRedis = (): void => {
  if (!state.warnedMissing) {
    console.warn("[queue] REDIS_URL missing; BullMQ disabled. Jobs will stay QUEUED in DB until Redis is available.");
    state.warnedMissing = true;
  }
};

export const createBullConnection = (): Redis | null => {
  if (!hasRedis()) {
    warnMissingRedis();
    return null;
  }
  const connection = new Redis(env.REDIS_URL!, baseConnectionOptions());
  connection.on("error", (error: Error) => {
    console.error("[queue] Redis/BullMQ connection error:", error.message);
  });
  return connection;
};

export const getBullConnection = (): Redis | null => {
  if (!hasRedis()) {
    warnMissingRedis();
    return null;
  }
  if (state.connection) return state.connection;
  const connection = createBullConnection();
  if (!connection) return null;
  state.connection = connection;
  state.connection.on("connect", () => {
    console.log("[queue] Redis connected for BullMQ.");
  });
  return state.connection;
};

export const getExtractQueue = (): Queue<CaptureJobMessage> | null => {
  const connection = getBullConnection();
  if (!connection) return null;
  if (state.queue) return state.queue;
  state.queueConnection = state.queueConnection ?? createBullConnection() ?? undefined;
  if (!state.queueConnection) return null;
  state.queue = new Queue<CaptureJobMessage>(env.QUEUE_NAME || EXTRACT_QUEUE_NAME, {
    connection: state.queueConnection,
    defaultJobOptions: {
      attempts: env.QUEUE_RETRY_MAX,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    },
  });
  return state.queue;
};

export const isQueueReady = async (): Promise<boolean> => {
  const connection = getBullConnection();
  if (!connection) return false;
  try {
    if (connection.status === "wait") await connection.connect();
    await connection.ping();
    return true;
  } catch {
    return false;
  }
};

export const enqueueExtractJob = async (payload: CaptureJobMessage): Promise<boolean> => {
  const queue = getExtractQueue();
  if (!queue) return false;
  const ready = await isQueueReady();
  if (!ready) return false;
  const options: JobsOptions = { jobId: payload.jobId };
  await queue.add(payload.type, payload, options);
  console.log(`[queue] enqueued jobId=${payload.jobId} type=${payload.type}`);
  return true;
};

export const createExtractWorker = (
  processor: (data: CaptureJobMessage) => Promise<void>,
): Worker<CaptureJobMessage> | null => {
  const connection = getBullConnection();
  if (!connection) return null;
  state.workerConnection = state.workerConnection ?? createBullConnection() ?? undefined;
  if (!state.workerConnection) return null;
  return new Worker<CaptureJobMessage>(env.QUEUE_NAME || EXTRACT_QUEUE_NAME, async (job) => processor(job.data), {
    connection: state.workerConnection,
    concurrency: env.QUEUE_CONCURRENCY,
  });
};

export const closeBullQueue = async (): Promise<void> => {
  try { await state.queue?.close(); } catch { void 0; }
  try { await state.queueConnection?.quit(); } catch { void 0; }
  state.queue = undefined;
  state.queueConnection = undefined;
};

export const closeBullWorkerConnection = async (): Promise<void> => {
  try { await state.workerConnection?.quit(); } catch { void 0; }
  state.workerConnection = undefined;
};

export const closeBullConnection = async (): Promise<void> => {
  await closeBullQueue();
  await closeBullWorkerConnection();
  try { await state.connection?.quit(); } catch { void 0; }
  state.connection = undefined;
};
