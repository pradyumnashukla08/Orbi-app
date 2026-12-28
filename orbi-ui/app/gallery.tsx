import { useCallback, useEffect, useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../components/common/AppText";
import Button from "../components/common/Button";
import GallerySkeleton from "../components/user/GallerySkeleton";
import FilePreviewModal, { formatFileSize, isPreviewableImage } from "../components/user/FilePreviewModal";
import api, { resolveMediaUri } from "../config/api";
import clientCatchError from "../config/clientCatchError";
import { syncOutbox } from "../sync/upload";
import { useUserStore } from "../stores/user/useUserStore";
import type { PendingUpload } from "../stores/user/useUserStore";
import type { SavedFile, SavedFilesResponse } from "../types/file";

type FilterKind = "all" | "images" | "files" | "voice";

const getNonImageMeta = (mimeType: string): { icon: string; badge: string } => {
  const lower = mimeType.toLowerCase();
  if (lower === "application/pdf") return { icon: "📄", badge: "PDF" };
  if (lower.startsWith("audio/")) return { icon: "🎙️", badge: "AUDIO" };
  if (lower.startsWith("video/")) return { icon: "🎬", badge: "VIDEO" };
  if (lower.startsWith("text/")) return { icon: "📝", badge: "TEXT" };
  const ext = lower.split("/")[1]?.split("+")[0]?.toUpperCase();
  return { icon: "📁", badge: ext && ext.length <= 8 ? ext : "FILE" };
};

const toPendingPreviewFile = (upload: PendingUpload): SavedFile => ({
  id: upload.localId,
  clientId: upload.clientId,
  title: upload.title,
  collection: upload.collection,
  mimeType: upload.mimeType,
  url: upload.localUri,
  size: upload.size,
  processingStatus: "pending",
  summary: upload.lastError || null,
  tags: [],
  createdAt: upload.createdAt,
});

const uploadStatusLabel = (upload: PendingUpload): string => {
  switch (upload.status) {
    case "uploading":
      return "Uploading…";
    case "failed":
      return "Upload failed";
    default:
      return "Waiting to upload";
  }
};

const uploadStatusIcon = (upload: PendingUpload): string => {
  switch (upload.status) {
    case "uploading":
      return "…";
    case "failed":
      return "⚠️";
    default:
      return "⏳";
  }
};

const Gallery = () => {
  const { accessToken, isAuthenticated, hasHydrated, outbox, items } = useUserStore();
  const pendingUploads = outbox.filter((upload) => upload.status !== "uploaded");
  const [files, setFiles] = useState<SavedFile[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [filter, setFilter] = useState<FilterKind>("all");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<SavedFile | null>(null);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const [overrideUrls, setOverrideUrls] = useState<Record<string, string>>({});
  const [retriedImageIds, setRetriedImageIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (hasHydrated && !isAuthenticated) {
      router.replace("/");
    }
  }, [hasHydrated, isAuthenticated]);

  const filteredItems = files.filter((item) => {
    if (filter === "all") return true;
    if (filter === "images") return isPreviewableImage(item.mimeType);
    if (filter === "voice") return item.mimeType.toLowerCase().startsWith("audio/");
    return !isPreviewableImage(item.mimeType) && !item.mimeType.toLowerCase().startsWith("audio/");
  });

  const loadFiles = useCallback(
    async (mode: "initial" | "refresh") => {
      if (!accessToken) {
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      if (mode === "initial") {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
        void syncOutbox();
      }

      try {
        const response = await api.get<SavedFilesResponse>("/files", {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        setFiles(response.data.data.files);
        setTotal(response.data.data.total);
        setFailedImageIds({});
        setOverrideUrls({});
        setRetriedImageIds({});
      } catch (error: unknown) {
        clientCatchError(error);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [accessToken],
  );

  useFocusEffect(
    useCallback(() => {
      void loadFiles("initial");
    }, [loadFiles]),
  );

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 90 }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadFiles("refresh")}
            tintColor="#2563EB"
            colors={["#2563EB"]}
          />
        }
      >
        <View className="flex-row items-center justify-between pb-4 pt-2">
          <View className="flex-1 flex-row items-center gap-3">
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => router.back()}
              className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Ionicons name="chevron-back" size={18} color="#334155" />
            </Pressable>

            <View className="flex-1">
              <AppText className="text-2xl font-bold text-zinc-900">
                Saved Vault
              </AppText>
              <AppText className="mt-0.5 text-sm text-slate-500">
                {isLoading
                  ? "Loading your saved items..."
                  : !accessToken
                    ? "Sign in to sync your saved items"
                    : `${total} item${total === 1 ? "" : "s"} saved on server`}
              </AppText>
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            <Pressable
              accessibilityLabel="Browse phone files"
              accessibilityRole="button"
              onPress={() => router.push("/device-files")}
              className="h-10 flex-row items-center gap-1 rounded-full border border-orbi-border bg-orbi-card px-3 active:bg-orbi-cardHover"
            >
              <Ionicons name="phone-portrait-outline" size={16} color="#2563EB" />
              <AppText className="text-xs font-bold text-orbi-primary">Phone</AppText>
            </Pressable>

            <Pressable
              accessibilityLabel="Refresh gallery"
              accessibilityRole="button"
              disabled={isLoading || isRefreshing}
              onPress={() => void loadFiles("refresh")}
              className={`h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover ${
                isLoading || isRefreshing ? "opacity-50" : ""
              }`}
            >
              <Ionicons name="refresh-outline" size={18} color="#334155" />
            </Pressable>
          </View>
        </View>

        <View className="mb-4 flex-row gap-2">
          {(
            [
              { key: "all", label: "All" },
              { key: "images", label: "Images" },
              { key: "files", label: "Files" },
              { key: "voice", label: "Voice" },
            ] as const
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="button"
                onPress={() => setFilter(tab.key)}
                className={`rounded-full border px-4 py-1.5 ${
                  active
                    ? "border-orbi-primary bg-orbi-primary"
                    : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                }`}
              >
                <AppText className={`text-sm font-bold ${active ? "text-white" : "text-slate-600"}`}>
                  {tab.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {pendingUploads.length > 0 && (
          <View className="mb-4 gap-2">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-zinc-900">
                Waiting to upload ({pendingUploads.length})
              </Text>
              <Pressable
                accessibilityLabel="Retry pending uploads"
                accessibilityRole="button"
                onPress={() => {
                  const store = useUserStore.getState();
                  store.outbox
                    .filter((upload) => upload.status === "failed")
                    .forEach((upload) =>
                      store.updateUpload(upload.localId, { status: "pending", attempts: 0 }),
                    );
                  void syncOutbox();
                }}
                className="rounded-full border border-orbi-border bg-orbi-card px-3 py-1 active:bg-orbi-cardHover"
              >
                <Text className="text-xs font-semibold text-orbi-primary">Retry</Text>
              </Pressable>
            </View>
            {pendingUploads.map((upload) => {
              const showThumb =
                isPreviewableImage(upload.mimeType, upload.localUri || upload.fileName) &&
                !failedImageIds[upload.localId];
              return (
                <Pressable
                  key={upload.localId}
                  accessibilityLabel={`Preview ${upload.title}`}
                  accessibilityRole="button"
                  onPress={() => setSelectedFile(toPendingPreviewFile(upload))}
                  className="flex-row items-center justify-between rounded-2xl border border-orbi-border bg-orbi-card px-3 py-2.5 active:bg-orbi-cardHover"
                >
                  <View className="flex-1 flex-row items-center gap-3 pr-3">
                    {showThumb ? (
                      <Image
                        source={{ uri: upload.localUri }}
                        resizeMode="cover"
                        style={{ width: 40, height: 40, borderRadius: 12 }}
                        onError={() =>
                          setFailedImageIds((prev) => ({ ...prev, [upload.localId]: true }))
                        }
                      />
                    ) : null}
                    <View className="flex-1">
                      <Text numberOfLines={1} className="text-xs font-semibold text-zinc-900">
                        {upload.title}
                      </Text>
                      <Text numberOfLines={1} className="mt-0.5 text-[11px] text-slate-500">
                        {upload.collection} • {uploadStatusLabel(upload)}
                        {upload.lastError ? ` • ${upload.lastError}` : ""}
                      </Text>
                    </View>
                  </View>
                  <Text className="text-base">{uploadStatusIcon(upload)}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {isLoading ? (
          <GallerySkeleton key="gallery-skeleton" />
        ) : !accessToken ? (
          <View key="gallery-auth" className="items-center rounded-3xl border border-orbi-border bg-orbi-card p-8">
            <View className="mb-3 h-14 w-14 items-center justify-center rounded-full border border-blue-200 bg-blue-50">
              <Text className="text-2xl">🔐</Text>
            </View>
            <Text className="text-sm font-bold text-zinc-900">Sign in to view your cloud vault</Text>
            <Text className="mt-1 text-center text-xs leading-relaxed text-slate-500">
              Pending local captures appear above and will upload automatically once signed in.
            </Text>
            <Button
              title="Sign In"
              variant="primary"
              size="md"
              onPress={() => router.push("/login")}
              className="mt-4"
            />
          </View>
        ) : filteredItems.length === 0 ? (
          <View key="gallery-empty" className="items-center rounded-3xl border border-orbi-border bg-orbi-card p-8">
            <View className="mb-3 h-14 w-14 items-center justify-center rounded-full border border-blue-200 bg-blue-50">
              <Text className="text-2xl">🗂️</Text>
            </View>
            <Text className="text-sm font-bold text-zinc-900">No saved items yet</Text>
            <Text className="mt-1 text-center text-xs leading-relaxed text-slate-500">
              Capture an image, file, or voice note from the Capture tab to see it here.
            </Text>
            <Button
              title="Open Capture"
              variant="primary"
              size="md"
              onPress={() => router.push("/user/capture")}
              className="mt-4"
            />
          </View>
        ) : (
          <View key="gallery-grid" className="flex-row flex-wrap justify-between gap-y-3">
            {filteredItems.map((item) => {
              const matchedLocalUri = resolveMediaUri(
                items.find(
                  (it) =>
                    it.remoteId === item.id ||
                    it.id === item.id ||
                    it.id === `remote-${item.id}`
                )?.localUri
              );
              const resolvedUrl =
                overrideUrls[item.id] ?? resolveMediaUri(item.url) ?? item.url;
              const isImage =
                isPreviewableImage(item.mimeType, resolvedUrl || item.title) &&
                !failedImageIds[item.id];
              const meta = getNonImageMeta(item.mimeType);
              return (
                <Pressable
                  key={item.id}
                  accessibilityLabel={`Preview ${item.title}`}
                  accessibilityRole="button"
                  onPress={() => setSelectedFile({ ...item, url: resolvedUrl })}
                  style={{ width: "48%" }}
                  className="overflow-hidden rounded-2xl border border-orbi-border bg-orbi-card active:opacity-80"
                >
                  {isImage ? (
                    <Image
                      source={{ uri: resolvedUrl }}
                      resizeMode="cover"
                      accessibilityLabel={item.title}
                      style={{ width: "100%", height: 128 }}
                      onError={() => {
                        if (matchedLocalUri && resolvedUrl !== matchedLocalUri) {
                          setOverrideUrls((prev) => ({ ...prev, [item.id]: matchedLocalUri }));
                          return;
                        }
                        if (!retriedImageIds[item.id] && accessToken) {
                          setRetriedImageIds((prev) => ({ ...prev, [item.id]: true }));
                          void api
                            .get<{ data: SavedFile }>(`/files/${item.id}`, {
                              headers: { Authorization: `Bearer ${accessToken}` },
                            })
                            .then((res) => {
                              const fresh = resolveMediaUri(res.data.data.url) ?? res.data.data.url;
                              if (fresh && fresh !== resolvedUrl) {
                                setOverrideUrls((prev) => ({ ...prev, [item.id]: fresh }));
                              } else {
                                setFailedImageIds((prev) => ({ ...prev, [item.id]: true }));
                              }
                            })
                            .catch(() => {
                              setFailedImageIds((prev) => ({ ...prev, [item.id]: true }));
                            });
                          return;
                        }
                        setFailedImageIds((prev) => ({ ...prev, [item.id]: true }));
                      }}
                    />
                  ) : (
                    <View className="h-32 w-full items-center justify-center bg-orbi-bg px-3">
                      <Text className="text-3xl">{meta.icon}</Text>
                      <View className="mt-2 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5">
                        <Text className="text-[10px] font-bold text-orbi-primary">
                          {meta.badge}{item.size ? ` • ${formatFileSize(item.size)}` : ""}
                        </Text>
                      </View>
                    </View>
                  )}
                  <View className="p-2.5">
                    <Text numberOfLines={1} className="text-xs font-semibold text-zinc-900">
                      {item.title}
                    </Text>
                    <Text numberOfLines={1} className="mt-0.5 text-[11px] text-slate-500">
                      {item.collection} • {new Date(item.createdAt).toLocaleDateString()}
                    </Text>
                    {item.processingStatus !== "ready" && (
                      <Text
                        numberOfLines={1}
                        className={`mt-0.5 text-[10px] font-semibold ${
                          item.processingStatus === "failed" ? "text-rose-600" : "text-amber-600"
                        }`}
                      >
                        {item.processingStatus === "failed" ? "AI processing failed" : "AI processing…"}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <FilePreviewModal
        visible={selectedFile !== null}
        file={selectedFile}
        onClose={() => setSelectedFile(null)}
        onDeleted={(fileId) => {
          setFiles((prev) => prev.filter((item) => item.id !== fileId));
          setTotal((prev) => Math.max(0, prev - 1));
          setSelectedFile(null);
        }}
      />
    </SafeAreaView>
  );
};

export default Gallery;
