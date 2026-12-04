import { Tabs, router } from "expo-router";
import { useEffect, useRef } from "react";
import { Platform, Text, View } from "react-native";
import { File } from "expo-file-system";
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
import api from "../../config/api";
import clientCatchError from "../../config/clientCatchError";
import { useUserStore } from "../../stores/user/useUserStore";

type ImageMimeType = "image/jpeg" | "image/png" | "image/webp";

const getImageMimeType = (filename: string): ImageMimeType => {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
};

const UserLayout = () => {
  const { isAuthenticated, hasHydrated } = useUserStore();
  const processingRef = useRef(false);
  const lastAssetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (hasHydrated && !isAuthenticated) {
      router.replace("/");
    }
  }, [hasHydrated, isAuthenticated]);

  useEffect(() => {
    if (Platform.OS === "web" || !hasHydrated || !isAuthenticated) {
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
            text2: "Open Capture → Screenshot to save it to your backend.",
          });
          return;
        }

        if (lastAssetIdRef.current === detected.id) return;

        const token = useUserStore.getState().accessToken;
        if (!token) return;

        const base64 = await new File(detected.uri).base64();
        const mimeType = getImageMimeType(detected.filename);
        const { addItem, collections } = useUserStore.getState();
        const collection =
          collections.find((item) => item.name.toLowerCase() === "screenshots")?.name ??
          "Screenshots";
        const title = `Screenshot ${new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}`;

        await api.post(
          "/images",
          {
            title,
            collection,
            mimeType,
            dataUrl: `data:${mimeType};base64,${base64}`,
          },
          { headers: { Authorization: `Bearer ${token}` } },
        );

        lastAssetIdRef.current = detected.id;
        addItem({
          title,
          type: "image",
          snippet: `Auto-saved screenshot to ${collection}`,
          collection,
          tags: ["screenshot", "auto-capture"],
        });

        Toast.show({
          type: "success",
          text1: "Screenshot saved",
          text2: `Stored securely in ${collection}.`,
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
        clientCatchError(error);
      }
    };

    void setup();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [hasHydrated, isAuthenticated]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#080614",
          borderTopColor: "#262047",
          borderTopWidth: 1,
          height: 65,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarActiveTintColor: "#a855f7",
        tabBarInactiveTintColor: "#64748b",
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 18, color }}>🏠</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 18, color }}>🔍</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="capture"
        options={{
          title: "",
          tabBarIcon: () => (
            <View className="mb-4 h-12 w-12 items-center justify-center rounded-full border-2 border-orbi-bg bg-orbi-primary shadow-lg">
              <Text className="text-2xl font-bold leading-none text-white">+</Text>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="collections"
        options={{
          title: "Collections",
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 18, color }}>🗂️</Text>
          ),
        }}
      />
      <Tabs.Screen
        name="gallery"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 18, color }}>👤</Text>
          ),
        }}
      />
    </Tabs>
  );
};

export default UserLayout;
