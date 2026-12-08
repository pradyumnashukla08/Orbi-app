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
import Button from "../components/common/Button";
import GallerySkeleton from "../components/user/GallerySkeleton";
import FilePreviewModal from "../components/user/FilePreviewModal";
import api from "../config/api";
import clientCatchError from "../config/clientCatchError";
import { syncOutbox } from "../sync/upload";
import { useUserStore } from "../stores/user/useUserStore";
import type { PendingUpload } from "../stores/user/useUserStore";
import type { SavedFile, SavedFilesResponse } from "../types/file";

type FilterKind = "all" | "images" | "files" | "voice";

const PREVIEWABLE_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"];

const isPreviewableImage = (mimeType: string): boolean =>
  PREVIEWABLE_IMAGE_MIMES.includes(mimeType.toLowerCase());

const getNonImageMeta = (mimeType: string): { icon: string; badge: string } => {
  const lower = mimeType.toLowerCase();
  if (lower === "application/pdf") return { icon: "📄", badge: "PDF" };
  if (lower.startsWith("audio/")) return { icon: "🎙️", badge: "AUDIO" };
  if (lower.startsWith("video/")) return { icon: "🎬", badge: "VIDEO" };
  if (lower.startsWith("text/")) return { icon: "📝", badge: "TEXT" };
  const ext = lower.split("/")[1]?.split("+")[0]?.toUpperCase();
  return { icon: "📁", badge: ext && ext.length <= 8 ? ext : "FILE" };
};

const formatSize = (bytes: number): string => {
  if (!Number.isFinite(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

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
  const { accessToken, isAuthenticated, hasHydrated, outbox } = useUserStore();
  const pendingUploads = outbox.filter((upload) => upload.status !== "uploaded");
  const [files, setFiles] = useState<SavedFile[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [filter, setFilter] = useState<FilterKind>("all");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<SavedFile | null>(null);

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
            tintColor="#a855f7"
            colors={["#a855f7"]}
          />
        }
      >
        <View className="flex-row items-center justify-between pb-4 pt-2">
          <View className="flex-1 flex-row items-center gap-3">
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => router.back()}
              className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Text className="text-base text-slate-300">←</Text>
            </Pressable>

            <View className="flex-1">
              <Text className="text-xl font-bold tracking-tight text-white">
                Saved Vault
              </Text>
              <Text className="mt-0.5 text-xs text-slate-400">
                {isLoading ? "Loading your saved items..." : `${total} item${total === 1 ? "" : "s"} saved on server`}
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityLabel="Refresh gallery"
            accessibilityRole="button"
            disabled={isLoading || isRefreshing}
            onPress={() => void loadFiles("refresh")}
            className={`h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:bg-orbi-cardHover ${
              isLoading || isRefreshing ? "opacity-50" : ""
            }`}
          >
            <Text className="text-base text-slate-300">⟳</Text>
          </Pressable>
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
                className={`rounded-xl border px-3 py-1.5 ${
                  active
                    ? "border-orbi-primary bg-orbi-primary"
                    : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                }`}
              >
                <Text className={`text-xs font-semibold ${active ? "text-white" : "text-slate-400"}`}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {pendingUploads.length > 0 && (
          <View className="mb-4 gap-2">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-white">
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
                className="rounded-lg border border-orbi-border bg-orbi-card px-2.5 py-1 active:bg-orbi-cardHover"
              >
                <Text className="text-[11px] font-semibold text-slate-300">Retry</Text>
              </Pressable>
            </View>
            {pendingUploads.map((upload) => (
              <View
                key={upload.localId}
                className="flex-row items-center justify-between rounded-xl border border-orbi-border bg-orbi-card px-3 py-2.5"
              >
                <View className="flex-1 pr-3">
                  <Text numberOfLines={1} className="text-xs font-semibold text-white">
                    {upload.title}
                  </Text>
                  <Text numberOfLines={1} className="mt-0.5 text-[11px] text-slate-400">
                    {upload.collection} • {uploadStatusLabel(upload)}
                    {upload.lastError ? ` • ${upload.lastError}` : ""}
                  </Text>
                </View>
                <Text className="text-base">{uploadStatusIcon(upload)}</Text>
              </View>
            ))}
          </View>
        )}

        {isLoading ? (
          <GallerySkeleton key="gallery-skeleton" />
        ) : filteredItems.length === 0 ? (
          <View key="gallery-empty" className="items-center rounded-2xl border border-orbi-border bg-orbi-card p-8">
            <View className="mb-3 h-14 w-14 items-center justify-center rounded-2xl border border-purple-800/60 bg-purple-950/70">
              <Text className="text-2xl">🗂️</Text>
            </View>
            <Text className="text-sm font-bold text-white">No saved items yet</Text>
            <Text className="mt-1 text-center text-xs leading-relaxed text-slate-400">
              Capture an image, file, or voice note from the Capture tab to see it here.
            </Text>
            <Button
              title="Open Capture"
              variant="primary"
              size="md"
              onPress={() => router.push("/user/capture")}
              className="mt-4 bg-orbi-primary active:bg-orbi-primaryDark border-orbi-glow"
            />
          </View>
        ) : (
          <View key="gallery-grid" className="flex-row flex-wrap justify-between gap-y-3">
            {filteredItems.map((item) => {
              const isImage = isPreviewableImage(item.mimeType);
              const meta = getNonImageMeta(item.mimeType);
              return (
                <Pressable
                  key={item.id}
                  accessibilityLabel={`Preview ${item.title}`}
                  accessibilityRole="button"
                  onPress={() => setSelectedFile(item)}
                  style={{ width: "48%" }}
                  className="overflow-hidden rounded-2xl border border-orbi-border bg-orbi-card active:opacity-80"
                >
                  {isImage ? (
                    <Image
                      source={{ uri: item.url }}
                      resizeMode="cover"
                      accessibilityLabel={item.title}
                      className="h-32 w-full bg-orbi-bg"
                    />
                  ) : (
                    <View className="h-32 w-full items-center justify-center bg-orbi-bg px-3">
                      <Text className="text-3xl">{meta.icon}</Text>
                      <View className="mt-2 rounded-md border border-purple-700/50 bg-purple-950/70 px-2 py-0.5">
                        <Text className="text-[10px] font-bold text-purple-300">
                          {meta.badge}{item.size ? ` • ${formatSize(item.size)}` : ""}
                        </Text>
                      </View>
                    </View>
                  )}
                  <View className="p-2.5">
                    <Text numberOfLines={1} className="text-xs font-semibold text-white">
                      {item.title}
                    </Text>
                    <Text numberOfLines={1} className="mt-0.5 text-[11px] text-slate-400">
                      {item.collection} • {new Date(item.createdAt).toLocaleDateString()}
                    </Text>
                    {item.processingStatus !== "ready" && (
                      <Text
                        numberOfLines={1}
                        className={`mt-0.5 text-[10px] font-semibold ${
                          item.processingStatus === "failed" ? "text-red-400" : "text-amber-400"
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
      />
    </SafeAreaView>
  );
};

export default Gallery;
