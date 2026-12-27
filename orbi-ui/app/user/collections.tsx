import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../../components/common/AppText";
import CollectionCard from "../../components/user/CollectionCard";
import RecentItemCard from "../../components/user/RecentItemCard";
import CreateCollectionModal from "../../components/user/CreateCollectionModal";
import FilePreviewModal, {
  brainItemToPreviewFile,
  formatFileSize,
} from "../../components/user/FilePreviewModal";
import MemoryDetailModal from "../../components/user/MemoryDetailModal";
import api from "../../config/api";
import { useUserStore } from "../../stores/user/useUserStore";
import type { BrainItem, CaptureType, Collection } from "../../stores/user/useUserStore";
import type { SavedFile, SavedFilesResponse } from "../../types/file";

const toCaptureType = (mimeType: string): CaptureType => {
  const lower = mimeType.toLowerCase();
  if (lower.startsWith("image/")) return "image";
  if (lower.startsWith("audio/")) return "voice";
  return "file";
};

type UnifiedCollectionEntry =
  | { kind: "local"; item: BrainItem }
  | { kind: "remote"; upload: SavedFile; cardItem: BrainItem };

const Collections = () => {
  const { collections, items, accessToken } = useUserStore();
  const [remoteUploads, setRemoteUploads] = useState<SavedFile[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedCollection, setSelectedCollection] = useState<string>("all");
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState<BrainItem | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedUpload, setSelectedUpload] = useState<SavedFile | null>(null);

  const loadRemoteUploads = useCallback(async () => {
    if (!accessToken) {
      setRemoteUploads([]);
      setIsRefreshing(false);
      return;
    }

    try {
      const response = await api.get<SavedFilesResponse>("/files", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      setRemoteUploads(response.data.data.files);
    } catch {
      // Keep local collection view usable even if network sync fails.
    } finally {
      setIsRefreshing(false);
    }
  }, [accessToken]);

  useFocusEffect(
    useCallback(() => {
      void loadRemoteUploads();
    }, [loadRemoteUploads]),
  );

  const getCollectionEntries = useCallback(
    (collectionName: string): UnifiedCollectionEntry[] => {
      const target = collectionName.toLowerCase();
      const uploadsInCol = remoteUploads.filter(
        (upload) => upload.collection.toLowerCase() === target &&
          !items.some(item => item.remoteId === upload.id && (item.type === "link" || item.type === "note")),
      );

      const matchedLocalIds = new Set<string>();
      for (const upload of uploadsInCol) {
        const match = items.find(
          (it) =>
            it.remoteId === upload.id ||
            (it.type !== "link" && it.type !== "note" && it.collection.toLowerCase() === target &&
              it.title.trim().toLowerCase() === upload.title.trim().toLowerCase()),
        );
        if (match) matchedLocalIds.add(match.id);
      }

      const remoteEntries: UnifiedCollectionEntry[] = uploadsInCol.map((upload) => ({
        kind: "remote",
        upload,
        cardItem: {
          id: upload.id,
          title: upload.title,
          type: toCaptureType(upload.mimeType),
          snippet: `${upload.mimeType} • ${formatFileSize(upload.size)}`,
          timestamp: new Date(upload.createdAt).toLocaleDateString(),
          collection: upload.collection,
          tags: ["saved"],
          mediaUrl: upload.url,
          mimeType: upload.mimeType,
          remoteId: upload.id,
        },
      }));

      const localEntries: UnifiedCollectionEntry[] = items
        .filter(
          (item) =>
            item.collection.toLowerCase() === target && !matchedLocalIds.has(item.id),
        )
        .map((item) => ({ kind: "local", item }));

      return [...remoteEntries, ...localEntries];
    },
    [items, remoteUploads],
  );

  const collectionsWithCounts = useMemo(
    () =>
      collections.map((col) => ({
        ...col,
        count: getCollectionEntries(col.name).length,
      })),
    [collections, getCollectionEntries],
  );

  const activeCollectionObj = collectionsWithCounts.find(
    (c) => c.name === selectedCollection,
  );

  const displayedEntries = useMemo(
    () =>
      selectedCollection === "all"
        ? []
        : getCollectionEntries(selectedCollection),
    [getCollectionEntries, selectedCollection],
  );

  const handleSelectCollection = (collection: Collection) => {
    setSelectedCollection(collection.name);
    Toast.show({
      type: "info",
      text1: collection.name,
      text2: `${collection.count} saved items.`,
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 90 }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              void loadRemoteUploads();
            }}
            tintColor="#2563EB"
            colors={["#2563EB"]}
          />
        }
      >
        {/* Header */}
        <View className="flex-row items-center justify-between pb-4 pt-3">
          <View className="flex-1 pr-2">
            <AppText className="text-3xl font-bold text-zinc-900">
              Collections
            </AppText>
            <AppText className="mt-0.5 text-base text-slate-600">
              Organize your saved knowledge
            </AppText>
          </View>

          <View className="flex-row items-center gap-2">
            <Pressable
              accessibilityLabel="Open saved file vault"
              accessibilityRole="button"
              onPress={() => router.push("/gallery")}
              className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Ionicons name="images-outline" size={20} color="#334155" />
            </Pressable>

            <Pressable
              accessibilityLabel="Add new collection"
              accessibilityRole="button"
              onPress={() => setCreateModalVisible(true)}
              className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Ionicons name="add" size={22} color="#2563EB" />
            </Pressable>
          </View>
        </View>

        {/* Filter Pills */}
        <View className="mb-5">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
            <Pressable
              accessibilityRole="button"
              onPress={() => setSelectedCollection("all")}
              className={`mr-2 rounded-full border px-4 py-2 ${
                selectedCollection === "all"
                  ? "border-orbi-primary bg-orbi-primary"
                  : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
              }`}
            >
              <AppText
                className={`text-sm font-bold ${
                  selectedCollection === "all" ? "text-white" : "text-slate-600"
                }`}
              >
                {"\u2009All\u2002"}
              </AppText>
            </Pressable>

            {collectionsWithCounts.map((col) => {
              const active = selectedCollection === col.name;
              return (
                <Pressable
                  key={col.id}
                  accessibilityRole="button"
                  onPress={() => setSelectedCollection(col.name)}
                  className={`mr-2 flex-row items-center gap-2 rounded-full border px-3.5 py-2 ${
                    active
                      ? "border-orbi-primary bg-orbi-primary"
                      : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                  }`}
                >
                  <View
                    style={{ backgroundColor: active ? "#FFFFFF" : col.accentColor }}
                    className="h-2.5 w-2.5 rounded-full"
                  />
                  <AppText
                    className={`text-sm font-bold ${
                      active ? "text-white" : "text-slate-600"
                    }`}
                  >
                    {`${col.name}\u2002`}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Grid or Filtered List */}
        {selectedCollection === "all" ? (
          <View className="flex-row flex-wrap gap-3">
            {collectionsWithCounts.map((col) => (
              <CollectionCard
                key={col.id}
                collection={col}
                onPress={handleSelectCollection}
              />
            ))}
          </View>
        ) : (
          <View>
            <View className="mb-4 flex-row items-center justify-between rounded-2xl border border-orbi-border bg-orbi-card p-4">
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View
                  style={{
                    backgroundColor: `${activeCollectionObj?.accentColor ?? "#2563EB"}18`,
                  }}
                  className="h-10 w-10 items-center justify-center rounded-xl"
                >
                  <Ionicons
                    name="folder-outline"
                    size={20}
                    color={activeCollectionObj?.accentColor ?? "#2563EB"}
                  />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-900">
                    {activeCollectionObj?.name}
                  </AppText>
                  <AppText className="text-sm text-slate-500">
                    {displayedEntries.length} item{displayedEntries.length === 1 ? "" : "s"}
                  </AppText>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => setSelectedCollection("all")}
                className="min-w-[78px] flex-row items-center justify-center gap-1.5 rounded-full border border-orbi-border bg-orbi-bg px-3.5 py-2 active:bg-orbi-cardHover"
              >
                <Ionicons name="grid-outline" size={14} color="#334155" />
                <AppText className="text-sm font-bold text-slate-700">{"Grid\u2009"}</AppText>
              </Pressable>
            </View>

            <View className="gap-2.5">
              {displayedEntries.length === 0 ? (
                <View className="items-center rounded-2xl border border-orbi-border bg-orbi-card p-8">
                  <Ionicons name="folder-open-outline" size={24} color="#94A3B8" />
                  <AppText className="mt-2.5 text-center text-base font-bold text-zinc-800">
                    No items in {activeCollectionObj?.name}
                  </AppText>
                  <AppText className="mt-1 text-center text-sm text-slate-500">
                    Use the + tab to save memories here.
                  </AppText>
                </View>
              ) : (
                displayedEntries.map((entry) =>
                  entry.kind === "remote" ? (
                    <RecentItemCard
                      key={`remote-${entry.upload.id}`}
                      item={entry.cardItem}
                      onPress={() => setSelectedUpload(entry.upload)}
                    />
                  ) : (
                    <RecentItemCard
                      key={`local-${entry.item.id}`}
                      item={entry.item}
                      onPress={(item) => {
                        const preview = item.type === "link" || item.type === "note" ? null : brainItemToPreviewFile(item);
                        if (preview) {
                          setSelectedUpload(preview);
                          return;
                        }
                        setSelectedItem(item);
                        setDetailModalVisible(true);
                      }}
                    />
                  ),
                )
              )}
            </View>
          </View>
        )}
      </ScrollView>

      <CreateCollectionModal
        visible={createModalVisible}
        onClose={() => setCreateModalVisible(false)}
      />

      <MemoryDetailModal
        visible={detailModalVisible}
        item={selectedItem}
        onClose={() => setDetailModalVisible(false)}
        onDeleted={(deleted) => {
          const remoteId =
            deleted.remoteId ??
            (deleted.id.startsWith("remote-") ? deleted.id.slice(7) : undefined);
          if (remoteId) {
            setRemoteUploads((prev) => prev.filter((upload) => upload.id !== remoteId));
          }
        }}
      />

      <FilePreviewModal
        visible={selectedUpload !== null}
        file={selectedUpload}
        onClose={() => setSelectedUpload(null)}
        onDeleted={(fileId) => {
          setRemoteUploads((prev) => prev.filter((upload) => upload.id !== fileId));
          setSelectedUpload(null);
        }}
      />
    </SafeAreaView>
  );
};

export default Collections;
