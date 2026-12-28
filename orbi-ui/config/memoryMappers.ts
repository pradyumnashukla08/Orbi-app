import type { BrainItem, CaptureType } from "../stores/user/useUserStore";
import type { SavedFile } from "../types/file";

const URL_RE = /^https?:\/\/\S+$/i;

export const inferCaptureTypeFromFile = (file: {
  mimeType: string;
  tags?: string[];
  summary?: string | null;
}): CaptureType => {
  const mime = file.mimeType.toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "voice";

  if (mime.startsWith("text/")) {
    const hasLinkTag =
      file.tags?.some((tag) => {
        const lower = tag.trim().toLowerCase();
        return lower === "link" || lower === "url";
      }) ?? false;
    const summaryText = file.summary?.trim() ?? "";
    if (hasLinkTag || URL_RE.test(summaryText)) {
      return "link";
    }
    return "note";
  }

  return "file";
};

export const savedFileToBrainItem = (
  file: SavedFile,
  fallbackTag = "assistant",
  existing?: BrainItem
): BrainItem => {
  const inferredType = inferCaptureTypeFromFile(file);
  const resolvedType = file.clientId?.startsWith("link-") ? "link" : existing?.type ?? inferredType;
  const originalText = existing?.originalText ?? file.originalText;

  return {
    id: existing?.id ?? `remote-${file.id}`,
    title: file.title,
    type: resolvedType,
    originalText,
    snippet:
      originalText ||
      file.summary ||
      existing?.snippet ||
      `${file.collection} • ${file.mimeType}`,
    timestamp: new Date(file.createdAt).toLocaleDateString(),
    collection: file.collection,
    tags:
      file.tags.length > 0
        ? file.tags
        : existing?.tags ?? [resolvedType, fallbackTag],
    localUri: existing?.localUri,
    mediaUrl: file.url,
    mimeType: file.mimeType,
    remoteId: file.id,
    uploadStatus: "uploaded",
    jobId: existing?.jobId,
    jobStatus:
      file.processingStatus === "ready"
        ? "DONE"
        : file.processingStatus === "failed"
          ? "FAILED"
          : existing?.jobStatus,
  };
};
