import { Tabs, router } from "expo-router";
import { useEffect, useRef } from "react";
import { Platform, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  AssetField,
  MediaSubtype,
  MediaType,
  Query,
  getPermissionsAsync,
  requestPermissionsAsync,
} from "expo-media-library";
import * as ScreenCapture from "expo-screen-capture";
import Toast from "react-native-toast-message";
import clientCatchError from "../../config/clientCatchError";
import { queueMediaCapture } from "../../sync/queue";
import { syncOutbox } from "../../sync/upload";
import { useUserStore } from "../../stores/user/useUserStore";

type ImageMimeType = "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/heic" | "image/heif";

const getImageMimeType = (filename: string): ImageMimeType => {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".heic")) return "image/heic";
  if (lower.endsWith(".heif")) return "image/heif";
  return "image/jpeg";
};

const UserLayout = () => {
  const { isAuthenticated, hasHydrated, autoScreenshots } = useUserStore();
  const processingRef = useRef(false);
  const lastAssetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!isAuthenticated) {
      router.replace("/");
      return;
    }
    void syncOutbox();
  }, [hasHydrated, isAuthenticated]);

  useEffect(() => {
    if (!autoScreenshots || Platform.OS === "web" || !hasHydrated || !isAuthenticated) {
      return;
    }

    let subscription: ReturnType<typeof ScreenCapture.addScreenshotListener> | undefined;
    let cancelled = false;

    const saveDetectedScreenshot = async () => {
      if (processingRef.current) return;
      processingRef.current = true;

      try {
        await new Promise((resolve) => setTimeout(resolve, 800));

        const recent = await new Query()
          .eq(AssetField.MEDIA_TYPE, MediaType.IMAGE)
          .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
          .limit(10)
          .exe();
        const cutoff = Date.now() / 1000 - 30;

        let detected: { id: string; filename: string; uri: string } | null = null;
        for (const candidate of recent) {
          const creationTime = await candidate.getCreationTime();
          if (creationTime === null || creationTime < cutoff) continue;

          const filename = await candidate.getFilename();
          const subtypes =
            Platform.OS === "ios" ? await candidate.getMediaSubtypes() : [];
          if (
            subtypes.includes(MediaSubtype.SCREENSHOT) ||
            /screenshot/i.test(filename)
          ) {
            detected = {
              id: candidate.id,
              filename,
              uri: await candidate.getUri(),
            };
            break;
          }
        }

        if (!detected) {
          Toast.show({
            type: "info",
            text1: "Screenshot detected",
            text2: "Open Capture → Image to save it to your backend.",
          });
          return;
        }

        if (lastAssetIdRef.current === detected.id) return;

        const mimeType = getImageMimeType(detected.filename);
        const { collections } = useUserStore.getState();
        const collection =
          collections.find((item) => item.name.toLowerCase() === "screenshots")?.name ??
          "Screenshots";
        const title = `Screenshot ${new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}`;

        if (cancelled) return;
        await queueMediaCapture({
          title,
          collection,
          type: "image",
          mimeType,
          sourceUri: detected.uri,
          fileName: detected.filename,
          snippet: `Auto-saved screenshot to ${collection}`,
          tags: ["screenshot", "auto-capture"],
        });

        lastAssetIdRef.current = detected.id;

        Toast.show({
          type: "success",
          text1: "Screenshot saved",
          text2: `Stored locally and uploading to ${collection}.`,
        });
      } catch (error: unknown) {
        clientCatchError(error);
      } finally {
        processingRef.current = false;
      }
    };

    const setup = async () => {
      try {
        const screenPermission = await ScreenCapture.getPermissionsAsync();
        const screenGranted = screenPermission.granted
          ? true
          : screenPermission.canAskAgain
            ? (await ScreenCapture.requestPermissionsAsync()).granted
            : false;
        if (!screenGranted || cancelled) return;

        const mediaPermission = await getPermissionsAsync();
        const mediaGranted = mediaPermission.granted
          ? true
          : mediaPermission.canAskAgain
            ? (await requestPermissionsAsync()).granted
            : false;
        if (!mediaGranted || cancelled) return;

        subscription = ScreenCapture.addScreenshotListener(() => {
          void saveDetectedScreenshot();
        });
      } catch (error: unknown) {
        console.warn("[screenshot] Listener setup skipped:", error);
      }
    };

    void setup();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [hasHydrated, isAuthenticated, autoScreenshots]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#FFFFFF",
          borderTopColor: "#E6DFD3",
          borderTopWidth: 1,
          height: 68,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarActiveTintColor: "#2563EB",
        tabBarInactiveTintColor: "#64748B",
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "600",
        },
        tabBarItemStyle: {
          paddingHorizontal: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "home" : "home-outline"}
              size={20}
              color={typeof color === "string" ? color : focused ? "#2563EB" : "#64748B"}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="files"
        options={{
          title: "Files",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "documents" : "documents-outline"}
              size={20}
              color={typeof color === "string" ? color : focused ? "#2563EB" : "#64748B"}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="capture"
        options={{
          title: "",
          tabBarIcon: ({ focused }) => (
            <View
              className={`mt-2 h-11 w-11 items-center justify-center rounded-full border-2 border-sky-200 ${
                focused ? "bg-orbi-primaryDark" : "bg-orbi-primary"
              }`}
            >
              <Ionicons name="add" size={22} color="#FFFFFF" />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="collections"
        options={{
          title: "Collections",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "folder" : "folder-outline"}
              size={20}
              color={typeof color === "string" ? color : focused ? "#2563EB" : "#64748B"}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              size={20}
              color={typeof color === "string" ? color : focused ? "#2563EB" : "#64748B"}
            />
          ),
        }}
      />
      <Tabs.Screen name="search" options={{ href: null }} />
    </Tabs>
  );
};

export default UserLayout;
