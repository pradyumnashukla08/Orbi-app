import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../../components/common/AppText";
import SearchBar from "../../components/common/SearchBar";
import RecentItemCard from "../../components/user/RecentItemCard";
import FilePreviewModal, {
  brainItemToPreviewFile,
} from "../../components/user/FilePreviewModal";
import MemoryDetailModal from "../../components/user/MemoryDetailModal";
import VoiceAssistantModal from "../../components/user/VoiceAssistantModal";
import api from "../../config/api";
import clientCatchError from "../../config/clientCatchError";
import { deviceFileToBrainItem, runLocalAssistantQuery } from "../../config/localAssistant";
import { savedFileToBrainItem } from "../../config/memoryMappers";
import { useKeyboardHeight } from "../../config/useKeyboardHeight";
import { useUserStore } from "../../stores/user/useUserStore";
import { useDeviceFilesStore } from "../../stores/user/useDeviceFilesStore";
import type { BrainItem, CaptureType } from "../../stores/user/useUserStore";
import type { AssistantResponse, SavedFile } from "../../types/file";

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
    collections,
    recentSearches,
    searchQuery,
    setSearchQuery,
    addRecentSearch,
    activeFilter,
    setActiveFilter,
    clearRecentSearches,
    accessToken,
  } = useUserStore();
  const deviceFiles = useDeviceFilesStore((state) => state.sharedFiles ?? state.files);

  const [submittedQuery, setSubmittedQuery] = useState<string>("");
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<BrainItem | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [previewFile, setPreviewFile] = useState<SavedFile | null>(null);
  const [remoteResults, setRemoteResults] = useState<BrainItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [voiceModalVisible, setVoiceModalVisible] = useState(false);

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const searchBarOffsetRef = useRef<number>(0);
  const keyboardHeight = useKeyboardHeight();

  const openMemory = (item: BrainItem) => {
    const preview = item.type === "link" || item.type === "note" ? null : brainItemToPreviewFile(item);
    if (preview) {
      setPreviewFile(preview);
      return;
    }
    setSelectedItem(item);
    setDetailModalVisible(true);
  };

  const { history } = useLocalSearchParams<{ history?: string }>();
  const requestId = useRef(0);
  const activeTerm = submittedQuery.trim();
  const filteredRemoteResults = remoteResults.filter(
    (item) => activeFilter === "all" || item.type === activeFilter
  );
  const localPendingResults = activeTerm
    ? runLocalAssistantQuery({
        queryText: activeTerm,
        items: items.filter((item) => !item.remoteId),
        collections,
        deviceFiles,
      }).matches.filter((item) => activeFilter === "all" || item.type === activeFilter)
    : [];

  const seenResultIds = new Set<string>();
  const displayedItems = [...filteredRemoteResults, ...localPendingResults].filter((item) => {
    if (seenResultIds.has(item.id)) return false;
    seenResultIds.add(item.id);
    return true;
  });

  const runSearch = useCallback(
    async (queryText: string) => {
      const term = queryText.trim();
      if (term.length === 0) {
        setSearchError("Enter a keyword or question to search.");
        return;
      }

      const current = ++requestId.current;
      Keyboard.dismiss();
      setSearchError(null);
      setSubmittedQuery(term);
      setSearchQuery("");
      addRecentSearch(term);

      if (!accessToken) {
        const local = runLocalAssistantQuery({
          queryText: term,
          items,
          collections,
          deviceFiles,
          isOfflineOrSignedOut: true,
        });
        setRemoteResults(local.matches);
        setAiAnswer(local.reply);
        return;
      }

      setIsSearching(true);
      try {
        const response = await api.post<AssistantResponse>(
          "/assistant/ask",
          {
            query: term,
            collections: collections.map((c) => c.name),
          },
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            timeout: 30000,
          }
        );

        if (requestId.current !== current) return;
        const data = response.data.data;
        const mapped = [
          ...data.files.map((file) => savedFileToBrainItem(file, "assistant", items.find(item => item.remoteId === file.id))),
          ...(data.deviceFiles ?? []).map(deviceFileToBrainItem),
        ];

        setRemoteResults(mapped);
        setAiAnswer(data.answer);
      } catch (error: unknown) {
        if (requestId.current !== current) return;
        clientCatchError(error);
        const local = runLocalAssistantQuery({
          queryText: term,
          items,
          collections,
          deviceFiles,
        });
        setRemoteResults(local.matches);
        setAiAnswer(local.reply);
      } finally {
        if (requestId.current === current) setIsSearching(false);
      }
    },
    [accessToken, addRecentSearch, collections, deviceFiles, items, setSearchQuery]
  );

  useFocusEffect(
    useCallback(() => {
      const incoming = useUserStore.getState().searchQuery.trim();
      if (incoming) {
        void runSearch(incoming);
      }
    }, [runSearch])
  );

  useEffect(() => {
    if (keyboardHeight > 0) {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, searchBarOffsetRef.current - 16),
        animated: true,
      });
    }
  }, [keyboardHeight]);

  const handleSearchSubmit = async () => {
    await runSearch(searchQuery);
  };

  const handleSelectRecentSearch = (term: string) => {
    setSearchError(null);
    void runSearch(term);
  };

  const handleClearResults = useCallback(() => {
    requestId.current++;
    setIsSearching(false);
    setSubmittedQuery("");
    setSearchQuery("");
    setAiAnswer(null);
    setRemoteResults([]);
    setSearchError(null);
  }, [setSearchQuery]);

  useEffect(() => {
    if (history) handleClearResults();
  }, [history, handleClearResults]);

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={{
            paddingBottom: 90 + (Platform.OS === "android" ? keyboardHeight : 0),
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          className="flex-1 px-5"
        >
          {/* Header */}
          <View className="flex-row items-center gap-3 pb-3 pt-3">
            <Pressable accessibilityRole="button" accessibilityLabel="Back to home" onPress={() => router.navigate("/user")} className="p-2">
              <Ionicons name="arrow-back" size={22} color="#334155" />
            </Pressable>
            <View className="flex-1">
              <AppText className="text-2xl font-bold text-zinc-900">Ask Orbi</AppText>
              <AppText className="mt-0.5 text-sm text-slate-500">
                Search notes, links, files, and voice memos
              </AppText>
            </View>
          </View>

          {/* Search Input */}
          <View
            className="mb-4"
            onLayout={(e) => {
              searchBarOffsetRef.current = e.nativeEvent.layout.y;
            }}
          >
            <SearchBar
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                if (searchError) setSearchError(null);
              }}
              onFocus={() => {
                setTimeout(() => {
                  scrollViewRef.current?.scrollTo({
                    y: Math.max(0, searchBarOffsetRef.current - 16),
                    animated: true,
                  });
                }, 80);
              }}
              onSubmit={handleSearchSubmit}
              onVoicePress={() => setVoiceModalVisible(true)}
              placeholder="Ask anything in plain language..."
          />
          {searchError ? (
            <AppText className="mt-1.5 text-sm text-rose-600">{searchError}</AppText>
          ) : null}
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
                  className={`mr-2 rounded-full border px-4 py-2 ${
                    active
                      ? "border-orbi-primary bg-orbi-primary"
                      : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                  }`}
                >
                  <AppText
                    className={`text-sm font-bold ${
                      active ? "text-white" : "text-slate-600"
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
          <View className="mb-5 rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
            <View className="mb-1.5 flex-row items-center gap-1.5">
              <Ionicons name="sparkles" size={16} color="#2563EB" />
              <AppText className="text-sm font-bold text-orbi-primary">Orbi Answer</AppText>
            </View>
            <AppText className="text-base leading-6 text-zinc-800">{aiAnswer}</AppText>
          </View>
        ) : (
          <Pressable
            accessibilityLabel="Ask across saved items"
            accessibilityRole="button"
            onPress={handleSearchSubmit}
            className="mb-5 flex-row items-center justify-between rounded-2xl border border-orbi-border bg-orbi-card p-4 active:bg-orbi-cardHover"
          >
            <View className="flex-1 flex-row items-center gap-3 pr-2">
              <View className="h-10 w-10 items-center justify-center rounded-full border border-blue-100 bg-blue-50">
                <Ionicons name="sparkles-outline" size={19} color="#2563EB" />
              </View>
              <View className="flex-1">
                <AppText className="text-base font-bold text-zinc-900">
                  Instant answers
                </AppText>
                <AppText className="mt-0.5 text-sm text-slate-500">
                  Query across your saved memories
                </AppText>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={17} color="#94A3B8" />
          </Pressable>
        )}

        {/* Search Results or Recent Searches */}
        {activeTerm.length > 0 || aiAnswer ? (
          <View>
            <View className="mb-3 flex-row items-center justify-between gap-2">
              <AppText numberOfLines={1} className="flex-1 text-sm font-bold text-slate-500">
                {activeTerm
                  ? `Results for "${activeTerm}" (${displayedItems.length})`
                  : `Results (${displayedItems.length})`}
              </AppText>
              <View className="flex-row items-center gap-2">
                {isSearching ? (
                  <AppText className="text-sm font-bold text-orbi-primary">Asking…</AppText>
                ) : null}
                <Pressable
                  accessibilityLabel="Clear search results"
                  accessibilityRole="button"
                  onPress={handleClearResults}
                  className="rounded-full border border-orbi-border bg-orbi-card px-2.5 py-1 active:bg-orbi-cardHover"
                >
                  <AppText className="text-xs font-bold text-slate-600">Clear</AppText>
                </Pressable>
              </View>
            </View>

            {displayedItems.length === 0 ? (
              <View className="items-center rounded-2xl border border-orbi-border bg-orbi-card p-8">
                <Ionicons name="search-outline" size={24} color="#94A3B8" />
                <AppText className="mt-2.5 text-base font-bold text-zinc-800">
                  {isSearching ? "Searching your vault…" : "No matching items"}
                </AppText>
                <AppText className="mt-1 text-center text-sm text-slate-500">
                  Try broader keywords or clear active filters.
                </AppText>
              </View>
            ) : (
              <View className="gap-2.5">
                {displayedItems.map((item) => (
                  <RecentItemCard
                    key={item.id}
                    item={item}
                    onPress={openMemory}
                  />
                ))}
              </View>
            )}
          </View>
        ) : (
          <View>
            <View className="mb-2.5 flex-row items-center justify-between">
              <AppText className="flex-1 text-sm font-bold text-slate-500">
                Recent prompts & searches
              </AppText>
              {recentSearches.length > 0 && (
                <Pressable
                  accessibilityLabel="Clear recent searches"
                  accessibilityRole="button"
                  onPress={clearRecentSearches}
                  className="min-w-[60px]"
                >
                  <AppText className="w-full text-right text-sm font-bold text-orbi-primary">
                    Clear
                  </AppText>
                </Pressable>
              )}
            </View>

            <View className="gap-2">
              {!recentSearches.length && <AppText className="text-slate-500">No recent searches on this device.</AppText>}
              {recentSearches.map((search) => (
                <View key={search} className="flex-row items-center">
                <Pressable
                  accessibilityLabel={`Search for ${search}`}
                  accessibilityRole="button"
                  onPress={() => handleSelectRecentSearch(search)}
                  className="flex-1 flex-row items-center justify-between rounded-2xl border border-orbi-border bg-orbi-card px-4 py-3.5 active:bg-orbi-cardHover"
                >
                  <View className="flex-1 flex-row items-center gap-2.5 pr-2">
                    <Ionicons name="time-outline" size={18} color="#64748B" />
                    <AppText className="flex-1 text-base text-zinc-800">
                      {search}
                    </AppText>
                  </View>
                  <Ionicons name="arrow-up-outline" size={16} color="#64748B" />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={"Remove " + search} className="p-3"
                  onPress={() => useUserStore.getState().removeRecentSearch(search)}>
                  <Ionicons name="close" size={18} color="#64748B" />
                </Pressable>
                </View>
              ))}
            </View>
          </View>
        )}
        </ScrollView>
      </KeyboardAvoidingView>

      <FilePreviewModal
        visible={previewFile !== null}
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onDeleted={(fileId) => {
          setRemoteResults((prev) =>
            prev.filter(
              (item) =>
                item.id !== fileId &&
                item.remoteId !== fileId &&
                item.id !== `remote-${fileId}`
            )
          );
          setPreviewFile(null);
        }}
      />

      <MemoryDetailModal
        visible={detailModalVisible}
        item={selectedItem}
        onClose={() => setDetailModalVisible(false)}
        onDeleted={(deleted) => {
          const deletedRemoteId =
            deleted.remoteId ??
            (deleted.id.startsWith("remote-") ? deleted.id.slice(7) : undefined);
          setRemoteResults((prev) =>
            prev.filter(
              (item) =>
                item.id !== deleted.id &&
                (!deletedRemoteId ||
                  (item.remoteId !== deletedRemoteId &&
                    item.id !== deletedRemoteId &&
                    item.id !== `remote-${deletedRemoteId}`))
            )
          );
        }}
      />

      <VoiceAssistantModal
        visible={voiceModalVisible}
        onClose={() => setVoiceModalVisible(false)}
        onSelectItem={openMemory}
        onApplyToSearch={(query, answer, results) => {
          requestId.current++;
          setIsSearching(false);
          addRecentSearch(query);
          setSubmittedQuery(query);
          setSearchQuery("");
          setAiAnswer(answer);
          setRemoteResults(results);
          setSearchError(null);
        }}
      />
    </SafeAreaView>
  );
};

export default AISearch;
