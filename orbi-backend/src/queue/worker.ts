import type { ConsumeMessage, Channel } from "amqplib";
import { env } from "../config/env.js";
import { getRabbitChannel, getReadyRabbitChannel, isRabbitChannelReady, rabbitConfig } from "./rabbitmq.js";
import { redisSetNx } from "./redis.js";

const parseRetryDelays = (): number[] => {
  const raw = process.env.QUEUE_RETRY_DELAYS_MS || "5000,30000,120000";
  const parsed = raw
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  return parsed.length > 0 ? parsed : [5000, 30000, 120000];
};
import { processFileById } from "../modules/processing/processing.service.js";
import { Job } from "../modules/jobs/job.model.js";
import type { CaptureJobMessage } from "../modules/jobs/job.service.js";

type QueueWorkerState = {
  started: boolean;
  starting: boolean;
  stopping: boolean;
  consumerTag?: string;
};

const globalState = globalThis as typeof globalThis & { __orbiQueueWorkerState?: QueueWorkerState };
const state: QueueWorkerState = globalState.__orbiQueueWorkerState ?? {
  started: false,
  starting: false,
  stopping: false,
};
globalState.__orbiQueueWorkerState = state;

const parseMessage = (msg: ConsumeMessage): CaptureJobMessage | null => {
  try { return JSON.parse(msg.content.toString("utf8")); } catch { return null; }
};

const delayPublish = async (routingKey: string, payload: CaptureJobMessage, delayMs: number) => {
  const ch = await getRabbitChannel();
  if (!ch) return false;
  const q = `delay.${delayMs}.${routingKey}`;
  await ch.assertQueue(q, {
    durable: true,
    deadLetterExchange: rabbitConfig.exchange,
    deadLetterRoutingKey: routingKey,
    messageTtl: delayMs,
    expires: delayMs * 2 + 60000,
  });
  ch.sendToQueue(q, Buffer.from(JSON.stringify(payload)), { contentType: "application/json", persistent: true });
  await ch.waitForConfirms();
  return true;
};

export const isQueueWorkerRunning = (): boolean => state.started && isRabbitChannelReady();

export async function startQueueWorker(): Promise<boolean> {
  if (state.started && isRabbitChannelReady()) return true;
  if (state.starting) return false;

  state.starting = true;
  state.stopping = false;

  try {
    const ch = await getRabbitChannel();
    if (!ch || state.stopping) return false;
    if (state.started && isRabbitChannelReady()) return true;

    const { consumerTag } = await ch.consume(rabbitConfig.queue, async (msg: ConsumeMessage | null) => {
      if (!msg || state.stopping) return;
      try {
        await handleMessage(msg, ch);
      } catch (err) {
        console.error("[rabbitmq] consumer handler error:", err);
        if (!state.stopping) {
          try { ch.nack(msg, false, false); } catch { void 0; }
        }
      }
    }, { noAck: false });

    state.consumerTag = consumerTag;
    state.started = true;
    console.log("[WORKER] Worker started, connected to RabbitMQ.");
    return true;
  } finally {
    state.starting = false;
  }
}

const handleMessage = async (msg: ConsumeMessage, channel: Channel): Promise<void> => {
  const payload = parseMessage(msg);
  const ack = (): void => {
    if (!state.stopping) channel.ack(msg);
  };
  const nackToDlq = (): void => {
    if (!state.stopping) channel.nack(msg, false, false);
  };

  if (!payload?.jobId || !payload?.fileId) {
    console.error("[worker] bad message, sending to DLQ");
    nackToDlq();
    return;
  }

  const lock = await redisSetNx(`orbi:job:lock:${payload.jobId}`, 30 * 60, "1");
  if (lock === false) {
    console.warn(`[worker] duplicate jobId=${payload.jobId} skipped`);
    ack();
    return;
  }

  console.log(`[worker] received jobId=${payload.jobId} type=${payload.type} fileId=${payload.fileId} attempt=${payload.retryCount ?? 0}`);
  await Job.updateOne({ jobId: payload.jobId }, { $set: { status: "PROCESSING" } }).catch(() => undefined);

  try {
    await processFileById(payload.fileId);
    const { File } = await import("../modules/file/file.model.js");
    const file = await File.findById(payload.fileId).select("processingStatus processingError");
    if (file?.processingStatus === "failed") throw new Error(file.processingError || "Processing failed");
    await Job.updateOne({ jobId: payload.jobId }, { $set: { status: "DONE", resultId: payload.fileId, error: null } }).catch(() => undefined);
    ack();
    if (!state.stopping) console.log(`[worker] acked jobId=${payload.jobId}`);
  } catch (err) {
    const retryCount = (payload.retryCount ?? 0) + 1;
    const delays = parseRetryDelays();
    const max = env.QUEUE_RETRY_MAX;
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`[worker] job failed jobId=${payload.jobId} attempt=${retryCount}/${max}: ${errMsg}`);

    if (retryCount <= max) {
      const delay = delays[Math.min(retryCount - 1, delays.length - 1)] ?? 5000;
      const nextPayload: CaptureJobMessage = { ...payload, retryCount };
      await Job.updateOne({ jobId: payload.jobId }, { $set: { status: "QUEUED", error: errMsg }, $inc: { attempts: 1 } }).catch(() => undefined);
      await delayPublish(payload.type, nextPayload, delay);
      ack();
      if (!state.stopping) console.log(`[worker] requeued jobId=${payload.jobId} in ${delay}ms`);
    } else {
      await Job.updateOne({ jobId: payload.jobId }, { $set: { status: "FAILED", error: errMsg }, $inc: { attempts: 1 } }).catch(() => undefined);
      nackToDlq();
      if (!state.stopping) console.log(`[worker] sent to DLQ jobId=${payload.jobId}`);
    }
  }
};

export async function stopQueueWorker(): Promise<void> {
  state.stopping = true;
  const ch = getReadyRabbitChannel();
  if (ch && state.consumerTag) {
    try { await ch.cancel(state.consumerTag); } catch { void 0; }
  }
  state.consumerTag = undefined;
  state.started = false;
  state.starting = false;
}
