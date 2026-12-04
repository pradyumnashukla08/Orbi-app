import { Image, Modal, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { SavedImage } from "../../types/image";

type ImagePreviewModalProps = {
  visible: boolean;
  image: SavedImage | null;
  onClose: () => void;
};

const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const ImagePreviewModal = ({ visible, image, onClose }: ImagePreviewModalProps) => {
  if (!image) return null;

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
            accessibilityLabel="Close image preview"
            accessibilityRole="button"
            onPress={onClose}
            className="h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-900"
          >
            <Text className="text-sm font-bold text-slate-300">✕</Text>
          </Pressable>
        </View>

        <View className="flex-1 px-4 pb-6">
          <Image
            source={{ uri: image.url }}
            resizeMode="contain"
            accessibilityLabel={image.title}
            className="h-full w-full"
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
};

export default ImagePreviewModal;
