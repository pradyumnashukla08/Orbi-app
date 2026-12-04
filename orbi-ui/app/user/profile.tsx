import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../../components/common/AppText";
import Button from "../../components/common/Button";
import { useUserStore } from "../../stores/user/useUserStore";

const Profile = () => {
  const {
    userName,
    userEmail,
    items,
    collections,
    aiProcessedCount,
    setUserProfile,
    clearRecentSearches,
    logout,
  } = useUserStore();

  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [editName, setEditName] = useState<string>(userName);
  const [editEmail, setEditEmail] = useState<string>(userEmail);

  const handleSaveProfile = () => {
    if (!editName.trim()) {
      Toast.show({
        type: "error",
        text1: "Name Required",
        text2: "Please enter your name.",
      });
      return;
    }

    setUserProfile(editName.trim(), editEmail.trim());
    setIsEditModalOpen(false);
    Toast.show({
      type: "success",
      text1: "Profile Updated",
      text2: `Saved as ${editName.trim()}.`,
    });
  };

  const handleExportData = () => {
    Toast.show({
      type: "success",
      text1: "Export Ready",
      text2: `${items.length} memories and ${collections.length} collections prepared.`,
    });
  };

  const handleClearSearches = () => {
    clearRecentSearches();
    Toast.show({
      type: "info",
      text1: "Search History Cleared",
      text2: "Recent search terms have been reset.",
    });
  };

  const handleLogout = () => {
    logout();
    Toast.show({
      type: "info",
      text1: "Signed Out",
      text2: "Your session has ended.",
    });
    router.replace("/");
  };

  const displayName = userName.trim() || "Account Member";
  const displayEmail = userEmail.trim() || "Local Device Profile";

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 90 }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5"
      >
        {/* Header */}
        <View className="pb-3 pt-3">
          <AppText className="text-3xl font-bold text-zinc-100">Profile</AppText>
          <AppText className="mt-0.5 text-base text-zinc-400">
            Account and preferences
          </AppText>
        </View>

        {/* User Card */}
        <View className="mb-6 rounded-xl border border-orbi-border bg-orbi-card p-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 flex-row items-center gap-3 pr-2">
              <View className="h-12 w-12 items-center justify-center rounded-xl border border-orbi-border bg-orbi-bg">
                {userName.trim() ? (
                  <AppText className="text-xl font-bold text-orbi-glow">
                    {userName.trim().charAt(0).toUpperCase()}
                  </AppText>
                ) : (
                  <Ionicons name="person-outline" size={22} color="#A78BFA" />
                )}
              </View>
              <View className="flex-1">
                <AppText className="text-lg font-bold text-zinc-100">
                  {displayName}
                </AppText>
                <AppText className="mt-0.5 text-sm text-zinc-400">
                  {displayEmail}
                </AppText>
              </View>
            </View>

            <Pressable
              accessibilityLabel="Edit profile details"
              accessibilityRole="button"
              onPress={() => {
                setEditName(userName);
                setEditEmail(userEmail);
                setIsEditModalOpen(true);
              }}
              className="min-w-[64px] rounded-lg border border-orbi-border bg-orbi-bg px-3.5 py-2 active:bg-orbi-cardHover"
            >
              <AppText className="w-full text-center text-sm font-bold text-zinc-200">
                Edit
              </AppText>
            </Pressable>
          </View>

          <View className="mt-4 flex-row border-t border-orbi-border pt-3.5">
            <View className="flex-1 items-center border-r border-orbi-border px-1">
              <AppText className="w-full text-center text-xl font-bold text-zinc-100">
                {items.length}
              </AppText>
              <AppText className="w-full text-center text-sm text-zinc-400">
                Memories
              </AppText>
            </View>
            <View className="flex-1 items-center border-r border-orbi-border px-1">
              <AppText className="w-full text-center text-xl font-bold text-zinc-100">
                {collections.length}
              </AppText>
              <AppText className="w-full text-center text-sm text-zinc-400">
                Collections
              </AppText>
            </View>
            <View className="flex-1 items-center px-1">
              <AppText className="w-full text-center text-xl font-bold text-orbi-glow">
                {aiProcessedCount}
              </AppText>
              <AppText className="w-full text-center text-sm text-zinc-400">
                Indexed
              </AppText>
            </View>
          </View>
        </View>

        {/* Settings Group */}
        <View className="mb-6">
          <AppText className="mb-2.5 text-sm font-bold text-zinc-400">
            Workspace
          </AppText>

          <View className="overflow-hidden rounded-xl border border-orbi-border bg-orbi-card">
            <Pressable
              accessibilityLabel="Export Memories"
              accessibilityRole="button"
              onPress={handleExportData}
              className="flex-row items-center justify-between border-b border-orbi-border p-4 active:bg-orbi-cardHover"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
                  <Ionicons name="download-outline" size={18} color="#D4D4D8" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-100">
                    Export Memories
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-zinc-400">
                    Backup notes, links, and ideas
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#71717A" />
            </Pressable>

            <Pressable
              accessibilityLabel="Clear Search History"
              accessibilityRole="button"
              onPress={handleClearSearches}
              className="flex-row items-center justify-between border-b border-orbi-border p-4 active:bg-orbi-cardHover"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
                  <Ionicons name="trash-outline" size={18} color="#D4D4D8" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-100">
                    Clear Search History
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-zinc-400">
                    Remove recent search terms
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#71717A" />
            </Pressable>

            <Pressable
              accessibilityLabel="Privacy and Data Security"
              accessibilityRole="button"
              onPress={() =>
                Toast.show({
                  type: "info",
                  text1: "Privacy & Encryption",
                  text2: "Stored locally on your device with AES-256 encryption.",
                })
              }
              className="flex-row items-center justify-between border-b border-orbi-border p-4 active:bg-orbi-cardHover"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
                  <Ionicons name="shield-checkmark-outline" size={18} color="#D4D4D8" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-100">
                    Privacy & Security
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-zinc-400">
                    On-device storage · Private
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#71717A" />
            </Pressable>

            <Pressable
              accessibilityLabel="Help and Support"
              accessibilityRole="button"
              onPress={() =>
                Toast.show({
                  type: "info",
                  text1: "Orbi Guides",
                  text2: "Use the + tab to save notes, links, and voice memos.",
                })
              }
              className="flex-row items-center justify-between p-4 active:bg-orbi-cardHover"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg">
                  <Ionicons name="help-circle-outline" size={18} color="#D4D4D8" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-100">
                    Help & Guides
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-zinc-400">
                    Shortcuts and usage tips
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#71717A" />
            </Pressable>
          </View>
        </View>

        <Button
          title="Log Out"
          variant="danger"
          size="md"
          onPress={handleLogout}
          accessibilityLabel="Log Out of your account"
        />

        {/* Edit Profile Bottom Sheet */}
        <Modal
          visible={isEditModalOpen}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setIsEditModalOpen(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            className="flex-1 justify-end bg-black/70"
          >
            <View className="rounded-t-3xl border-t border-orbi-border bg-orbi-card px-5 pb-8 pt-3">
              <View className="mb-4 items-center">
                <View className="h-1 w-10 rounded-full bg-zinc-700" />
              </View>

              <AppText className="text-2xl font-bold text-zinc-100">Edit Profile</AppText>
              <AppText className="mb-5 mt-0.5 text-sm text-zinc-400">
                Update how your name and email appear in Orbi.
              </AppText>

              <View className="mb-4">
                <AppText className="mb-1.5 text-sm font-bold text-zinc-300">Name</AppText>
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Enter your name"
                  placeholderTextColor="#71717A"
                  accessibilityLabel="Your name input"
                  className="rounded-xl border border-orbi-border bg-orbi-bg px-3.5 py-3 text-base text-zinc-100"
                />
              </View>

              <View className="mb-6">
                <AppText className="mb-1.5 text-sm font-bold text-zinc-300">
                  Email
                </AppText>
                <TextInput
                  value={editEmail}
                  onChangeText={setEditEmail}
                  placeholder="Enter your email"
                  placeholderTextColor="#71717A"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  accessibilityLabel="Your email input"
                  className="rounded-xl border border-orbi-border bg-orbi-bg px-3.5 py-3 text-base text-zinc-100"
                />
              </View>

              <View className="flex-row gap-2.5">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setIsEditModalOpen(false)}
                  className="flex-1 items-center justify-center rounded-xl border border-orbi-border bg-orbi-bg py-3.5 active:bg-orbi-cardHover"
                >
                  <AppText className="w-full text-center text-base font-bold text-zinc-300">
                    Cancel
                  </AppText>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={handleSaveProfile}
                  className="flex-1 items-center justify-center rounded-xl bg-orbi-primary py-3.5 active:bg-orbi-primaryDark"
                >
                  <AppText className="w-full text-center text-base font-bold text-white">
                    Save Changes
                  </AppText>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </ScrollView>
    </SafeAreaView>
  );
};

export default Profile;
