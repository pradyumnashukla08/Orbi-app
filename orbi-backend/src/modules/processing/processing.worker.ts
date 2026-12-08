import { env } from '../../config/env.js';
import { runProcessingBatch } from './processing.service.js';

let timer: NodeJS.Timeout | undefined;
let running = false;

const tick = async (): Promise<void> => {
  if (running) return;
  running = true;
  try {
    await runProcessingBatch();
  } catch (error: unknown) {
    console.error('[processing] Worker tick failed:', error);
  } finally {
    running = false;
  }
};

export const startProcessingWorker = (): void => {
  if (env.PROCESSING_WORKER_ENABLED !== 'true' || timer) return;

  console.log(
    `[processing] Worker started (every ${env.PROCESSING_POLL_INTERVAL_MS}ms, batch ${env.PROCESSING_BATCH_SIZE})`,
  );

  timer = setInterval(() => {
    void tick();
  }, env.PROCESSING_POLL_INTERVAL_MS);
  timer.unref();

  void tick();
};

export const stopProcessingWorker = (): void => {
  if (!timer) return;
  clearInterval(timer);
  timer = undefined;
};
