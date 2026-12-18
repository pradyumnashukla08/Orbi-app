import { useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { requestRecordingPermissionsAsync } from "expo-audio";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../components/common/AppText";
import Button from "../components/common/Button";
import { useDeviceFilesStore } from "../stores/user/useDeviceFilesStore";
import {
  pickAndGrantFolder,
  requestMediaLibraryAccess,
} from "../sync/deviceScanner";

const TRUST_POINTS: {
  id: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    id: "control",
    title: "Your data, your control",
    subtitle: "You decide what to save, index, and organize.",
    icon: "shield-checkmark-outline",
  },
  {
    id: "security",
    title: "Stored securely",
    subtitle: "Protected with AES-256 end-to-end encryption.",
    icon: "lock-closed-outline",
  },
  {
    id: "private",
    title: "Used only for you",
    subtitle: "Never sold, mined, or shared with third parties.",
    icon: "eye-off-outline",
  },
];

const Permissions = () => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isGrantingFolder, setIsGrantingFolder] = useState<boolean>(false);
  const [permissionStatus, setPermissionStatus] = useState<"idle" | "granted" | "denied">("idle");
  const { grantedFolders } = useDeviceFilesStore();

  const requestMediaPermissions = async () => {
    setIsLoading(true);
    try {
      let cameraGranted = Platform.OS === "web";
      let photosGranted = Platform.OS === "web";
      let storageGranted = Platform.OS === "web";
      let microphoneGranted = false;

      if (Platform.OS !== "web") {
        try {
          cameraGranted = (await ImagePicker.requestCameraPermissionsAsync()).granted;
        } catch {
          cameraGranted = false;
        }
        try {
          photosGranted = (await ImagePicker.requestMediaLibraryPermissionsAsync()).granted;
        } catch {
          photosGranted = false;
        }
        const mediaAccess = await requestMediaLibraryAccess();
        storageGranted = mediaAccess === "granted" || mediaAccess === "limited";
      }

      try {
        microphoneGranted = (await requestRecordingPermissionsAsync()).granted;
      } catch {
        microphoneGranted = true;
        Toast.show({
          type: "info",
          text1: "Voice recording unavailable",
          text2: "Notes and files are available. Use a development build with audio support for voice capture.",
        });
      }

      const granted =
        cameraGranted &&
        photosGranted &&
        storageGranted &&
        microphoneGranted;

      setPermissionStatus(granted ? "granted" : "denied");
      if (granted) {
        Toast.show({
          type: "success",
          text1: "Permissions granted",
          text2: "ORBI can now save the images and voice notes you choose.",
        });
      } else {
        Toast.show({
          type: "info",
          text1: "Partial Permissions",
          text2: "You can still continue and use notes or links anytime.",
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGrantFolder = async () => {
    setIsGrantingFolder(true);
    try {
      const folder = await pickAndGrantFolder();
      if (folder) {
        Toast.show({
          type: "success",
          text1: "Folder Connected",
          text2: `"${folder.name}" files are now searchable in Orbi.`,
        });
      }
    } catch {
      Toast.show({
        type: "error",
        text1: "Folder Access Failed",
        text2: "Could not read the selected folder.",
      });
    } finally {
      setIsGrantingFolder(false);
    }
  };

  const handleContinue = async () => {
    setIsLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));
      Toast.show({
        type: "success",
        text1: "Vault Ready",
        text2: "Your private workspace is configured.",
      });
      router.replace("/user");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40, flexGrow: 1, justifyContent: "space-between" }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-6"
      >
        <View>
          <View className="h-12 justify-center pt-2">
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => router.back()}
              className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Ionicons name="chevron-back" size={20} color="#334155" />
            </Pressable>
          </View>

          <View className="pb-6 pt-6">
            <View className="mb-4 h-12 w-12 items-center justify-center rounded-full border border-blue-200 bg-blue-50">
              <Ionicons name="lock-closed-outline" size={22} color="#2563EB" />
            </View>
            <AppText className="text-3xl font-bold leading-9 text-zinc-900">
              Private by default
            </AppText>
            <AppText className="mt-2 text-base leading-6 text-slate-600">
              Your content stays encrypted and accessible only to you. We only index what you explicitly save.
            </AppText>
          </View>

          <View className="mb-6 gap-3">
            {TRUST_POINTS.map((point) => (
              <View
                key={point.id}
                className="flex-row items-center gap-3.5 rounded-2xl border border-orbi-border bg-orbi-card p-4"
              >
                <View className="h-11 w-11 items-center justify-center rounded-xl border border-blue-100 bg-blue-50">
                  <Ionicons name={point.icon} size={20} color="#2563EB" />
                </View>
                <View className="flex-1">
                  <AppText className="text-base font-bold text-zinc-900">
                    {point.title}
                  </AppText>
                  <AppText className="mt-0.5 text-sm leading-5 text-slate-600">
                    {point.subtitle}
                  </AppText>
                </View>
              </View>
            ))}
          </View>

          <View className="mb-4 rounded-2xl border border-blue-200 bg-orbi-card p-4">
            <AppText className="text-base font-bold text-zinc-900">Phone media & capture</AppText>
            <AppText className="mt-1 text-sm leading-5 text-slate-600">
              Allow photos, videos, audio, camera, and microphone so Orbi can index your media library and capture notes.
            </AppText>
            <Button
              title={permissionStatus === "granted" ? "Media Permissions Allowed" : "Allow Media & Capture"}
              variant="secondary"
              size="md"
              isLoading={isLoading}
              onPress={requestMediaPermissions}
              className="mt-3"
              accessibilityLabel="Allow media and capture permissions"
            />
          </View>

          <View className="mb-6 rounded-2xl border border-orbi-border bg-orbi-card p-4">
            <AppText className="text-base font-bold text-zinc-900">
              Device folders (Downloads & Docs)
            </AppText>
            <AppText className="mt-1 text-sm leading-5 text-slate-600">
              Grant access to folders like Downloads or Documents to browse and search PDFs, archives, and files like Google Files.
            </AppText>
            {grantedFolders.length > 0 ? (
              <AppText className="mt-2 text-xs font-bold text-emerald-700">
                Connected: {grantedFolders.map((f) => f.name).join(", ")}
              </AppText>
            ) : null}
            <Button
              title={grantedFolders.length > 0 ? "Add Another Folder" : "Grant Folder Access"}
              variant="outline"
              size="md"
              isLoading={isGrantingFolder}
              onPress={() => {
                void handleGrantFolder();
              }}
              className="mt-3"
              accessibilityLabel="Grant device folder access"
            />
          </View>
        </View>

        <View className="pt-2">
          <Button
            title="Continue to Workspace"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            onPress={handleContinue}
            accessibilityLabel="Continue to Workspace"
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default Permissions;
