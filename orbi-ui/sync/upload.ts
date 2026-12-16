import { isAxiosError } from "axios";
import { Platform } from "react-native";
import api from "../config/api";
import clientCatchError from "../config/clientCatchError";
import { useUserStore } from "../stores/user/useUserStore";
import type { JobStatus, PendingUpload } from "../stores/user/useUserStore";
import { startJobPolling } from "./jobPolling";

const MAX_UPLOAD_ATTEMPTS = 5;
const UPLOAD_TIMEOUT_MS = 120000;
const JOB_STATUSES: JobStatus[] = ["QUEUED", "PROCESSING", "DONE", "FAILED", "TIMEOUT"];

type UploadResponse = {
  data?: {
    id?: string;
    jobId?: string;
    status?: string;
    file?: { id?: string };
  };
};

type UploadResult = {
  remoteId?: string;
  jobId?: string;
  jobStatus?: JobStatus;
};

const toJobStatus = (value: unknown): JobStatus =>
  typeof value === "string" && JOB_STATUSES.includes(value as JobStatus)
    ? (value as JobStatus)
    : "QUEUED";

const isNetworkLikeError = (error: unknown): boolean => {
  if (!isAxiosError(error)) return false;
  if (!error.response) return true;
  return (error.response.status ?? 0) >= 500;
};

const formatValidationDetails = (details: unknown): string | undefined => {
  if (!Array.isArray(details)) return undefined;
  const parts = details
    .map((detail) => {
      if (!detail || typeof detail !== "object") return undefined;
      const record = detail as { field?: unknown; message?: unknown };
      const field = typeof record.field === "string" ? record.field : undefined;
      const message = typeof record.message === "string" ? record.message : undefined;
      if (!message) return undefined;
      return field ? `${field}: ${message}` : message;
    })
    .filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.slice(0, 4).join("; ") : undefined;
};

const uploadErrorMessage = (error: unknown): string => {
  if (isAxiosError(error)) {
    if (error.response?.status === 401) return "Session expired. Please sign in again.";
    const data = error.response?.data as { message?: string; error?: string; details?: unknown } | undefined;
    const base =
      (typeof data?.message === "string" && data.message) ||
      (typeof data?.error === "string" && data.error) ||
      undefined;
    const details = formatValidationDetails(data?.details);
    if (error.response?.status === 422) {
      return details ? `Validation failed: ${details}` : base ?? "Validation failed";
    }
    if (details) return `${base ?? "Upload failed"}: ${details}`;
    if (base) return base;
    if (error.code === "ECONNABORTED") return "Upload timed out. Check EXPO_PUBLIC_API_URL and backend.";
    if (!error.response) {
      return `Cannot reach ${error.config?.baseURL ?? "backend server"}. Check EXPO_PUBLIC_API_URL.`;
    }
    if (typeof error.response?.status === "number") {
      return `Upload failed (${error.response.status})`;
    }
  }
  return error instanceof Error ? error.message : "Upload failed";
};

const buildFormData = async (upload: PendingUpload): Promise<FormData> => {
  const form = new FormData();
  const fileName = upload.fileName ?? `upload-${upload.clientId}`;

  form.append("title", upload.title.trim().slice(0, 120) || "Untitled capture");
  form.append("collection", upload.collection.trim().slice(0, 80) || "Unsorted");
  if (upload.clientId) form.append("clientId", upload.clientId);
  if (upload.mimeType) form.append("mimeType", upload.mimeType);

  if (Platform.OS === "web") {
    const response = await fetch(upload.localUri);
    const blob = await response.blob();
    form.append("file", blob, fileName);
  } else {
    form.append("file", {
      uri: upload.localUri,
      name: fileName,
      type: upload.mimeType || "application/octet-stream",
    } as unknown as Blob);
  }

  return form;
};

