import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../../components/common/AppText";
import Button from "../../components/common/Button";
import InputField from "../../components/common/InputField";
import api from "../../config/api";
import { useKeyboardHeight } from "../../config/useKeyboardHeight";
import { validateEmail, validateFullName } from "../../config/validation";
import { useUserStore } from "../../stores/user/useUserStore";

const Profile = () => {
  const {
    userName,
    userEmail,
    accessToken,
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
  const [profileErrors, setProfileErrors] = useState<{ name?: string; email?: string }>({});
  const keyboardHeight = useKeyboardHeight();

  const handleSaveProfile = () => {
    const nextErrors = {
      name: validateFullName(editName),
      email: editEmail.trim() ? validateEmail(editEmail) : undefined,
    };
    setProfileErrors(nextErrors);

    if (nextErrors.name || nextErrors.email) {
      Toast.show({
        type: "error",
        text1: "Check Your Profile",
        text2: nextErrors.name || nextErrors.email,
      });
      return;
    }

    setUserProfile(editName.trim(), editEmail.trim());
    setProfileErrors({});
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

  const handleLogout = async () => {
    const token = useUserStore.getState().accessToken;
    if (token) {
      try {
        await api.post("/auth/logout", {}, { headers: { Authorization: `Bearer ${token}` } });
      } catch {
        // Complete local sign-out even if server session already expired
      }
    }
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
          <AppText className="text-3xl font-bold text-zinc-900">Profile</AppText>
          <AppText className="mt-0.5 text-base text-slate-600">
            Account and preferences
          </AppText>
        </View>

        {/* User Card */}
        <View className="mb-6 rounded-3xl border border-orbi-border bg-orbi-card p-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 flex-row items-center gap-3 pr-2">
              <View className="h-12 w-12 items-center justify-center rounded-full border border-blue-200 bg-blue-50">
                {userName.trim() ? (
                  <AppText className="text-xl font-bold text-orbi-primary">
                    {userName.trim().charAt(0).toUpperCase()}
                  </AppText>
                ) : (
                  <Ionicons name="person-outline" size={22} color="#2563EB" />
                )}
              </View>
              <View className="flex-1">
                <AppText className="text-lg font-bold text-zinc-900">
                  {displayName}
                </AppText>
                <AppText className="mt-0.5 text-sm text-slate-500">
                  {displayEmail}
                </AppText>
                {!accessToken ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Sign in to sync with backend"
                    onPress={() => router.push("/login")}
                    className="mt-2 self-start rounded-full border border-blue-200 bg-blue-50 px-3 py-1 active:opacity-80"
                  >
                    <AppText className="text-xs font-bold text-orbi-primary">
                      Sign in to enable cloud sync
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            </View>

            <Pressable
              accessibilityLabel="Edit profile details"
              accessibilityRole="button"
              onPress={() => {
                setEditName(userName);
                setEditEmail(userEmail);
                setProfileErrors({});
                setIsEditModalOpen(true);
              }}
              className="min-w-[64px] rounded-full border border-orbi-border bg-orbi-bg px-3.5 py-2 active:bg-orbi-cardHover"
            >
              <AppText className="w-full text-center text-sm font-bold text-zinc-800">
                Edit
              </AppText>
            </Pressable>
          </View>

          <View className="mt-4 flex-row border-t border-orbi-border pt-3.5">
            <View className="flex-1 items-center border-r border-orbi-border px-1">
              <AppText className="w-full text-center text-xl font-bold text-zinc-900">
                {items.length}
              </AppText>
              <AppText className="w-full text-center text-sm text-slate-500">
                Memories
              </AppText>
            </View>
            <View className="flex-1 items-center border-r border-orbi-border px-1">
              <AppText className="w-full text-center text-xl font-bold text-zinc-900">
                {collections.length}
              </AppText>
              <AppText className="w-full text-center text-sm text-slate-500">
                Collections
              </AppText>
            </View>
            <View className="flex-1 items-center px-1">
              <AppText className="w-full text-center text-xl font-bold text-orbi-primary">
                {aiProcessedCount}
              </AppText>
              <AppText className="w-full text-center text-sm text-slate-500">
                Indexed
              </AppText>
            </View>
          </View>
        </View>

        {/* Workspace Settings */}
        <View className="mb-6">
          <AppText className="mb-2.5 text-sm font-bold text-slate-500">
            Workspace
          </AppText>

          <View className="overflow-hidden rounded-3xl border border-orbi-border bg-orbi-card">
            <Pressable
              accessibilityLabel="Device Files and Permissions"
              accessibilityRole="button"
              onPress={() => router.push("/device-files")}
              className="flex-row items-center justify-between border-b border-orbi-border p-4 active:bg-orbi-cardHover"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-xl border border-blue-100 bg-blue-50">
                  <Ionicons name="phone-portrait-outline" size={18} color="#2563EB" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-900">
                    Device Files & Folders
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-slate-500">
                    Browse phone media and granted folders
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>

            <Pressable
              accessibilityLabel="Export Memories"
              accessibilityRole="button"
              onPress={handleExportData}
              className="flex-row items-center justify-between border-b border-orbi-border p-4 active:bg-orbi-cardHover"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-bg">
                  <Ionicons name="download-outline" size={18} color="#334155" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-900">
                    Export Memories
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-slate-500">
                    Backup notes, links, and items
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>

            <Pressable
              accessibilityLabel="Clear Search History"
              accessibilityRole="button"
              onPress={handleClearSearches}
              className="flex-row items-center justify-between border-b border-orbi-border p-4 active:bg-orbi-cardHover"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-bg">
                  <Ionicons name="trash-outline" size={18} color="#334155" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-900">
                    Clear Search History
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-slate-500">
                    Remove recent query suggestions
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>

            <Pressable
              accessibilityLabel="Privacy and Data Security"
              accessibilityRole="button"
              onPress={() =>
                Toast.show({
                  type: "info",
                  text1: "Privacy & Security",
                  text2: "Your memories are encrypted and stored privately.",
                })
              }
              className="flex-row items-center justify-between border-b border-orbi-border p-4 active:bg-orbi-cardHover"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-bg">
                  <Ionicons name="shield-checkmark-outline" size={18} color="#334155" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-900">
                    Privacy & Security
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-slate-500">
                    On-device storage and encryption
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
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
                <View className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-bg">
                  <Ionicons name="help-circle-outline" size={18} color="#334155" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-900">
                    Help & Guides
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-slate-500">
                    Shortcuts and usage tips
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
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
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={Platform.OS === "android" && keyboardHeight > 0 ? { paddingBottom: keyboardHeight } : undefined}
            className="flex-1 justify-end bg-zinc-950/35"
          >
            <View className="rounded-t-3xl border-t border-orbi-border bg-orbi-card px-5 pb-8 pt-3">
              <View className="mb-4 items-center">
                <View className="h-1 w-10 rounded-full bg-stone-300" />
              </View>

              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" className="max-h-96">
                <AppText className="text-2xl font-bold text-zinc-900">Edit Profile</AppText>
                <AppText className="mb-5 mt-0.5 text-sm text-slate-500">
                  Update how your name and email appear in Orbi.
                </AppText>

                <View className="mb-4">
                  <InputField
                    label="Name"
                    placeholder="Enter your name"
                    value={editName}
                    onChangeText={(text) => {
                      setEditName(text);
                      if (profileErrors.name) {
                        setProfileErrors((prev) => ({ ...prev, name: undefined }));
                      }
                    }}
                    error={profileErrors.name}
                    autoCapitalize="words"
                    accessibilityLabel="Your name input"
                  />
                </View>

                <View className="mb-6">
                  <InputField
                    label="Email"
                    placeholder="Enter your email"
                    value={editEmail}
                    onChangeText={(text) => {
                      setEditEmail(text);
                      if (profileErrors.email) {
                        setProfileErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    error={profileErrors.email}
                    keyboardType="email-address"
                    accessibilityLabel="Your email input"
                  />
                </View>
              </ScrollView>

              <View className="flex-row gap-2.5">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setIsEditModalOpen(false)}
                  className="flex-1 items-center justify-center rounded-full border border-orbi-border bg-orbi-bg py-3.5 active:bg-orbi-cardHover"
                >
                  <AppText className="w-full text-center text-base font-bold text-slate-700">
                    Cancel
                  </AppText>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={handleSaveProfile}
                  className="flex-1 items-center justify-center rounded-full bg-orbi-primary py-3.5 active:bg-orbi-primaryDark"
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
