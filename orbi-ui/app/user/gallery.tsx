import { useCallback, useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import Button from "../../components/common/Button";
import GallerySkeleton from "../../components/user/GallerySkeleton";
import ImagePreviewModal from "../../components/user/ImagePreviewModal";
import api from "../../config/api";
import clientCatchError from "../../config/clientCatchError";
import { useUserStore } from "../../stores/user/useUserStore";
import type { SavedImage, SavedImagesResponse } from "../../types/image";

const Gallery = () => {
  const accessToken = useUserStore((state) => state.accessToken);
  const [images, setImages] = useState<SavedImage[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [selectedImage, setSelectedImage] = useState<SavedImage | null>(null);

  const loadImages = useCallback(
    async (mode: "initial" | "refresh") => {
      if (!accessToken) {
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      if (mode === "initial") {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }

      try {
        const response = await api.get<SavedImagesResponse>("/images", {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        setImages(response.data.data.images);
        setTotal(response.data.data.total);
      } catch (error: unknown) {
        clientCatchError(error);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [accessToken],
  );

  useFocusEffect(
    useCallback(() => {
      void loadImages("initial");
    }, [loadImages]),
  );

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 90 }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadImages("refresh")}
            tintColor="#a855f7"
            colors={["#a855f7"]}
          />
        }
      >
        <View className="flex-row items-center justify-between pb-4 pt-2">
          <View className="flex-1 flex-row items-center gap-3">
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => router.back()}
              className="h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Text className="text-base text-slate-300">←</Text>
            </Pressable>

            <View className="flex-1">
              <Text className="text-xl font-bold tracking-tight text-white">
                Saved Images
              </Text>
              <Text className="mt-0.5 text-xs text-slate-400">
                {isLoading ? "Loading your gallery..." : `${total} image${total === 1 ? "" : "s"} in your gallery`}
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityLabel="Refresh gallery"
            accessibilityRole="button"
            disabled={isLoading || isRefreshing}
            onPress={() => void loadImages("refresh")}
            className={`h-9 w-9 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card ${
              isLoading || isRefreshing ? "opacity-50" : "active:bg-orbi-cardHover"
            }`}
          >
            <Text className="text-base text-slate-300">⟳</Text>
          </Pressable>
        </View>

        {isLoading ? (
          <GallerySkeleton />
        ) : images.length === 0 ? (
          <View className="items-center rounded-2xl border border-orbi-border bg-orbi-card p-8">
            <View className="mb-3 h-14 w-14 items-center justify-center rounded-2xl border border-purple-800/60 bg-purple-950/70">
              <Text className="text-2xl">🖼️</Text>
            </View>
            <Text className="text-sm font-bold text-white">No saved images yet</Text>
            <Text className="mt-1 text-center text-xs leading-relaxed text-slate-400">
              Capture a screenshot or upload an image from the Capture tab to see it here.
            </Text>
            <Button
              title="Capture an image"
              variant="primary"
              size="md"
              onPress={() => router.push("/user/capture")}
              className="mt-4 bg-orbi-primary active:bg-orbi-primaryDark border-orbi-glow"
            />
          </View>
        ) : (
          <View className="flex-row flex-wrap justify-between gap-y-3">
            {images.map((image) => (
              <Pressable
                key={image.id}
                accessibilityLabel={`Preview ${image.title}`}
                accessibilityRole="button"
                onPress={() => setSelectedImage(image)}
                style={{ width: "48%" }}
                className="overflow-hidden rounded-2xl border border-orbi-border bg-orbi-card active:opacity-80"
              >
                <Image
                  source={{ uri: image.url }}
                  resizeMode="cover"
                  accessibilityLabel={image.title}
                  className="h-32 w-full bg-orbi-bg"
                />
                <View className="p-2.5">
                  <Text numberOfLines={1} className="text-xs font-semibold text-white">
                    {image.title}
                  </Text>
                  <Text numberOfLines={1} className="mt-0.5 text-[11px] text-slate-400">
                    {image.collection} • {new Date(image.createdAt).toLocaleDateString()}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <ImagePreviewModal
        visible={selectedImage !== null}
        image={selectedImage}
        onClose={() => setSelectedImage(null)}
      />
    </SafeAreaView>
  );
};

export default Gallery;
