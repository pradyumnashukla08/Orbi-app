import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../../components/common/AppText";
import SearchBar from "../../components/common/SearchBar";
import RecentItemCard from "../../components/user/RecentItemCard";
import MemoryDetailModal from "../../components/user/MemoryDetailModal";
import { useUserStore } from "../../stores/user/useUserStore";
import type { BrainItem, CaptureType } from "../../stores/user/useUserStore";

const FILTER_TABS: { key: "all" | CaptureType; label: string }[] = [
  { key: "all", label: "All" },
  { key: "note", label: "Notes" },
  { key: "image", label: "Images" },
  { key: "link", label: "Links" },
  { key: "file", label: "Files" },
  { key: "voice", label: "Voice" },
];

const AISearch = () => {
  const {
    items,
    recentSearches,
    searchQuery,
    setSearchQuery,
    activeFilter,
    setActiveFilter,
    clearRecentSearches,
  } = useUserStore();

  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<BrainItem | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  const filteredItems = items.filter((item) => {
    const matchesFilter = activeFilter === "all" || item.type === activeFilter;
    const matchesQuery =
      searchQuery.trim().length === 0 ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.snippet.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.collection.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesFilter && matchesQuery;
  });

  const handleSearchSubmit = () => {
    if (searchQuery.trim().length > 0) {
      setAiAnswer(
        `Matched "${searchQuery}" in ${
          filteredItems[0]?.collection ?? "Work"
        } (${filteredItems.length} item${filteredItems.length === 1 ? "" : "s"} found).`
      );
    }
  };

  const handleSelectRecentSearch = (term: string) => {
    setSearchQuery(term);
    const matchCount = items.filter((i) =>
      i.title.toLowerCase().includes(term.toLowerCase())
    ).length;
    setAiAnswer(
      `Found ${matchCount} matching item${matchCount === 1 ? "" : "s"} for "${term}".`
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 90 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5"
      >
        {/* Header */}
        <View className="pb-3 pt-3">
          <AppText className="text-3xl font-bold text-zinc-100">Search</AppText>
          <AppText className="mt-1 text-base text-zinc-400">
            Find notes, links, files, and voice memos
          </AppText>
        </View>

        {/* Search Input */}
        <View className="mb-4">
          <SearchBar
            value={searchQuery}
            onChangeText={(text) => {
              setSearchQuery(text);
              if (text.length === 0) setAiAnswer(null);
            }}
            onSubmit={handleSearchSubmit}
            placeholder="e.g. distributed systems, pitch notes..."
          />
        </View>

        {/* Filter Pills */}
        <View className="mb-5">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  accessibilityLabel={`Filter by ${tab.label}`}
                  accessibilityRole="button"
                  onPress={() => setActiveFilter(tab.key)}
                  className={`mr-2 rounded-lg border px-4 py-2 ${
                    active
                      ? "border-zinc-100 bg-zinc-100"
                      : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                  }`}
                >
                  <AppText
                    className={`text-sm font-bold ${
                      active ? "text-zinc-950" : "text-zinc-400"
                    }`}
                  >
                    {`\u2009${tab.label}\u2002`}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Answer / Summary Card */}
        {aiAnswer ? (
          <View className="mb-5 rounded-xl border border-orbi-primary/40 bg-orbi-card p-4">
            <View className="mb-1.5 flex-row items-center gap-1.5">
              <Ionicons name="sparkles-outline" size={17} color="#A78BFA" />
              <AppText className="text-sm font-bold text-orbi-glow">Summary</AppText>
            </View>
            <AppText className="text-base leading-6 text-zinc-200">{aiAnswer}</AppText>
          </View>
        ) : (
          <Pressable
            accessibilityLabel="Ask across saved items"
            accessibilityRole="button"
            onPress={handleSearchSubmit}
            className="mb-5 flex-row items-center justify-between rounded-xl border border-orbi-border bg-orbi-card p-4 active:bg-orbi-cardHover"
          >
            <View className="flex-1 flex-row items-center gap-3 pr-2">
              <View className="h-10 w-10 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
                <Ionicons name="sparkles-outline" size={19} color="#A78BFA" />
              </View>
              <View className="flex-1">
                <AppText className="text-base font-bold text-zinc-100">
                  Instant answers
                </AppText>
                <AppText className="mt-0.5 text-sm text-zinc-400">
                  Query across your saved memories
                </AppText>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={17} color="#71717A" />
          </Pressable>
        )}

        {/* Search Results or Recent Searches */}
        {searchQuery.trim().length > 0 ? (
          <View>
            <AppText className="mb-3 text-sm font-bold text-zinc-400">
              Results ({filteredItems.length})
            </AppText>

            {filteredItems.length === 0 ? (
              <View className="items-center rounded-xl border border-orbi-border bg-orbi-card p-8">
                <Ionicons name="search-outline" size={24} color="#52525B" />
                <AppText className="mt-2.5 text-base font-bold text-zinc-300">
                  No matching items
                </AppText>
                <AppText className="mt-1 text-center text-sm text-zinc-500">
                  Try broader keywords or clear active filters.
                </AppText>
              </View>
            ) : (
              <View className="gap-2.5">
                {filteredItems.map((item) => (
                  <RecentItemCard
                    key={item.id}
                    item={item}
                    onPress={(item) => {
                      setSelectedItem(item);
                      setDetailModalVisible(true);
                    }}
                  />
                ))}
              </View>
            )}
          </View>
        ) : (
          <View>
            <View className="mb-2.5 flex-row items-center justify-between">
              <AppText className="flex-1 text-sm font-bold text-zinc-400">
                Recent searches
              </AppText>
              {recentSearches.length > 0 && (
                <Pressable
                  accessibilityLabel="Clear recent searches"
                  accessibilityRole="button"
                  onPress={clearRecentSearches}
                  className="min-w-[60px]"
                >
                  <AppText className="w-full text-right text-sm font-bold text-zinc-400">
                    Clear
                  </AppText>
                </Pressable>
              )}
            </View>

            <View className="gap-2">
              {recentSearches.map((search) => (
                <Pressable
                  key={search}
                  accessibilityLabel={`Search for ${search}`}
                  accessibilityRole="button"
                  onPress={() => handleSelectRecentSearch(search)}
                  className="flex-row items-center justify-between rounded-xl border border-orbi-border bg-orbi-card px-4 py-3.5 active:bg-orbi-cardHover"
                >
                  <View className="flex-1 flex-row items-center gap-2.5 pr-2">
                    <Ionicons name="time-outline" size={18} color="#71717A" />
                    <AppText className="flex-1 text-base text-zinc-200">
                      {search}
                    </AppText>
                  </View>
                  <Ionicons name="arrow-up-outline" size={16} color="#71717A" />
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <MemoryDetailModal
        visible={detailModalVisible}
        item={selectedItem}
        onClose={() => setDetailModalVisible(false)}
      />
    </SafeAreaView>
  );
};

export default AISearch;
