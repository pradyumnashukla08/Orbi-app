import path from 'node:path';
import { env } from '../../config/env.js';
import { filesDir } from '../../config/uploads.js';
import type { FileDocument } from '../file/file.interface.js';
import { File } from '../file/file.model.js';
import { getAiProvider } from './ai.provider.js';

const STALE_PROCESSING_MS = 5 * 60 * 1000;

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message.slice(0, 500) : 'Processing failed';

const processClaimedFile = async (file: FileDocument): Promise<void> => {
  const provider = getAiProvider();
  const filePath = path.join(filesDir, file.filename);

  try {
    const extraction = await provider.extract({
      title: file.title,
      collection: file.collection,
      mimeType: file.mimeType,
      filePath,
      size: file.size,
    });

    const embedding = provider.canEmbed ? await provider.embed(extraction.text) : null;

    const update: Record<string, unknown> = {
      processingStatus: 'ready',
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
  } catch (error: unknown) {
    console.error('[processing] File processing failed:', error);
    await File.updateOne(
      { _id: file._id },
      { $set: { processingStatus: 'failed', processingError: describeError(error) } },
    );
  }
};

export const processFileById = async (id: string): Promise<void> => {
  const file = await File.findOneAndUpdate(
    { _id: id, processingStatus: 'pending' },
    { $set: { processingStatus: 'processing', processingError: null } },
    { new: true },
  );

  if (!file) return;
  await processClaimedFile(file);
};

export const enqueueFileProcessing = (id: string): void => {
  void processFileById(id).catch((error: unknown) => {
    console.error('[processing] Enqueued processing failed:', error);
  });
};

export const runProcessingBatch = async (): Promise<number> => {
  const staleBefore = new Date(Date.now() - STALE_PROCESSING_MS);
  await File.updateMany(
    { processingStatus: 'processing', updatedAt: { $lt: staleBefore } },
    { $set: { processingStatus: 'pending' } },
  );

  let processed = 0;
  for (let index = 0; index < env.PROCESSING_BATCH_SIZE; index += 1) {
    const file = await File.findOneAndUpdate(
      { processingStatus: 'pending' },
      { $set: { processingStatus: 'processing', processingError: null } },
      { new: true, sort: { createdAt: 1 } },
    );

    if (!file) break;

    await processClaimedFile(file);
    processed += 1;
  }

  return processed;
};
