import path from "node:path";
import { env } from "../../config/env.js";
import { filesDir } from "../../config/uploads.js";
import type { FileDocument } from "../file/file.interface.js";
import { File } from "../file/file.model.js";
import { Job } from "../jobs/job.model.js";
import { getAiProvider } from "./ai.provider.js";

const STALE_PROCESSING_MS = 5 * 60 * 1000;

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message.slice(0, 500) : "Processing failed";

const syncJob = async (fileId: string, patch: { status: "PROCESSING" | "DONE" | "FAILED"; error?: string | null; resultId?: string | null; incAttempt?: boolean }) => {
  const update: Record<string, unknown> = { status: patch.status };
  if (patch.error !== undefined) update.error = patch.error;
  if (patch.resultId !== undefined) update.resultId = patch.resultId;
  const ops: { $set: Record<string, unknown>; $inc?: { attempts: number } } = { $set: update };
  if (patch.incAttempt) ops.$inc = { attempts: 1 };
  await Job.updateMany({ fileId, status: { $in: ["QUEUED", "PROCESSING"] } }, ops).catch(() => undefined);
};

const processClaimedFile = async (file: FileDocument): Promise<void> => {
  const provider = getAiProvider();
  const filePath = path.join(filesDir, file.filename);
  await syncJob(file._id.toString(), { status: "PROCESSING", incAttempt: true });

  try {
    const extraction = await provider.extract({
      title: file.title,
      collection: file.collection,
      mimeType: file.mimeType,
      filePath,
      dataUrl: file.dataUrl,
      size: file.size,
    });

    const embedding = provider.canEmbed ? await provider.embed(extraction.text) : null;

    const update: Record<string, unknown> = {
      processingStatus: "ready",
      processingError: null,
      processedAt: new Date(),
      extracted: extraction,
    };

    if (embedding) {
      update.embedding = embedding;
      update.embeddingModel = env.GEMINI_EMBEDDING_MODEL;
      update.embeddingDim = embedding.length;
    }

    await File.updateOne({ _id: file._id }, { $set: update });
    await syncJob(file._id.toString(), { status: "DONE", error: null, resultId: file._id.toString() });
    console.log(`[processing] done fileId=${file._id} job synced`);
  } catch (error: unknown) {
    console.error("[processing] File processing failed:", error);
    const msg = describeError(error);
    await File.updateOne(
      { _id: file._id },
      { $set: { processingStatus: "failed", processingError: msg } },
    );
    await syncJob(file._id.toString(), { status: "FAILED", error: msg, resultId: file._id.toString() });
  }
};

export const processFileById = async (id: string): Promise<void> => {
  const file = await File.findOneAndUpdate(
    { _id: id, processingStatus: { $in: ["pending", "failed"] } },
    { $set: { processingStatus: "processing", processingError: null } },
    { new: true },
  )
    .select("+dataUrl")
    .exec();

  if (!file) return;
  await processClaimedFile(file);
};

export const enqueueFileProcessing = (id: string): void => {
  void processFileById(id).catch((error: unknown) => {
    console.error("[processing] Enqueued processing failed:", error);
  });
};

export const runProcessingBatch = async (): Promise<number> => {
  const staleBefore = new Date(Date.now() - STALE_PROCESSING_MS);
  await File.updateMany(
    { processingStatus: "processing", updatedAt: { $lt: staleBefore } },
    { $set: { processingStatus: "pending" } },
  );

  let processed = 0;
  for (let index = 0; index < env.PROCESSING_BATCH_SIZE; index += 1) {
    const file = await File.findOneAndUpdate(
      { processingStatus: "pending" },
      { $set: { processingStatus: "processing", processingError: null } },
      { new: true, sort: { createdAt: 1 } },
    )
      .select("+dataUrl")
      .exec();

    if (!file) break;

    await processClaimedFile(file);
    processed += 1;
  }

  return processed;
};
