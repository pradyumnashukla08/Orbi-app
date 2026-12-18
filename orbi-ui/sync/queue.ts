import { useUserStore } from "../stores/user/useUserStore";
import type { CaptureType } from "../stores/user/useUserStore";
import { persistToLocal } from "./localMedia";
import { syncOutbox } from "./upload";

const makeId = (): string =>
  `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export type QueueMediaInput = {
  title: string;
  collection: string;
  type: CaptureType;
  mimeType: string;
  sourceUri: string;
  fileName?: string;
  size?: number;
  snippet?: string;
  tags?: string[];
};

export const queueMediaCapture = async (input: QueueMediaInput): Promise<string> => {
  const persisted = await persistToLocal(input.sourceUri, input.fileName);
  const clientId = makeId();
  const store = useUserStore.getState();

  const itemId = store.addItem({
    title: input.title,
    type: input.type,
    snippet:
      input.snippet ??
      (input.fileName
        ? `${input.fileName} • queued for upload`
        : `Queued for upload to ${input.collection}`),
    collection: input.collection,
    tags: input.tags ?? ["smart-capture", input.type],
    localUri: persisted.uri,
    mimeType: input.mimeType,
    uploadStatus: "pending",
  });

  store.enqueueUpload({
    localId: clientId,
    clientId,
    itemId,
    title: input.title,
    collection: input.collection,
    type: input.type,
    mimeType: input.mimeType,
    localUri: persisted.uri,
    fileName: input.fileName,
    size: persisted.size || input.size || 0,
    status: "pending",
    attempts: 0,
    createdAt: new Date().toISOString(),
  });

  void syncOutbox([clientId]);
  return itemId;
};
