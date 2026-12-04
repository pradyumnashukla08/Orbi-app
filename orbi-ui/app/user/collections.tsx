import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../../components/common/AppText";
import CollectionCard from "../../components/user/CollectionCard";
import RecentItemCard from "../../components/user/RecentItemCard";
import { useUserStore } from "../../stores/user/useUserStore";
import type { BrainItem, Collection } from "../../stores/user/useUserStore";
import CreateCollectionModal from "../../components/user/CreateCollectionModal";
import MemoryDetailModal from "../../components/user/MemoryDetailModal";

const Collections = () => {
  const { collections, items } = useUserStore();
  const [selectedCollection, setSelectedCollection] = useState<string>("all");
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState<BrainItem | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  const activeCollectionObj = collections.find((c) => c.name === selectedCollection);

  const displayedItems =
    selectedCollection === "all"
      ? items
      : items.filter((item) => item.collection.toLowerCase() === selectedCollection.toLowerCase());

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
      >
        {/* Header */}
        <View className="flex-row items-center justify-between pb-4 pt-3">
          <View className="flex-1 pr-2">
            <AppText className="text-3xl font-bold text-zinc-100">
              Collections
            </AppText>
            <AppText className="mt-0.5 text-base text-zinc-400">
              {collections.length} spaces
            </AppText>
          </View>

          <Pressable
            accessibilityLabel="Add new collection"
            accessibilityRole="button"
            onPress={() => setCreateModalVisible(true)}
            className="h-10 w-10 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
          >
            <Ionicons name="add" size={20} color="#F4F4F5" />
          </Pressable>
        </View>

        {/* Filter Pills */}
        <View className="mb-5">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
            <Pressable
              accessibilityRole="button"
              onPress={() => setSelectedCollection("all")}
              className={`mr-2 rounded-lg border px-4 py-2 ${
                selectedCollection === "all"
                  ? "border-zinc-100 bg-zinc-100"
                  : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
              }`}
            >
              <AppText
                className={`text-sm font-bold ${
                  selectedCollection === "all" ? "text-zinc-950" : "text-zinc-400"
                }`}
              >
                {"\u2009All\u2002"}
              </AppText>
            </Pressable>

            {collections.map((col) => {
              const active = selectedCollection === col.name;
              return (
                <Pressable
                  key={col.id}
                  accessibilityRole="button"
                  onPress={() => setSelectedCollection(col.name)}
                  className={`mr-2 flex-row items-center gap-2 rounded-lg border px-3.5 py-2 ${
                    active
                      ? "border-zinc-100 bg-zinc-100"
                      : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                  }`}
                >
                  <View
                    style={{ backgroundColor: col.accentColor }}
                    className="h-2.5 w-2.5 rounded-full"
                  />
                  <AppText
                    className={`text-sm font-bold ${
                      active ? "text-zinc-950" : "text-zinc-400"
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
            {collections.map((col) => (
              <CollectionCard
                key={col.id}
                collection={col}
                onPress={handleSelectCollection}
              />
            ))}
          </View>
        ) : (
          <View>
            <View className="mb-4 flex-row items-center justify-between rounded-xl border border-orbi-border bg-orbi-card p-4">
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View
                  style={{
                    backgroundColor: `${activeCollectionObj?.accentColor ?? "#7C5CFF"}20`,
                  }}
                  className="h-10 w-10 items-center justify-center rounded-lg"
                >
                  <Ionicons
                    name="folder-outline"
                    size={20}
                    color={activeCollectionObj?.accentColor ?? "#A78BFA"}
                  />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-100">
                    {activeCollectionObj?.name}
                  </AppText>
                  <AppText className="text-sm text-zinc-400">
                    {displayedItems.length} item{displayedItems.length === 1 ? "" : "s"}
                  </AppText>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => setSelectedCollection("all")}
                className="min-w-[78px] flex-row items-center justify-center gap-1.5 rounded-lg border border-orbi-border bg-orbi-bg px-3 py-2 active:bg-orbi-cardHover"
              >
                <Ionicons name="grid-outline" size={14} color="#D4D4D8" />
                <AppText className="text-sm font-bold text-zinc-300">{"Grid\u2009"}</AppText>
              </Pressable>
            </View>

            <View className="gap-2.5">
              {displayedItems.length === 0 ? (
                <View className="items-center rounded-xl border border-orbi-border bg-orbi-card p-8">
                  <Ionicons name="folder-open-outline" size={24} color="#52525B" />
                  <AppText className="mt-2.5 text-center text-base font-bold text-zinc-300">
                    No items in {activeCollectionObj?.name}
                  </AppText>
                  <AppText className="mt-1 text-center text-sm text-zinc-500">
                    Use the + tab to save memories here.
                  </AppText>
                </View>
              ) : (
                displayedItems.map((item) => (
                  <RecentItemCard
                    key={item.id}
                    item={item}
                    onPress={(item) => {
                      setSelectedItem(item);
                      setDetailModalVisible(true);
                    }}
                  />
                ))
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
      />
    </SafeAreaView>
  );
};

export default Collections;
