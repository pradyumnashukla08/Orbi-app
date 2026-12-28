import { Linking, Platform, Pressable, ScrollView, Switch, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Toast from "react-native-toast-message";
import AppText from "../components/common/AppText";
import { useUserStore } from "../stores/user/useUserStore";

const pages = {
  terms: {
    title: "Terms & Conditions",
    sections: [
      ["Using Orbi", "Use Orbi to organize your own notes, links and files. Only save or share material you have permission to use. You retain your rights to your content."],
      ["Your account", "Keep sign-in codes private. Do not access someone else’s account, interfere with the service or upload harmful files. Report unexpected account activity to support."],
      ["Processing and search", "By saving content for sync you allow Orbi to store, index and process it to provide the features you use. Automated summaries and answers may be incomplete. Check the original before relying on them."],
      ["Availability and backups", "Offline changes may not reach the server. Keep separate copies of important files. Export Memories includes text and file details only. Features and availability may change."],
      ["Leaving Orbi", "You can stop using Orbi and sign out at any time. To request account deletion or ask about these terms, contact support from your registered email."],
    ],
  },
  privacy: {
    title: "Privacy Policy",
    sections: [
      ["Account and device", "Orbi stores profile details, session tokens, memories and preferences on this device. Your chosen profile photo and recent search list are local. Other people with access to an unlocked device may see this data."],
      ["Data sent to services", "Sign-in uses the API and may use Google or an email delivery service. Saved content, uploads and submitted searches may reach the backend. Depending on server settings, an AI provider may process content for indexing and answers."],
      ["Files and permissions", "All files access lets Android builds read and manage shared storage. Its file list stays in memory. Media and selected folders are indexed locally for browsing. File index sync can send file names, paths, identifiers, sizes and timestamps. Uploading a file sends its contents. Screenshot capture can save and upload screenshots when enabled."],
      ["Your controls", "Manage future indexing sync, screenshot capture and search history under Profile → Privacy & Security. Disabling a setting does not erase existing server copies. Manage camera, microphone and media access in device settings."],
      ["Retention and requests", "Signing out can leave cached account data on this device. Clearing app data can permanently remove unsynced items. Delete individual memories from their details. For server data access, correction or deletion, contact support."],
    ],
  },
  help: {
    title: "Help & Guides",
    sections: [
      ["Save a link or note", "Tap + and choose Link or Note. Paste a website address or write your note, select a collection and tap Save Memory. Open a link from its details using Open website."],
      ["Find a memory", "Tap the Home search bar, enter a phrase and submit. Choose a filter to narrow results. Clear the input to revisit searches or remove history."],
      ["Browse your files", "On Android 11 or later in the Orbi APK, open Files → Allow all files access, enable Orbi and return. For limited access, allow media or pick a folder. Tap a category to filter, pull down to refresh and use the upload icon to save a copy. Only accessible files are shown."],
      ["Export a copy", "Choose Profile → Export Memories. On Android, select a writable folder and allow access. The JSON contains text, collections and file details. Save photos, recordings and videos separately."],
      ["Fix sync problems", "Check your connection, sign in and pull down on Home. Keep local originals until upload succeeds. For missing codes, check spam and request a new code. Never send your password or code to support."],
    ],
  },
  security: {
    title: "Privacy & Security",
    sections: [
      ["Protect your account", "Use a device lock, keep codes private and log out on shared devices. Exports are readable files. Store them in a private folder."],
    ],
  },
};

const Guide = () => {
  const { page } = useLocalSearchParams<{ page: string }>();
  const key = page === "terms" || page === "privacy" || page === "security" ? page : "help";
  const { title, sections } = pages[key];
  const state = useUserStore();
  const settings = [
    ["saveHistory", "Remember searches", "Keep the last 20 submitted searches on this device."],
    ["syncFileIndex", "Sync file index", "Send accessible file names, paths and metadata to Orbi on future scans."],
    ["autoScreenshots", "Save screenshots", "Automatically save screenshots taken while using Orbi. Saved items may upload."],
  ] as const;
  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView className="px-5" contentContainerStyle={{ paddingBottom: 48 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" className="self-start py-4"
          onPress={() => router.canGoBack() ? router.back() : router.replace("/")}>
          <Ionicons name="arrow-back" size={24} color="#2563EB" />
        </Pressable>
        <AppText className="mb-5 text-3xl font-bold text-zinc-900">{title}</AppText>
        {key === "security" && state.isAuthenticated && (
          <View className="mb-5 rounded-3xl border border-orbi-border bg-orbi-card px-4">
            {settings.map(([field, label, hint]) => Platform.OS === "web" && field === "autoScreenshots" ? null : (
              <View key={field} className="flex-row items-center gap-3 border-b border-orbi-border py-4">
                <View className="flex-1">
                  <AppText className="font-bold text-zinc-900">{label}</AppText>
                  <AppText className="mt-1 text-sm leading-5 text-slate-600">{hint}</AppText>
                </View>
                <Switch accessibilityLabel={label} value={state[field]}
                  onValueChange={value => { useUserStore.setState({ [field]: value }); }} />
              </View>
            ))}
            {Platform.OS !== "web" && <AppText accessibilityRole="button" className="py-4 font-bold text-blue-700"
              onPress={() => Linking.openSettings().catch(() => Toast.show({ type: "error", text1: "Open app permissions in device settings" }))}>Manage device permissions</AppText>}
          </View>
        )}
        {sections.map(([heading, body]) => (
          <View key={heading} className="mb-4 rounded-2xl border border-orbi-border bg-orbi-card p-4">
            <AppText className="mb-2 text-lg font-bold text-zinc-900">{heading}</AppText>
            <AppText className="text-base leading-6 text-slate-600">{body}</AppText>
          </View>
        ))}
        <AppText className="mt-2 text-sm font-semibold text-slate-600">Contact support</AppText>
        <AppText selectable accessibilityRole="link" className="py-2 font-semibold text-blue-700"
          onPress={() => Linking.openURL("mailto:orbiinformation@gmail.com").catch(() => Toast.show({ type: "info", text1: "Copy the address into your email app" }))}>
          orbiinformation@gmail.com
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
};

export default Guide;
