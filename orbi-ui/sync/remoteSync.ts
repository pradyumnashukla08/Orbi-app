import api from "../config/api";
import { useUserStore } from "../stores/user/useUserStore";
import type { CaptureType, JobStatus } from "../stores/user/useUserStore";
import type { SavedFile, SavedFilesResponse } from "../types/file";
import { startJobPolling } from "./jobPolling";

const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const encodeUtf8ToBase64 = (input: string): string => {
  const bytes = new TextEncoder().encode(input);
  let output = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1] ?? 0;
    const b2 = bytes[i + 2] ?? 0;
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;

    output += BASE64_ALPHABET[b0 >> 2] ?? "";
    output += BASE64_ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)] ?? "";
    output += hasB1
      ? (BASE64_ALPHABET[((b1 & 0x0f) << 2) | (b2 >> 6)] ?? "")
      : "=";
    output += hasB2 ? (BASE64_ALPHABET[b2 & 0x3f] ?? "") : "=";
  }
  return output;
};

let syncingRemote = false;

export const syncRemoteMemories = async (): Promise<SavedFile[] | null> => {
  const state = useUserStore.getState();
  if (!state.hasHydrated || !state.accessToken || syncingRemote) {
    return null;
  }

  syncingRemote = true;
  try {
    const response = await api.get<SavedFilesResponse>("/files", {
      headers: { Authorization: `Bearer ${state.accessToken}` },
    });
    const files = response.data.data.files;
    // Restore the original text on a fresh device. AI summaries can truncate a URL.
    const local = new Set(state.items.filter(item => item.originalText).map(item => item.remoteId));
    const missing = files.filter(file => file.mimeType === "text/plain" &&
      file.clientId?.match(/^(link|txt)-/) && !local.has(file.id) && file.size <= 128 * 1024);
    for (let offset = 0; offset < missing.length; offset += 4) {
      if (useUserStore.getState().accountEmail !== state.accountEmail) return null;
      await Promise.all(missing.slice(offset, offset + 4).map(async file => {
        try {
          const ticket = new URL(file.url).searchParams.get("ticket");
          if (!ticket) return;
          const result = await api.get<string>("/files/" + encodeURIComponent(file.id) + "/content", {
            params: { ticket }, responseType: "text", transformResponse: [value => value],
          });
          if (typeof result.data === "string") file.originalText = result.data;
        } catch {
          // Keep the list usable and retry missing text on the next refresh.
        }
      }));
    }
    if (!useUserStore.getState().accessToken || useUserStore.getState().accountEmail !== state.accountEmail) return null;
    useUserStore.getState().syncFromRemoteFiles(files);
    return files;
  } catch {
    return null;
  } finally {
    syncingRemote = false;
  }
};

type CreateTextCaptureInput = {
  title: string;
  collection: string;
  text: string;
  type: CaptureType;
  tags?: string[];
};

export const saveTextMemoryWithSync = async (
  input: CreateTextCaptureInput
): Promise<string> => {
  const store = useUserStore.getState();
  const safeTitle = input.title.trim().slice(0, 120) || "Untitled Note";
  const safeCollection = input.collection.trim().slice(0, 80) || "Ideas";

  const itemId = store.addItem({
    title: safeTitle,
    type: input.type,
    originalText: input.text.trim(),
    snippet: input.text.trim() || `Saved in ${safeCollection}`,
    collection: safeCollection,
    tags: input.tags ?? [input.type],
    mimeType: "text/plain",
    uploadStatus: store.accessToken ? "uploading" : "pending",
  });

  if (!store.accessToken) {
    return itemId;
  }

  try {
    const clientId = (input.type === "link" ? "link-" : "txt-") + `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
    const bodyText = input.text.trim() || safeTitle;
    const dataUrl = `data:text/plain;base64,${encodeUtf8ToBase64(bodyText)}`;

    const response = await api.post<{
      data?: {
        id?: string;
        jobId?: string;
        status?: string;
        file?: SavedFile;
      };
    }>(
      "/files",
      {
        title: safeTitle,
        collection: safeCollection,
        clientId,
        mimeType: "text/plain",
        dataUrl,
      },
      {
        headers: { Authorization: `Bearer ${store.accessToken}` },
      }
    );

    const payload = response.data.data;
    const remoteFile = payload?.file;
    const remoteId = remoteFile?.id ?? payload?.id;
    const jobId = payload?.jobId;
    const status = (payload?.status as JobStatus | undefined) ?? "QUEUED";

    useUserStore.setState((prev) => ({
      items: prev.items.map((it) =>
        it.id === itemId
          ? {
              ...it,
              remoteId: remoteId ?? it.remoteId,
              mediaUrl: remoteFile?.url ?? it.mediaUrl,
              uploadStatus: "uploaded",
              jobId: jobId ?? it.jobId,
              jobStatus: status,
            }
          : it
      ),
    }));

    if (jobId) {
      startJobPolling(jobId);
    }
  } catch {
    useUserStore.setState((prev) => ({
      items: prev.items.map((it) =>
        it.id === itemId ? { ...it, uploadStatus: "failed" } : it
      ),
    }));
  }

  return itemId;
};
