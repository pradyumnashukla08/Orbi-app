import { Image } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File, Paths } from "expo-file-system";
import { exportMemories } from "../../config/exportMemories";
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
    avatar,
    userName,
    userEmail,
    accessToken,
    items,
    collections,
    aiProcessedCount,
    setUserProfile,
    recentSearches,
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

  const [exporting, setExporting] = useState(false);
  const [picking, setPicking] = useState(false);

  const changePhoto = async (remove = false) => {
    const account = useUserStore.getState().accountEmail;
    setPicking(true);
    try {
      let next: string | null = null;
      if (!remove) {
        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.65,
          base64: Platform.OS === "web",
        });
        if (result.canceled || account !== useUserStore.getState().accountEmail) return;
        const photo = result.assets[0];
        if (Platform.OS === "web") {
          if (!photo.base64 || photo.base64.length > 1500000) {
            Toast.show({ type: "error", text1: "Choose a photo smaller than 1 MB" });
            return;
          }
          next = "data:" + (photo.mimeType || "image/jpeg") + ";base64," + photo.base64;
        } else {
          const source = new File(photo.uri);
          const target = new File(Paths.document, "orbi-avatar-" + Date.now() + (source.extension || ".jpg"));
          source.copy(target);
          next = target.uri;
        }
      }
      useUserStore.setState({ avatar: next });
      if (Platform.OS !== "web" && avatar?.startsWith(Paths.document.uri + "orbi-avatar-")) {
        const old = new File(avatar);
        if (old.exists) old.delete();
      }
    } catch {
      Toast.show({ type: "error", text1: "Could not update photo", text2: "Check photo access and available space." });
    } finally { setPicking(false); }
  };

  const handleExportData = async () => {
    setExporting(true);
    try {
      const message = await exportMemories(items, collections);
      if (message) Toast.show({ type: "success", text1: message });
    } catch {
      Toast.show({ type: "error", text1: "Export failed", text2: "Check storage space and folder access." });
    } finally { setExporting(false); }
  };

  const openHistory = () => {
    useUserStore.getState().setSearchQuery("");
    router.push({ pathname: "/user/search", params: { history: String(Date.now()) } });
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
                {avatar ? <Image source={{ uri: avatar }} className="h-12 w-12 rounded-full" /> : userName.trim() ? (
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

          <View className="mt-3 flex-row gap-5">
            <Pressable accessibilityRole="button" accessibilityLabel="Choose profile photo" disabled={picking} onPress={() => changePhoto()} className="py-2">
              <AppText className="font-bold text-blue-700">{picking ? "Updating…" : avatar ? "Change photo" : "Add profile photo"}</AppText>
            </Pressable>
            {avatar && <Pressable accessibilityRole="button" accessibilityLabel="Remove profile photo" disabled={picking} onPress={() => changePhoto(true)} className="py-2">
              <AppText className="font-bold text-rose-700">Remove photo</AppText>
            </Pressable>}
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
              disabled={exporting} onPress={handleExportData}
              className="flex-row items-center justify-between border-b border-orbi-border p-4 active:bg-orbi-cardHover"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-bg">
                  <Ionicons name="download-outline" size={18} color="#334155" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-900">
                    {exporting ? "Exporting…" : "Export Memories"}
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-slate-500">
                    JSON with notes, links and file details. Media files excluded.
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>

            <Pressable
              accessibilityLabel="Search History"
              accessibilityRole="button"
              onPress={openHistory}
              className="flex-row items-center justify-between border-b border-orbi-border p-4 active:bg-orbi-cardHover"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <View className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-bg">
                  <Ionicons name="time-outline" size={18} color="#334155" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-900">
                    Search History
                  </AppText>
                  <AppText className="mt-0.5 text-sm text-slate-500">
                    {recentSearches.length} saved · Review or clear searches
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>

            <Pressable
              accessibilityLabel="Privacy and Data Security"
              accessibilityRole="button"
              onPress={() => router.push("/guide?page=security")}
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
                    Search history, screenshots and permissions
                  </AppText>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>

            <Pressable
              accessibilityLabel="Help and Support"
              accessibilityRole="button"
              onPress={() => router.push("/guide?page=help")}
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

        <View className="mb-5 flex-row flex-wrap justify-around">
          <AppText accessibilityRole="link" onPress={() => router.push("/guide?page=terms")} className="py-2 font-semibold text-blue-700">Terms & Conditions</AppText>
          <AppText accessibilityRole="link" onPress={() => router.push("/guide?page=privacy")} className="py-2 font-semibold text-blue-700">Privacy Policy</AppText>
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