const uploadOne = async (upload: PendingUpload): Promise<UploadResult> => {
  const token = useUserStore.getState().accessToken;
  if (!token) throw new Error("Please sign in to upload media.");

  console.log("[upload] Upload started for file:", {
    fileName: upload.fileName ?? upload.clientId,
    mimeType: upload.mimeType,
    collection: upload.collection,
    title: upload.title,
  });
  const form = await buildFormData(upload);
  const response = await api.post<UploadResponse>("/files", form, {
    timeout: UPLOAD_TIMEOUT_MS,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
    transformRequest: (data, headers) => {
      if (Platform.OS !== "web") {
        delete headers["Content-Type"];
        delete headers["content-type"];
      }
      return data;
    },
  });

  const data = response.data?.data;
  return {
    remoteId: data?.file?.id ?? data?.id,
    jobId: data?.jobId,
    jobStatus: toJobStatus(data?.status),
  };
};

const retryTargets = new Set<string>();
let syncing = false;

const isRetryable = (upload: PendingUpload): boolean =>
  upload.attempts < MAX_UPLOAD_ATTEMPTS &&
  (upload.status === "pending" || upload.status === "failed" || upload.status === "uploading");

const markFailed = (localId: string, attempts: number, message: string): void => {
  useUserStore.getState().updateUpload(localId, {
    status: "failed",
    attempts: attempts + 1,
    lastError: message,
  });
};

export const syncOutbox = async (localIds?: string[]): Promise<void> => {
  if (localIds?.length) {
    for (const localId of localIds) retryTargets.add(localId);
  }
  if (syncing) return;

  syncing = true;
  try {
    while (true) {
      const state = useUserStore.getState();
      if (!state.hasHydrated) return;

      const targets = new Set(retryTargets);
      retryTargets.clear();

      const pending = state.outbox.filter(
        (upload) =>
          isRetryable(upload) && (targets.size === 0 || targets.has(upload.localId)),
      );
      if (pending.length === 0) break;

      if (!state.accessToken) {
        console.error("[upload] Upload failed: missing access token");
        for (const upload of pending) {
          markFailed(upload.localId, upload.attempts, "Please sign in to upload media.");
        }
        break;
      }

      for (const queued of pending) {
        const current = useUserStore
          .getState()
          .outbox.find((entry) => entry.localId === queued.localId);

        if (!current || current.status === "uploaded") continue;

        useUserStore
          .getState()
          .updateUpload(current.localId, { status: "uploading", lastError: undefined });

        try {
          const result = await uploadOne(current);
          console.log("[upload] Upload success jobId:", result.jobId ?? "none");
          useUserStore.getState().updateUpload(current.localId, {
            status: "uploaded",
            remoteId: result.remoteId,
            jobId: result.jobId,
            jobStatus: result.jobStatus,
            attempts: current.attempts + 1,
          });
          useUserStore.getState().removeUpload(current.localId);
          if (result.jobId) startJobPolling(result.jobId);
        } catch (error: unknown) {
          const message = uploadErrorMessage(error);
          const status = isAxiosError(error) ? error.response?.status : undefined;
          const responseBody = isAxiosError(error) ? error.response?.data : undefined;
          if (status === 422) {
            console.error("[upload] 422 details:", responseBody);
          } else {
            console.error("[upload] Upload failed:", message, responseBody ?? error);
          }
          const nextAttempts = status === 422 ? MAX_UPLOAD_ATTEMPTS : current.attempts + 1;
          markFailed(current.localId, nextAttempts, message);
          clientCatchError(error);
        }
      }

      if (retryTargets.size === 0) break;
    }
  } finally {
    syncing = false;
    if (retryTargets.size > 0) void syncOutbox();
  }
};

export const retryUpload = async (localId: string): Promise<void> => {
  const upload = useUserStore.getState().outbox.find((entry) => entry.localId === localId);
  if (!upload) return;

  useUserStore.getState().updateUpload(localId, {
    status: "pending",
    attempts: 0,
    lastError: undefined,
  });
  await syncOutbox([localId]);
};
