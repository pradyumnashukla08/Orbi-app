import { Job } from "../modules/jobs/job.model.js";
import { enqueueExtractJob, type CaptureJobMessage } from "./bullmq.js";

export async function publishCaptureJob(message: CaptureJobMessage): Promise<boolean> {
  const ok = await enqueueExtractJob({ ...message, retryCount: message.retryCount ?? 0 }).catch((error: unknown) => {
    console.error("[queue] enqueue failed, job stays QUEUED for recovery:", error);
    return false;
  });
  if (!ok) {
    console.warn(`[queue] BullMQ/Redis unavailable; job ${message.jobId} left QUEUED in DB.`);
  }
  return ok;
}

export async function flushQueuedJobs(limit = 20): Promise<number> {
  const jobs = await Job.find({ status: "QUEUED" }).sort({ createdAt: 1 }).limit(limit).lean();
  let enqueued = 0;
  for (const job of jobs) {
    const payload = (job.payload ?? {}) as CaptureJobMessage;
    if (!payload.jobId || !payload.fileId) continue;
    const ok = await enqueueExtractJob(payload).catch(() => false);
    if (ok) enqueued += 1;
  }
  if (enqueued > 0) {
    console.log(`[queue] flushed ${enqueued} queued job(s) to BullMQ`);
  }
  return enqueued;
}
