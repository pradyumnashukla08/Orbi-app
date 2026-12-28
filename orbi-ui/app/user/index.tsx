import { useCallback, useEffect, useState } from "react";
import { BackHandler, Image, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../../components/common/AppText";
import OrbiMark from "../../components/common/OrbiMark";
import SearchBar from "../../components/common/SearchBar";
import RecentItemCard from "../../components/user/RecentItemCard";
import FilePreviewModal, {
  brainItemToPreviewFile,
} from "../../components/user/FilePreviewModal";
import MemoryDetailModal from "../../components/user/MemoryDetailModal";
import QuickCaptureModal from "../../components/user/QuickCaptureModal";
import VoiceAssistantModal from "../../components/user/VoiceAssistantModal";
import type { BrainItem, CaptureType } from "../../stores/user/useUserStore";
import { useUserStore } from "../../stores/user/useUserStore";
import { syncRemoteMemories } from "../../sync/remoteSync";
import type { SavedFile } from "../../types/file";

const QUICK_ACTIONS: {
  type: CaptureType;
  label: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bgClass: string;
}[] = [
  {
    type: "image",
    label: "Image",
    subtitle: "Photo or screenshot",
    icon: "image-outline",
    color: "#2563EB",
    bgClass: "bg-blue-50 border-blue-100",
  },
  {
    type: "link",
    label: "Link",
    subtitle: "Quick bookmark",
    icon: "link-outline",
    color: "#0284C7",
    bgClass: "bg-sky-50 border-sky-100",
  },
  {
    type: "note",
    label: "Note",
    subtitle: "Fast thought",
    icon: "document-text-outline",
    color: "#059669",
    bgClass: "bg-emerald-50 border-emerald-100",
  },
  {
    type: "voice",
    label: "Voice",
    subtitle: "Audio memo",
    icon: "mic-outline",
    color: "#E11D48",
    bgClass: "bg-rose-50 border-rose-100",
  },
];

const getTimeGreeting = (): string => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};

