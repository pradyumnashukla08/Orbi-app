import { useCallback, useEffect, useState } from "react";
import { BackHandler, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../../components/common/AppText";
import SearchBar from "../../components/common/SearchBar";
import RecentItemCard from "../../components/user/RecentItemCard";
import MemoryDetailModal from "../../components/user/MemoryDetailModal";
import type { BrainItem, CaptureType } from "../../stores/user/useUserStore";
import { useUserStore } from "../../stores/user/useUserStore";

const QUICK_ACTIONS: {
  type: CaptureType;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}[] = [
  { type: "image", label: "Image", icon: "image-outline", color: "#A78BFA" },
  { type: "link", label: "Link", icon: "link-outline", color: "#38BDF8" },
  { type: "note", label: "Note", icon: "document-text-outline", color: "#34D399" },
  { type: "voice", label: "Voice", icon: "mic-outline", color: "#FB7185" },
];

const Home = () => {
  const [selectedItem, setSelectedItem] = useState<BrainItem | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const { userName, items, collections, aiProcessedCount, addItem, isAuthenticated, hasHydrated } =
    useUserStore();

  useEffect(() => {
    if (hasHydrated && !isAuthenticated) {
      router.replace("/");
    }
  }, [hasHydrated, isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        BackHandler.exitApp();
        return true;
      };

      const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress);
      return () => subscription.remove();
    }, [])
  );

  const handleQuickCapture = (type: CaptureType, label: string) => {
    addItem({
      title: `Quick ${label} Entry`,
      type,
      snippet: `Captured at ${new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })}.`,
      collection: "Ideas",
      tags: ["quick", type],
    });

    Toast.show({
      type: "success",
      text1: `${label} Saved`,
      text2: "Added to Ideas and indexed.",
    });
  };

  const firstName = userName.trim().split(" ")[0];

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 90 }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5"
      >
        {/* Header */}
        <View className="flex-row items-center justify-between pb-4 pt-3">
          <View className="flex-1 pr-3">
            <AppText className="text-sm text-zinc-400">Workspace</AppText>
            <AppText className="mt-0.5 text-3xl font-bold text-zinc-100">
              {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
            </AppText>
          </View>

          <Pressable
            accessibilityLabel="View profile"
            accessibilityRole="button"
            onPress={() => router.push("/user/profile")}
            className="h-11 w-11 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
          >
            {firstName ? (
              <AppText className="text-base font-bold text-zinc-100">
                {firstName.charAt(0).toUpperCase()}
              </AppText>
            ) : (
              <Ionicons name="person-outline" size={20} color="#D4D4D8" />
            )}
          </Pressable>
        </View>

        {/* Search Trigger */}
        <View className="mb-5">
          <SearchBar
            isReadOnly={true}
            placeholder="Search notes, links, and audio..."
            onPress={() => router.push("/user/search")}
          />
        </View>

        {/* Quick Capture Row */}
        <View className="mb-5">
          <AppText className="mb-2.5 text-sm font-bold text-zinc-400">
            Quick capture
          </AppText>
          <View className="flex-row justify-between gap-2.5">
            {QUICK_ACTIONS.map((action) => (
              <Pressable
                key={action.type}
                accessibilityLabel={`Capture ${action.label}`}
                accessibilityRole="button"
                onPress={() => handleQuickCapture(action.type, action.label)}
                className="flex-1 items-center rounded-xl border border-orbi-border bg-orbi-card py-3.5 active:bg-orbi-cardHover"
              >
                <View className="mb-1.5 h-9 w-9 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
                  <Ionicons name={action.icon} size={19} color={action.color} />
                </View>
                <AppText className="w-full text-center text-sm font-bold text-zinc-200">
                  {action.label}
                </AppText>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Compact Workspace Stats */}
        <View className="mb-6 flex-row rounded-xl border border-orbi-border bg-orbi-card py-4">
          <View className="flex-1 items-center border-r border-orbi-border px-1">
            <AppText className="w-full text-center text-xl font-bold text-zinc-100">
              {items.length}
            </AppText>
            <AppText className="mt-0.5 w-full text-center text-sm text-zinc-400">
              Memories
            </AppText>
          </View>
          <View className="flex-1 items-center border-r border-orbi-border px-1">
            <AppText className="w-full text-center text-xl font-bold text-zinc-100">
              {collections.length}
            </AppText>
            <AppText className="mt-0.5 w-full text-center text-sm text-zinc-400">
              Collections
            </AppText>
          </View>
          <View className="flex-1 items-center px-1">
            <AppText className="w-full text-center text-xl font-bold text-orbi-glow">
              {aiProcessedCount}
            </AppText>
            <AppText className="mt-0.5 w-full text-center text-sm text-zinc-400">
              Indexed
            </AppText>
          </View>
        </View>

        {/* Recent Section */}
        <View className="mb-3 flex-row items-center justify-between">
          <AppText className="flex-1 text-lg font-bold text-zinc-100">Recent</AppText>
          <Pressable
            accessibilityLabel="See all collections"
            accessibilityRole="button"
            onPress={() => router.push("/user/collections")}
            className="min-w-[110px] flex-row items-center justify-end gap-1 py-1"
          >
            <AppText className="text-sm font-bold text-zinc-400">
              {"Collections\u2009"}
            </AppText>
            <Ionicons name="chevron-forward" size={15} color="#71717A" />
          </Pressable>
        </View>

        <View className="gap-2.5">
          {items.map((item) => (
            <RecentItemCard
              key={item.id}
              item={item}
              onPress={(selected) => {
                setSelectedItem(selected);
                setDetailModalVisible(true);
              }}
            />
          ))}
        </View>
      </ScrollView>

      <MemoryDetailModal
        visible={detailModalVisible}
        item={selectedItem}
        onClose={() => setDetailModalVisible(false)}
      />
    </SafeAreaView>
  );
};

export default Home;
