import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { isAxiosError } from "axios";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../common/AppText";
import AudioMemoryPlayer from "./AudioMemoryPlayer";
import api, { resolveMediaUri } from "../../config/api";
import clientCatchError from "../../config/clientCatchError";
import { normalizeUrl } from "../../config/validation";
import { isPreviewableImage } from "./FilePreviewModal";
import { useUserStore } from "../../stores/user/useUserStore";
import type { BrainItem, CaptureType } from "../../stores/user/useUserStore";
import type { SavedFile } from "../../types/file";

type MemoryDetailModalProps = {
  item: BrainItem | null;
  visible: boolean;
  onClose: () => void;
  onDeleted?: (item: BrainItem) => void;
};

const TYPE_CONFIG: Record<
  CaptureType,
  { icon: keyof typeof Ionicons.glyphMap; label: string; color: string }
> = {
  note: { icon: "document-text-outline", label: "Note", color: "#059669" },
  link: { icon: "link-outline", label: "Link", color: "#0284C7" },
  image: { icon: "image-outline", label: "Image", color: "#2563EB" },
  voice: { icon: "mic-outline", label: "Voice", color: "#E11D48" },
  file: { icon: "document-outline", label: "File", color: "#D97706" },
};

const MemoryDetailModal = ({ item, visible, onClose, onDeleted }: MemoryDetailModalProps) => {
  const { editItem, deleteItem, deleteByRemoteId, collections, accessToken } = useUserStore();
  const [selectedCollection, setSelectedCollection] = useState("Ideas");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [retriedRemote, setRetriedRemote] = useState(false);
  const [triedLocal, setTriedLocal] = useState(false);

  useEffect(() => {
    if (!item) return;
    setSelectedCollection(item.collection || "Ideas");
    setConfirmDelete(false);
    setIsDeleting(false);
    setPreviewError(false);
    setRetriedRemote(false);
    setTriedLocal(false);

    const directUri =
      resolveMediaUri(item.mediaUrl) || resolveMediaUri(item.localUri) || null;
    setPreviewUri(directUri);

    const targetRemoteId =
      item.remoteId ?? (item.id.startsWith("remote-") ? item.id.slice(7) : undefined);

    const shouldFetchRemote =
      visible &&
      !directUri &&
      Boolean(targetRemoteId) &&
      Boolean(accessToken) &&
      (item.type === "image" || isPreviewableImage(item.mimeType, item.title));

    if (!shouldFetchRemote || !targetRemoteId) {
      setPreviewLoading(false);
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);
    void api
      .get<{ data: SavedFile }>(`/files/${targetRemoteId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      .then((res) => {
        if (!cancelled) {
          setPreviewUri(resolveMediaUri(res.data.data.url) || res.data.data.url || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPreviewLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [item, visible, accessToken]);

  if (!item) {
    return null;
  }

  const config = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.note;
  const targetRemoteId =
    item.remoteId ?? (item.id.startsWith("remote-") ? item.id.slice(7) : undefined);
  const isVoiceMemory =
    item.type === "voice" || Boolean(item.mimeType?.toLowerCase().startsWith("audio/"));
  const showSnippetBox = Boolean(
    item.snippet &&
      (!isVoiceMemory || !item.snippet.toLowerCase().includes("queued for upload"))
  );

  const handleSave = () => {
    editItem({
      ...item,
      collection: selectedCollection,
    });

    Toast.show({
      type: "success",
      text1: "Memory Updated",
      text2: `Saved to ${selectedCollection}.`,
    });

    onClose();
  };

  const handleDelete = async () => {
    if (isDeleting) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    const targetRemoteId =
      item.remoteId ?? (item.id.startsWith("remote-") ? item.id.slice(7) : undefined);

    if (targetRemoteId && accessToken) {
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

    deleteItem(item.id);
    if (targetRemoteId) {
      deleteByRemoteId(targetRemoteId, {
        title: item.title,
        collection: item.collection,
      });
    }

    onDeleted?.(item);

    Toast.show({
      type: "info",
      text1: "Memory Removed",
      text2: `"${item.title}" was deleted.`,
    });

    setConfirmDelete(false);
    setIsDeleting(false);
    onClose();
  };

  const handleClose = () => {
    if (isDeleting) return;
    setConfirmDelete(false);
    onClose();
  };

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={handleClose}>
      <View className="flex-1 justify-end bg-zinc-950/35">
        <View className="rounded-t-3xl border-t border-orbi-border bg-orbi-card px-5 pb-8 pt-3">
          {/* Drag Handle */}
          <View className="mb-4 items-center">
            <View className="h-1 w-10 rounded-full bg-stone-300" />
          </View>

          {/* Header Row */}
          <View className="mb-5 flex-row items-center justify-between">
            <View className="flex-1 flex-row flex-wrap items-center gap-2 pr-2">
              <View className="flex-row items-center gap-1.5 rounded-full border border-orbi-border bg-orbi-bg px-3 py-1">
                <Ionicons name={config.icon} size={15} color={config.color} />
                <AppText className="text-sm font-bold text-zinc-800">
                  {`${config.label}\u2009`}
                </AppText>
              </View>
              <AppText className="text-sm text-slate-500">{item.timestamp}</AppText>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={handleClose}
              className="h-9 w-9 items-center justify-center rounded-full border border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
            >
              <Ionicons name="close" size={18} color="#475569" />
            </Pressable>
          </View>

          {/* Image Preview */}
          {(item.type === "image" ||
            isPreviewableImage(item.mimeType, previewUri ?? item.title)) &&
          (previewUri || previewLoading || previewError) ? (
            <View className="mb-5 overflow-hidden rounded-2xl border border-orbi-border bg-orbi-bg">
              {previewUri && !previewError ? (
                <View className="relative h-48 w-full items-center justify-center bg-orbi-bg">
                  <Image
                    key={previewUri}
                    source={{ uri: previewUri }}
                    resizeMode="contain"
                    accessibilityLabel={item.title}
                    style={{ width: "100%", height: 192 }}
                    onLoadStart={() => setPreviewLoading(true)}
                    onLoad={() => setPreviewLoading(false)}
                    onLoadEnd={() => setPreviewLoading(false)}
                    onError={() => {
                      setPreviewLoading(false);
                      const fallbackLocal = resolveMediaUri(item.localUri);
                      if (!triedLocal && fallbackLocal && fallbackLocal !== previewUri) {
                        setTriedLocal(true);
                        setPreviewUri(fallbackLocal);
                        return;
                      }
                      const targetRemoteId =
                        item.remoteId ??
                        (item.id.startsWith("remote-") ? item.id.slice(7) : undefined);
                      if (!retriedRemote && targetRemoteId && accessToken) {
                        setRetriedRemote(true);
                        setPreviewLoading(true);
                        void api
                          .get<{ data: SavedFile }>(`/files/${targetRemoteId}`, {
                            headers: { Authorization: `Bearer ${accessToken}` },
                          })
                          .then((res) => {
                            const fresh =
                              resolveMediaUri(res.data.data.url) || res.data.data.url || null;
                            if (fresh && fresh !== previewUri) {
                              setPreviewUri(fresh);
                            } else if (fallbackLocal && fallbackLocal !== previewUri) {
                              setTriedLocal(true);
                              setPreviewUri(fallbackLocal);
                            } else {
                              setPreviewError(true);
                            }
                          })
                          .catch(() => {
                            if (fallbackLocal && fallbackLocal !== previewUri) {
                              setTriedLocal(true);
                              setPreviewUri(fallbackLocal);
                            } else {
                              setPreviewError(true);
                            }
                          })
                          .finally(() => setPreviewLoading(false));
                        return;
                      }
                      setPreviewError(true);
                    }}
                  />
                  {previewLoading && (
                    <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
                      <ActivityIndicator size="small" color="#2563EB" />
                    </View>
                  )}
                </View>
              ) : previewLoading ? (
                <View className="h-32 w-full items-center justify-center">
                  <ActivityIndicator size="small" color="#2563EB" />
                </View>
              ) : (
                <View className="h-24 w-full items-center justify-center px-3">
                  <AppText className="text-sm text-slate-500">Image preview unavailable</AppText>
                </View>
              )}
            </View>
          ) : isVoiceMemory ? (
            <View className="mb-5 gap-3">
              <AudioMemoryPlayer
                uri={item.localUri || item.mediaUrl}
                remoteId={targetRemoteId}
                title={item.title}
              />
              {showSnippetBox ? (
                <View className="rounded-2xl border border-orbi-border bg-orbi-bg p-3.5">
                  <AppText className="text-sm leading-relaxed text-zinc-800">
                    {item.snippet}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : item.snippet ? (
            <View className="mb-5 rounded-2xl border border-orbi-border bg-orbi-bg p-3.5">
              <AppText className="text-sm leading-relaxed text-zinc-800">
                {item.snippet}
              </AppText>
              {item.type === "link" && normalizeUrl(item.snippet).url ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open saved link"
                  onPress={() => {
                    const targetUrl = normalizeUrl(item.snippet).url;
                    if (targetUrl) {
                      void Linking.openURL(targetUrl).catch(() => {
                        Toast.show({
                          type: "error",
                          text1: "Cannot open link",
                          text2: targetUrl,
                        });
                      });
                    }
                  }}
                  className="mt-3 flex-row items-center justify-center gap-2 rounded-full border border-sky-200 bg-sky-50 py-2.5 active:bg-sky-100"
                >
                  <Ionicons name="open-outline" size={16} color="#0284C7" />
                  <AppText className="text-sm font-bold text-sky-700">
                    {"Open Link\u2002"}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* Collection Picker */}
          <View className="mb-5">
            <AppText className="mb-2 text-sm font-bold text-zinc-800">
              Collection
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
              {collections.map((col) => {
                const selected = selectedCollection.toLowerCase() === col.name.toLowerCase();
                return (
                  <Pressable
                    key={col.id}
                    onPress={() => setSelectedCollection(col.name)}
                    className={`mr-2 flex-row items-center gap-2 rounded-full border px-3.5 py-2 ${
                      selected
                        ? "border-orbi-primary bg-orbi-primary"
                        : "border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
                    }`}
                  >
                    <View
                      style={{ backgroundColor: selected ? "#FFFFFF" : col.accentColor }}
                      className="h-2.5 w-2.5 rounded-full"
                    />
                    <AppText
                      className={`text-sm font-bold ${
                        selected ? "text-white" : "text-slate-700"
                      }`}
                    >
                      {`${col.name}\u2002`}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Tags */}
          {item.tags && item.tags.length > 0 && (
            <View className="mb-5">
              <AppText className="mb-2 text-sm font-bold text-zinc-800">Tags</AppText>
              <View className="flex-row flex-wrap gap-2">
                {item.tags.map((tag) => (
                  <View
                    key={tag}
                    className="rounded-full border border-orbi-border bg-orbi-bg px-3 py-1"
                  >
                    <AppText className="text-sm text-slate-600">{`#${tag}\u2009`}</AppText>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Action Buttons */}
          <View className="mt-2 gap-2.5">
            <View className="flex-row gap-2.5">
              <Pressable
                accessibilityRole="button"
                disabled={isDeleting}
                onPress={handleClose}
                className="flex-1 items-center justify-center rounded-full border border-orbi-border bg-orbi-bg py-3.5 active:bg-orbi-cardHover"
              >
                <AppText className="w-full text-center text-base font-bold text-slate-700">
                  Cancel
                </AppText>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={isDeleting}
                onPress={handleSave}
                className="flex-1 items-center justify-center rounded-full bg-orbi-primary py-3.5 active:bg-orbi-primaryDark"
              >
                <AppText className="w-full text-center text-base font-bold text-white">
                  Save Changes
                </AppText>
              </Pressable>
            </View>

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
        </View>
      </View>
    </Modal>
  );
};

export default MemoryDetailModal;