const Home = () => {
  const [selectedItem, setSelectedItem] = useState<BrainItem | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [previewFile, setPreviewFile] = useState<SavedFile | null>(null);
  const [voiceModalVisible, setVoiceModalVisible] = useState(false);
  const [quickCaptureMode, setQuickCaptureMode] = useState<"link" | "note" | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { avatar, userName, items, collections, aiProcessedCount, setSearchQuery, isAuthenticated, hasHydrated, accessToken } =
    useUserStore();


  const openMemory = (item: BrainItem) => {
    const preview = item.type === "link" || item.type === "note" ? null : brainItemToPreviewFile(item);
    if (preview) {
      setPreviewFile(preview);
      return;
    }
    setSelectedItem(item);
    setDetailModalVisible(true);
  };

  useEffect(() => {
    if (hasHydrated && !isAuthenticated) {
      router.replace("/");
    }
  }, [hasHydrated, isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      if (accessToken) {
        void syncRemoteMemories();
      }

      const onBackPress = () => {
        BackHandler.exitApp();
        return true;
      };

      const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress);
      return () => subscription.remove();
    }, [accessToken])
  );

  const handleRefresh = async () => {
    if (!accessToken) return;
    setIsRefreshing(true);
    try {
      await syncRemoteMemories();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleQuickCapture = (type: CaptureType, _label: string) => {
    if (type === "image" || type === "voice") {
      router.push({ pathname: "/user/capture", params: { type } });
      return;
    }

    if (type === "link" || type === "note") {
      setQuickCaptureMode(type);
      return;
    }

    router.push("/user/capture");
  };

  const firstName = userName.trim() ? userName.trim().split(" ")[0] : "";
  const greeting = getTimeGreeting();

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 96 }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor="#2563EB"
            colors={["#2563EB"]}
          />
        }
      >
        {/* Top Brand + Profile Bar */}
        <View className="flex-row items-center justify-between pb-3 pt-3">
          <View className="flex-row items-center gap-2.5">
            <OrbiMark size="sm" />
            <AppText className="text-base font-bold text-zinc-900">Orbi</AppText>
          </View>

          <Pressable
            accessibilityLabel="View profile"
            accessibilityRole="button"
            onPress={() => router.push("/user/profile")}
            className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
          >
            {avatar ? <Image source={{ uri: avatar }} className="h-10 w-10 rounded-full" /> : firstName ? (
              <AppText className="text-base font-bold text-orbi-primary">
                {firstName.charAt(0).toUpperCase()}
              </AppText>
            ) : (
              <Ionicons name="person-outline" size={19} color="#334155" />
            )}
          </Pressable>
        </View>

        {/* Conversational Hero Greeting */}
        <View className="pb-5 pt-2">
          <AppText className="text-3xl font-bold leading-9 text-zinc-900">
            {firstName ? `${greeting}, ${firstName}` : greeting}
          </AppText>
          <AppText className="mt-1 text-base text-slate-600">
            What would you like to remember or find today?
          </AppText>
        </View>

        {/* Copilot-style Pill Prompt / Search Trigger */}
        <View className="mb-4">
          <SearchBar
            isReadOnly={true}
            placeholder="Ask Orbi or search memories..."
            onPress={() => router.push("/user/search")}
            onVoicePress={() => setVoiceModalVisible(true)}
          />
        </View>

        {/* Quick Capture 2x2 Grid */}
        <View className="mb-5">
          <AppText className="mb-2.5 text-sm font-bold text-slate-600">
            Quick capture
          </AppText>
          <View className="flex-row flex-wrap justify-between gap-2.5">
            {QUICK_ACTIONS.map((action) => (
              <Pressable
                key={action.type}
                accessibilityLabel={`Capture ${action.label}`}
                accessibilityRole="button"
                onPress={() => handleQuickCapture(action.type, action.label)}
                className="w-[48%] flex-row items-center gap-3 rounded-2xl border border-orbi-border bg-orbi-card p-3.5 active:bg-orbi-cardHover"
              >
                <View className={`h-10 w-10 items-center justify-center rounded-xl border ${action.bgClass}`}>
                  <Ionicons name={action.icon} size={19} color={action.color} />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-900">
                    {action.label}
                  </AppText>
                  <AppText className="text-xs text-slate-500">
                    {action.subtitle}
                  </AppText>
                </View>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Compact Workspace Stats */}
        <View className="mb-6 flex-row rounded-2xl border border-orbi-border bg-orbi-card py-4">
          <View className="flex-1 items-center border-r border-orbi-border px-1">
            <AppText className="w-full text-center text-xl font-bold text-zinc-900">
              {items.length}
            </AppText>
            <AppText className="mt-0.5 w-full text-center text-sm text-slate-500">
              Memories
            </AppText>
          </View>
          <View className="flex-1 items-center border-r border-orbi-border px-1">
            <AppText className="w-full text-center text-xl font-bold text-zinc-900">
              {collections.length}
            </AppText>
            <AppText className="mt-0.5 w-full text-center text-sm text-slate-500">
              Collections
            </AppText>
          </View>
          <View className="flex-1 items-center px-1">
            <AppText className="w-full text-center text-xl font-bold text-orbi-primary">
              {aiProcessedCount}
            </AppText>
            <AppText className="mt-0.5 w-full text-center text-sm text-slate-500">
              Indexed
            </AppText>
          </View>
        </View>

        {/* Recent Section */}
        <View className="mb-3 flex-row items-center justify-between">
          <AppText className="flex-1 text-lg font-bold text-zinc-900">Recent</AppText>
          <View className="flex-row items-center gap-3">
            <Pressable
              accessibilityLabel="Open saved image gallery"
              accessibilityRole="button"
              onPress={() => router.push("/gallery")}
              className="rounded-full border border-orbi-border bg-orbi-card px-3 py-1 active:bg-orbi-cardHover"
            >
              <AppText className="text-sm font-bold text-zinc-700">Vault</AppText>
            </Pressable>

            <Pressable
              accessibilityLabel="See all collections"
              accessibilityRole="button"
              onPress={() => router.push("/user/collections")}
              className="flex-row items-center gap-1 py-1"
            >
              <AppText className="text-sm font-bold text-orbi-primary">
                {"Collections\u2009"}
              </AppText>
              <Ionicons name="chevron-forward" size={15} color="#2563EB" />
            </Pressable>
          </View>
        </View>

        <View className="gap-2.5">
          {items.map((item) => (
            <RecentItemCard
              key={item.id}
              item={item}
              onPress={openMemory}
            />
          ))}
        </View>
      </ScrollView>

      <FilePreviewModal
        visible={previewFile !== null}
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onDeleted={() => setPreviewFile(null)}
      />

      <MemoryDetailModal
        visible={detailModalVisible}
        item={selectedItem}
        onClose={() => setDetailModalVisible(false)}
      />

      <QuickCaptureModal
        visible={quickCaptureMode !== null}
        mode={quickCaptureMode ?? "link"}
        onClose={() => setQuickCaptureMode(null)}
      />

      <VoiceAssistantModal
        visible={voiceModalVisible}
        onClose={() => setVoiceModalVisible(false)}
        onSelectItem={openMemory}
        onApplyToSearch={(query) => {
          setSearchQuery(query);
          router.push("/user/search");
        }}
      />
    </SafeAreaView>
  );
};

export default Home;
