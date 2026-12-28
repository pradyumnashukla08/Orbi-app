import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { isAxiosError } from "axios";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../common/AppText";
import AudioMemoryPlayer from "./AudioMemoryPlayer";
import Button from "../common/Button";
import api, { resolveMediaUri } from "../../config/api";
import clientCatchError from "../../config/clientCatchError";
import type { BrainItem } from "../../stores/user/useUserStore";
import { useUserStore } from "../../stores/user/useUserStore";
import type { SavedFile } from "../../types/file";

type FilePreviewModalProps = {
  visible: boolean;
  file: SavedFile | null;
  onClose: () => void;
  onDeleted?: (fileId: string) => void;
};

const PREVIEWABLE_IMAGE_MIMES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/bmp",
  "image/avif",
];

const PREVIEWABLE_IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|heic|heif|bmp|avif)$/i;

export const isPreviewableImage = (mimeType?: string, uriOrName?: string): boolean => {
  if (mimeType) {
    const normalized = mimeType.split(";")[0].trim().toLowerCase();
    if (normalized === "image") return true;
    if (PREVIEWABLE_IMAGE_MIMES.includes(normalized)) return true;
    if (normalized.startsWith("image/")) {
      return normalized !== "image/svg+xml" || Platform.OS === "web";
    }
  }

  if (uriOrName) {
    const trimmed = uriOrName.trim();
    if (trimmed.startsWith("data:image/")) return true;
    const cleanPath = trimmed.split(/[?#]/)[0] ?? trimmed;
    if (PREVIEWABLE_IMAGE_EXT_RE.test(cleanPath)) return true;
  }

  return false;
};

const getFileLabel = (mimeType: string): { icon: string; badge: string } => {
  const lower = mimeType.toLowerCase();
  if (lower === "application/pdf") return { icon: "📄", badge: "PDF Document" };
  if (lower.startsWith("audio/")) return { icon: "🎙️", badge: "Audio Recording" };
  if (lower.startsWith("video/")) return { icon: "🎬", badge: "Video File" };
  if (lower.startsWith("text/")) return { icon: "📝", badge: "Text Document" };
  return { icon: "📁", badge: mimeType || "Document" };
};

export const formatFileSize = (bytes?: number): string => {
  if (typeof bytes !== "number" || !Number.isFinite(bytes)) return "Size unavailable";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes >= 1024 ** 3) return (bytes / 1024 ** 3).toFixed(1) + " GB";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

export const brainItemToPreviewFile = (item: BrainItem): SavedFile | null => {
  const uri = resolveMediaUri(item.mediaUrl) || resolveMediaUri(item.localUri) || "";
  const isImage =
    item.type === "image" || isPreviewableImage(item.mimeType, uri || item.title);
  const remoteId =
    item.remoteId ?? (item.id.startsWith("remote-") ? item.id.slice(7) : undefined);

  if (!isImage || (!uri && !remoteId)) return null;

  return {
    id: remoteId ?? item.id,
    clientId: null,
    title: item.title,
    collection: item.collection,
    mimeType: item.mimeType || "image/jpeg",
    url: uri,
    size: 0,
    processingStatus: "ready",
    summary: item.snippet,
    tags: item.tags,
    createdAt: new Date().toISOString(),
  };
};

const FilePreviewModal = ({ visible, file, onClose, onDeleted }: FilePreviewModalProps) => {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { accessToken, items, outbox, removeUpload, deleteItem, deleteByRemoteId } = useUserStore();
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [retriedRemote, setRetriedRemote] = useState(false);
  const [triedLocalFallback, setTriedLocalFallback] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const matchedLocalFallback = file
    ? resolveMediaUri(
        items.find(
          (it) =>
            it.remoteId === file.id ||
            it.id === file.id ||
            it.id === `remote-${file.id}`
        )?.localUri
      ) ?? null
    : null;

  useEffect(() => {
    const initial = resolveMediaUri(file?.url) ?? (file?.url || matchedLocalFallback || null);
    setActiveUrl(initial);
    setIsLoading(false);
    setHasError(false);
    setRetriedRemote(false);
    setTriedLocalFallback(false);
    setConfirmDelete(false);
    setIsDeleting(false);

    if (
      visible &&
      file &&
      !initial &&
      OBJECT_ID_RE.test(file.id) &&
      accessToken
    ) {
      let cancelled = false;
      setIsLoading(true);
      void api
        .get<{ data: SavedFile }>(`/files/${file.id}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        .then((res) => {
          if (!cancelled) {
            const fresh = resolveMediaUri(res.data.data.url) ?? res.data.data.url;
            setActiveUrl(fresh || matchedLocalFallback || null);
            if (!fresh && !matchedLocalFallback) setHasError(true);
          }
        })
        .catch(() => {
          if (!cancelled) {
            if (matchedLocalFallback) {
              setActiveUrl(matchedLocalFallback);
            } else {
              setHasError(true);
            }
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [visible, file?.id, file?.url, matchedLocalFallback, accessToken]);

  if (!file) return null;

  const isImage = isPreviewableImage(file.mimeType, activeUrl ?? file.title);
  const isAudio = file.mimeType.toLowerCase().startsWith("audio/");
  const fileMeta = getFileLabel(file.mimeType);
  const previewWidth = Math.max(240, windowWidth - 36);
  const previewHeight = Math.max(260, Math.round(windowHeight * 0.66));

  const handleClose = () => {
    if (isDeleting) return;
    setConfirmDelete(false);
    onClose();
  };

  const handleDelete = async () => {
    if (isDeleting) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    const isDeviceIndexItem =
      file.id.startsWith("media:") || file.id.startsWith("folder:");
    if (isDeviceIndexItem) {
      onDeleted?.(file.id);
      Toast.show({
        type: "info",
        text1: "Removed From Index",
        text2: `"${file.title}" was removed from Orbi's device index.`,
      });
      setConfirmDelete(false);
      onClose();
      return;
    }

    const pendingEntry = outbox.find((entry) => entry.localId === file.id);
    const targetRemoteId = pendingEntry ? pendingEntry.remoteId : file.id;

    if (targetRemoteId && OBJECT_ID_RE.test(targetRemoteId) && accessToken) {
      setIsDeleting(true);
      try {
        await api.delete(`/files/${targetRemoteId}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
      } catch (error) {
        if (!isAxiosError(error) || error.response?.status !== 404) {
          clientCatchError(error);
          setIsDeleting(false);
          return;
        }
      }
    }

    if (pendingEntry) {
      removeUpload(pendingEntry.localId);
    }
    deleteItem(file.id);
    deleteByRemoteId(targetRemoteId ?? file.id, {
      title: file.title,
      collection: file.collection,
    });
    onDeleted?.(file.id);

    Toast.show({
      type: "info",
      text1: "Memory Removed",
      text2: `"${file.title}" was deleted.`,
    });

    setConfirmDelete(false);
    setIsDeleting(false);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <SafeAreaView className="flex-1 bg-orbi-bg">
        <View className="flex-row items-center justify-between border-b border-orbi-border bg-orbi-card px-5 py-3">
          <View className="flex-1 pr-3">
            <AppText numberOfLines={1} className="text-lg font-bold text-zinc-900">
              {file.title}
            </AppText>
            <AppText className="mt-0.5 text-sm text-slate-500">
              {file.collection} • {formatFileSize(file.size)} •{" "}
              {new Date(file.createdAt).toLocaleDateString()}
            </AppText>
          </View>

          <Pressable
            accessibilityLabel="Close preview"
            accessibilityRole="button"
            disabled={isDeleting}
            onPress={handleClose}
            className="h-9 w-9 items-center justify-center rounded-full border border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
          >
            <Ionicons name="close" size={18} color="#475569" />
          </Pressable>
        </View>

        <View className="flex-1 px-4 py-4 items-center justify-center">
          {isImage && activeUrl && !hasError ? (
            <View className="relative items-center justify-center overflow-hidden rounded-3xl border border-orbi-border bg-orbi-card p-2">
              <Image
                key={activeUrl}
                source={{ uri: activeUrl }}
                resizeMode="contain"
                accessibilityLabel={file.title}
                style={{ width: previewWidth, height: previewHeight }}
                onLoadStart={() => {
                  setIsLoading(true);
                  setHasError(false);
                }}
                onLoad={() => setIsLoading(false)}
                onLoadEnd={() => setIsLoading(false)}
                onError={() => {
                  setIsLoading(false);
                  if (!triedLocalFallback && matchedLocalFallback && matchedLocalFallback !== activeUrl) {
                    setTriedLocalFallback(true);
                    setActiveUrl(matchedLocalFallback);
                    return;
                  }

                  const canRefreshTicket =
                    !retriedRemote &&
                    Boolean(accessToken) &&
                    !file.id.startsWith("media:") &&
                    !file.id.startsWith("folder:") &&
                    !outbox.some((entry) => entry.localId === file.id);

                  if (canRefreshTicket) {
                    setRetriedRemote(true);
                    setIsLoading(true);
                    void api
                      .get<{ data: SavedFile }>(`/files/${file.id}`, {
                        headers: { Authorization: `Bearer ${accessToken}` },
                      })
                      .then((res) => {
                        const fresh = resolveMediaUri(res.data.data.url) ?? res.data.data.url;
                        if (fresh && fresh !== activeUrl) {
                          setActiveUrl(fresh);
                        } else if (matchedLocalFallback && matchedLocalFallback !== activeUrl) {
                          setActiveUrl(matchedLocalFallback);
                        } else {
                          setHasError(true);
                        }
                      })
                      .catch(() => {
                        if (matchedLocalFallback && matchedLocalFallback !== activeUrl) {
                          setActiveUrl(matchedLocalFallback);
                        } else {
                          setHasError(true);
                        }
                      })
                      .finally(() => {
                        setIsLoading(false);
                      });
                    return;
                  }
                  setHasError(true);
                }}
              />
              {isLoading && (
                <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
                  <ActivityIndicator size="large" color="#2563EB" />
                </View>
              )}
            </View>
          ) : (
            <View
              key="file-preview"
              className="w-full items-center rounded-3xl border border-orbi-border bg-orbi-card p-7"
            >
              <View className="mb-4 h-20 w-20 items-center justify-center rounded-full border border-blue-200 bg-blue-50">
                <Text className="text-4xl">{isImage ? "🖼️" : fileMeta.icon}</Text>
              </View>
              <Text className="text-center text-base font-bold text-zinc-900">
                {file.title}
              </Text>
              <Text className="mt-1.5 text-xs font-semibold text-orbi-primary">
                {isImage ? "Image preview unavailable" : fileMeta.badge} • {formatFileSize(file.size)}
              </Text>
              <Text className="mt-2 text-center text-xs text-slate-500">
                {hasError
                  ? "Could not load this image preview. Pull down to refresh or open it in your browser."
                  : isAudio
                    ? "Play this voice memo directly below or export it to your device."
                    : "Tap below to open or download this file in your device browser."}
              </Text>
              {isAudio ? (
                <View className="mt-4 w-full">
                  <AudioMemoryPlayer
                    uri={activeUrl ?? file.url}
                    remoteId={OBJECT_ID_RE.test(file.id) ? file.id : undefined}
                    title={file.title}
                  />
                </View>
              ) : null}
              <Button
                title="Open / Download File"
                variant={isAudio ? "secondary" : "primary"}
                size="md"
                onPress={() => {
                  void Linking.openURL(activeUrl || file.url);
                }}
                className="mt-4 w-full"
              />
            </View>
          )}
        </View>

        <View className="px-4 pb-4">
          <Pressable
            accessibilityRole="button"
            disabled={isDeleting}
            onPress={() => {
              void handleDelete();
            }}
            className={`flex-row items-center justify-center gap-2 rounded-full border py-3 active:opacity-80 ${
              confirmDelete
                ? "border-rose-400 bg-rose-100"
                : "border-rose-200 bg-rose-50"
            } ${isDeleting ? "opacity-60" : ""}`}
          >
            {isDeleting ? (
              <ActivityIndicator size="small" color="#E11D48" />
            ) : (
              <Ionicons
                name={confirmDelete ? "warning-outline" : "trash-outline"}
                size={16}
                color="#E11D48"
              />
            )}
            <AppText className="text-sm font-bold text-rose-600">
              {isDeleting
                ? "Deleting...\u2002"
                : confirmDelete
                  ? "Tap again to permanently delete\u2002"
                  : "Delete Memory\u2002"}
            </AppText>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

export default FilePreviewModal;
