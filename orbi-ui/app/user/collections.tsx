import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import Toast from "react-native-toast-message";
import CollectionCard from "../../components/user/CollectionCard";
import RecentItemCard from "../../components/user/RecentItemCard";
import CreateCollectionModal from "../../components/user/CreateCollectionModal";
import ImagePreviewModal from "../../components/user/ImagePreviewModal";
import MemoryDetailModal from "../../components/user/MemoryDetailModal";
import api from "../../config/api";
import { useUserStore } from "../../stores/user/useUserStore";
import type { BrainItem, CaptureType, Collection } from "../../stores/user/useUserStore";
import type { SavedImage, SavedImagesResponse } from "../../types/image";

const toCaptureType = (mimeType: string): CaptureType => {
  const lower = mimeType.toLowerCase();
  if (lower.startsWith("image/")) return "image";
  if (lower.startsWith("audio/")) return "voice";
  return "file";
};

const formatSize = (bytes: number): string => {
  if (!Number.isFinite(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

type UnifiedCollectionEntry =
  | { kind: "local"; item: BrainItem }
  | { kind: "remote"; upload: SavedImage; cardItem: BrainItem };

const Collections = () => {
  const { collections, items, accessToken } = useUserStore();
  const [remoteUploads, setRemoteUploads] = useState<SavedImage[]>([]);
  const [selectedCollection, setSelectedCollection] = useState<string>("all");
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState<BrainItem | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedUpload, setSelectedUpload] = useState<SavedImage | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!accessToken) {
        setRemoteUploads([]);
        return;
      }

      let active = true;
      api
        .get<SavedImagesResponse>("/images", {
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        .then((response) => {
          if (active) {
            setRemoteUploads(response.data.data.images);
          }
        })
        .catch(() => {
          // Keep local collection view usable even if network sync fails.
        });

      return () => {
        active = false;
      };
    }, [accessToken]),
  );

  const getCollectionEntries = useCallback(
    (collectionName: string): UnifiedCollectionEntry[] => {
      const target = collectionName.toLowerCase();
      const uploadsInCol = remoteUploads.filter(
        (upload) => upload.collection.toLowerCase() === target,
      );

      const matchedLocalIds = new Set<string>();
      for (const upload of uploadsInCol) {
        const match = items.find(
          (it) =>
            it.remoteId === upload.id ||
            (it.collection.toLowerCase() === target &&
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
          snippet: `${upload.mimeType} • ${formatSize(upload.size)}`,
          timestamp: new Date(upload.createdAt).toLocaleDateString(),
          collection: upload.collection,
          tags: ["saved"],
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
      text1: `Collection: ${collection.name}`,
      text2: `Showing ${collection.count} curated item${collection.count === 1 ? "" : "s"}.`,
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 90 }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5"
      >
        {/* Header */}
        <View className="flex-row items-center justify-between pb-4 pt-2">
          <View>
            <Text className="text-xl font-bold tracking-tight text-white">Collections</Text>
            <Text className="mt-0.5 text-xs text-slate-400">Organize your world</Text>
          </View>

          <View className="flex-row items-center gap-2">
            <Pressable
              accessibilityLabel="Open saved image gallery"
              accessibilityRole="button"
              onPress={() => router.push("/gallery")}
              className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:border-orbi-primary/40"
            >
              <Text className="text-base">🖼️</Text>
            </Pressable>

            <Pressable
              accessibilityLabel="Add new collection"
              accessibilityRole="button"
              onPress={() => setCreateModalVisible(true)}
              className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:border-orbi-primary/40"
            >
              <Text className="text-base font-bold text-white">+</Text>
            </Pressable>
          </View>
        </View>

        {/* Filter Pills */}
        <View className="mb-5">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
            <Pressable
              accessibilityRole="button"
              onPress={() => setSelectedCollection("all")}
              className={`mr-2 rounded-xl border px-3.5 py-1.5 ${
                selectedCollection === "all"
                  ? "border-orbi-primary bg-orbi-primary"
                  : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  selectedCollection === "all" ? "text-white" : "text-slate-400"
                }`}
              >
                All
              </Text>
            </Pressable>

            {collectionsWithCounts.map((col) => {
              const active = selectedCollection === col.name;
              return (
                <Pressable
                  key={col.id}
                  accessibilityRole="button"
                  onPress={() => setSelectedCollection(col.name)}
                  className={`mr-2 flex-row items-center gap-1.5 rounded-xl border px-3 py-1.5 ${
                    active
                      ? "border-orbi-primary bg-orbi-primary"
                      : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                  }`}
                >
                  <Text className="text-xs">{col.emoji}</Text>
                  <Text
                    className={`text-xs font-semibold ${
                      active ? "text-white" : "text-slate-400"
                    }`}
                  >
                    {col.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Grid of Collection Cards */}
        {selectedCollection === "all" ? (
          <View key="collections-grid" className="flex-row flex-wrap gap-3">
            {collectionsWithCounts.map((col) => (
              <CollectionCard
                key={col.id}
                collection={col}
                onPress={handleSelectCollection}
              />
            ))}
          </View>
        ) : (
          <View key="collection-detail">
            <View className="mb-4 flex-row items-center justify-between rounded-2xl border border-orbi-border bg-orbi-card p-4">
              <View className="flex-row items-center gap-3">
                <Text className="text-2xl">{activeCollectionObj?.emoji}</Text>
                <View>
                  <Text className="text-base font-bold text-white">
                    {activeCollectionObj?.name}
                  </Text>
                  <Text className="text-xs text-slate-400">
                    {activeCollectionObj?.count ?? 0} curated memory{" "}
                    {(activeCollectionObj?.count ?? 0) === 1 ? "item" : "items"}
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => setSelectedCollection("all")}
                className="rounded-lg bg-slate-800 px-2.5 py-1"
              >
                <Text className="text-xs font-medium text-slate-300">View Grid</Text>
              </Pressable>
            </View>

            <View className="gap-2.5">
              {displayedEntries.length === 0 ? (
                <View className="items-center rounded-2xl border border-orbi-border bg-orbi-card p-8">
                  <Text className="text-sm font-semibold text-slate-400">
                    No items in {activeCollectionObj?.name} yet
                  </Text>
                  <Text className="mt-1 text-xs text-slate-500">
                    Use the Capture tab (+) to add thoughts to this collection.
                  </Text>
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

      {/* Create Collection Modal */}
      <CreateCollectionModal
        visible={createModalVisible}
        onClose={() => setCreateModalVisible(false)}
      />

      {/* Memory Detail & Edit/Delete Modal */}
      <MemoryDetailModal
        visible={detailModalVisible}
        item={selectedItem}
        onClose={() => setDetailModalVisible(false)}
      />

      {/* Saved File / Image Preview Modal */}
      <ImagePreviewModal
        visible={selectedUpload !== null}
        image={selectedUpload}
        onClose={() => setSelectedUpload(null)}
      />
    </SafeAreaView>
  );
};

export default Collections;
