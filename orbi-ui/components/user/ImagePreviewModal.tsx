import { Image, Linking, Modal, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Button from "../common/Button";
import type { SavedImage } from "../../types/image";

type ImagePreviewModalProps = {
  visible: boolean;
  image: SavedImage | null;
  onClose: () => void;
};

const PREVIEWABLE_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"];

const isPreviewableImage = (mimeType: string): boolean =>
  PREVIEWABLE_IMAGE_MIMES.includes(mimeType.toLowerCase());

const getFileLabel = (mimeType: string): { icon: string; badge: string } => {
  const lower = mimeType.toLowerCase();
  if (lower === "application/pdf") return { icon: "📄", badge: "PDF Document" };
  if (lower.startsWith("audio/")) return { icon: "🎙️", badge: "Audio Recording" };
  if (lower.startsWith("video/")) return { icon: "🎬", badge: "Video File" };
  if (lower.startsWith("text/")) return { icon: "📝", badge: "Text Document" };
  return { icon: "📁", badge: mimeType || "Document" };
};

const formatSize = (bytes: number): string => {
  if (!Number.isFinite(bytes)) return "Size unavailable";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const ImagePreviewModal = ({ visible, image, onClose }: ImagePreviewModalProps) => {
  if (!image) return null;

  const isImage = isPreviewableImage(image.mimeType);
  const fileMeta = getFileLabel(image.mimeType);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <SafeAreaView className="flex-1 bg-black/95">
        <View className="flex-row items-center justify-between px-5 py-3">
          <View className="flex-1 pr-3">
            <Text numberOfLines={1} className="text-base font-bold text-white">
              {image.title}
            </Text>
            <Text className="mt-0.5 text-xs text-slate-400">
              {image.collection} • {formatSize(image.size)} •{" "}
              {new Date(image.createdAt).toLocaleDateString()}
            </Text>
          </View>

          <Pressable
            accessibilityLabel="Close preview"
            accessibilityRole="button"
            onPress={onClose}
            className="h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-900"
          >
            <Text className="text-sm font-bold text-slate-300">✕</Text>
          </Pressable>
        </View>

        <View className="flex-1 px-4 pb-6 justify-center">
          {isImage ? (
            <Image
              key="image-preview"
              source={{ uri: image.url }}
              resizeMode="contain"
              accessibilityLabel={image.title}
              className="h-full w-full"
            />
          ) : (
            <View
              key="file-preview"
              className="items-center rounded-3xl border border-orbi-border bg-orbi-card p-7"
            >
              <View className="mb-4 h-20 w-20 items-center justify-center rounded-2xl border border-purple-700/50 bg-purple-950/70">
                <Text className="text-4xl">{fileMeta.icon}</Text>
              </View>
              <Text className="text-center text-base font-bold text-white">
                {image.title}
              </Text>
              <Text className="mt-1.5 text-xs font-semibold text-orbi-glow">
                {fileMeta.badge} • {formatSize(image.size)}
              </Text>
              <Text className="mt-2 text-center text-xs text-slate-400">
                Tap below to open or download this file in your device browser.
              </Text>
              <Button
                title="Open / Download File"
                variant="primary"
                size="md"
                onPress={() => {
                  void Linking.openURL(image.url);
                }}
                className="mt-5 w-full bg-orbi-primary active:bg-orbi-primaryDark border-orbi-glow"
              />
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

export default ImagePreviewModal;
