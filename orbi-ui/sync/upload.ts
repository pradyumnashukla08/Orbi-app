import { Platform } from "react-native";
import api from "../config/api";
import { useUserStore } from "../stores/user/useUserStore";
import type { PendingUpload } from "../stores/user/useUserStore";

const MAX_UPLOAD_ATTEMPTS = 5;
const UPLOAD_TIMEOUT_MS = 120000;

type UploadResponse = {
  data?: {
    id?: string;
  };
};

const buildFormData = async (upload: PendingUpload): Promise<FormData> => {
  const form = new FormData();
  const fileName = upload.fileName ?? `upload-${upload.clientId}`;

  form.append("title", upload.title);
  form.append("collection", upload.collection);
  form.append("clientId", upload.clientId);
  form.append("mimeType", upload.mimeType);

  if (Platform.OS === "web") {
    const response = await fetch(upload.localUri);
    const blob = await response.blob();
    form.append("file", blob, fileName);
  } else {
    form.append("file", {
      uri: upload.localUri,
      name: fileName,
      type: upload.mimeType,
    } as unknown as Blob);
  }

  return form;
};

const uploadOne = async (upload: PendingUpload): Promise<string | undefined> => {
  const token = useUserStore.getState().accessToken;
  if (!token) throw new Error("Please sign in to upload media.");

  const form = await buildFormData(upload);
  const response = await api.post<UploadResponse>("/files", form, {
    timeout: UPLOAD_TIMEOUT_MS,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(Platform.OS === "web" ? {} : { "Content-Type": "multipart/form-data" }),
    },
  });

  return response.data?.data?.id;
};

let syncing = false;

export const syncOutbox = async (): Promise<void> => {
  if (syncing) return;

  const snapshot = useUserStore.getState();
  if (!snapshot.accessToken) return;

  const pending = snapshot.outbox.filter(
    (upload) =>
      upload.attempts < MAX_UPLOAD_ATTEMPTS &&
      (upload.status === "pending" ||
        upload.status === "failed" ||
        upload.status === "uploading"),
  );
  if (pending.length === 0) return;

  syncing = true;
  try {
    for (const queued of pending) {
      const current = useUserStore
        .getState()
        .outbox.find((entry) => entry.localId === queued.localId);

      if (!current || current.status === "uploaded") {
        continue;
      }

      useUserStore
        .getState()
        .updateUpload(current.localId, { status: "uploading", lastError: undefined });

      try {
        const remoteId = await uploadOne(current);
        useUserStore.getState().updateUpload(current.localId, {
          status: "uploaded",
          remoteId,
          attempts: current.attempts + 1,
        });
        useUserStore.getState().removeUpload(current.localId);
      } catch (error: unknown) {
        useUserStore.getState().updateUpload(current.localId, {
          status: "failed",
          attempts: current.attempts + 1,
          lastError: error instanceof Error ? error.message : "Upload failed",
        });
      }
    }
  } finally {
    syncing = false;
  }
};
