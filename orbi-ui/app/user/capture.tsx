import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../../components/common/AppText";
import Button from "../../components/common/Button";
import { useUserStore } from "../../stores/user/useUserStore";
import type { CaptureType } from "../../stores/user/useUserStore";

const CAPTURE_MODES: {
  type: CaptureType;
  label: string;
  uploadTitle: string;
  sampleFile: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}[] = [
  {
    type: "note",
    label: "Note",
    uploadTitle: "Upload Note",
    sampleFile: "Quick_Note.md",
    icon: "document-text-outline",
    color: "#34D399",
  },
  {
    type: "link",
    label: "Link",
    uploadTitle: "Upload Link",
    sampleFile: "Saved_Bookmark.url",
    icon: "link-outline",
    color: "#38BDF8",
  },
  {
    type: "image",
    label: "Image",
    uploadTitle: "Upload Image",
    sampleFile: "Capture_Image.png",
    icon: "image-outline",
    color: "#A78BFA",
  },
  {
    type: "file",
    label: "File",
    uploadTitle: "Upload File",
    sampleFile: "Document_Upload.pdf",
    icon: "document-outline",
    color: "#FBBF24",
  },
  {
    type: "voice",
    label: "Voice",
    uploadTitle: "Upload Audio",
    sampleFile: "Voice_Memo.m4a",
    icon: "mic-outline",
    color: "#FB7185",
  },
];

const Capture = () => {
  const { addItem, collections } = useUserStore();
  const [selectedType, setSelectedType] = useState<CaptureType>("note");
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [selectedCollection, setSelectedCollection] = useState<string>(
    collections[0]?.name ?? "Ideas"
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const activeMode =
    CAPTURE_MODES.find((mode) => mode.type === selectedType) ?? CAPTURE_MODES[0];

  const handleSelectType = (type: CaptureType) => {
    setSelectedType(type);
    setUploadedName(null);
  };

  const handleUploadPress = () => {
    setUploadedName(activeMode.sampleFile);
    Toast.show({
      type: "info",
      text1: "File Attached",
      text2: `${activeMode.sampleFile} ready to save.`,
    });
  };

  const handleCapture = async () => {
    setIsSubmitting(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 400));

      const itemTitle =
        uploadedName ??
        `${activeMode.label} (${new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })})`;

      addItem({
        title: itemTitle,
        type: selectedType,
        snippet: `Uploaded ${activeMode.label.toLowerCase()} in ${selectedCollection}`,
        collection: selectedCollection,
        tags: [selectedType.toLowerCase()],
      });

      Toast.show({
        type: "success",
        text1: "Memory Saved",
        text2: `Added to ${selectedCollection}.`,
      });

      setUploadedName(null);
      router.push("/user");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 90 }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5"
      >
        {/* Header */}
        <View className="flex-row items-center justify-between pb-4 pt-3">
          <View className="flex-1 pr-2">
            <AppText className="text-3xl font-bold text-zinc-100">
              New Memory
            </AppText>
            <AppText className="mt-0.5 text-base text-zinc-400">
              Upload content to your workspace
            </AppText>
          </View>

          <Pressable
            accessibilityLabel="Close capture"
            accessibilityRole="button"
            onPress={() => router.push("/user")}
            className="h-10 w-10 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
          >
            <Ionicons name="close" size={20} color="#A1A1AA" />
          </Pressable>
        </View>

        {/* Type Selector */}
        <View className="mb-5">
          <AppText className="mb-2.5 text-sm font-bold text-zinc-400">Type</AppText>
          <View className="flex-row flex-wrap gap-2.5">
            {CAPTURE_MODES.map((mode) => {
              const isSelected = selectedType === mode.type;
              return (
                <Pressable
                  key={mode.type}
                  accessibilityLabel={`Select capture type ${mode.label}`}
                  accessibilityRole="button"
                  onPress={() => handleSelectType(mode.type)}
                  className={`w-[48%] flex-row items-center gap-2.5 rounded-xl border px-4 py-3 ${
                    isSelected
                      ? "border-orbi-primary bg-orbi-primary/15"
                      : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                  }`}
                >
                  <Ionicons
                    name={mode.icon}
                    size={19}
                    color={isSelected ? "#A78BFA" : mode.color}
                  />
                  <AppText
                    className={`flex-1 text-base font-bold ${
                      isSelected ? "text-zinc-100" : "text-zinc-300"
                    }`}
                  >
                    {mode.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Upload & Collection Card */}
        <View className="mb-5 gap-4 rounded-xl border border-orbi-border bg-orbi-card p-4">
          {/* Upload Dropzone */}
          <View>
            <AppText className="mb-2 text-sm font-bold text-zinc-300">Upload</AppText>
            <Pressable
              accessibilityLabel={activeMode.uploadTitle}
              accessibilityRole="button"
              onPress={handleUploadPress}
              className={`items-center justify-center rounded-xl border border-dashed px-4 py-8 active:bg-orbi-cardHover ${
                uploadedName
                  ? "border-orbi-primary bg-orbi-primary/10"
                  : "border-orbi-borderLight bg-orbi-bg"
              }`}
            >
              <View className="mb-3 h-12 w-12 items-center justify-center rounded-xl border border-orbi-border bg-orbi-card">
                <Ionicons
                  name={uploadedName ? "checkmark-circle-outline" : "cloud-upload-outline"}
                  size={24}
                  color={uploadedName ? "#34D399" : activeMode.color}
                />
              </View>
              <AppText className="w-full text-center text-base font-bold text-zinc-100">
                {uploadedName ?? activeMode.uploadTitle}
              </AppText>
              <AppText className="mt-1 w-full text-center text-sm text-zinc-400">
                {uploadedName
                  ? "Attached and ready to save"
                  : "Tap to choose a file from your device"}
              </AppText>
            </Pressable>
          </View>

          {/* Collection Selector */}
          <View>
            <AppText className="mb-2 text-sm font-bold text-zinc-300">
              Collection
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
              {collections.map((col) => {
                const isSelected = selectedCollection === col.name;
                return (
                  <Pressable
                    key={col.id}
                    onPress={() => setSelectedCollection(col.name)}
                    className={`mr-2 flex-row items-center gap-2 rounded-lg border px-3.5 py-2 ${
                      isSelected
                        ? "border-zinc-100 bg-zinc-100"
                        : "border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
                    }`}
                  >
                    <View
                      style={{ backgroundColor: col.accentColor }}
                      className="h-2.5 w-2.5 rounded-full"
                    />
                    <AppText
                      className={`text-sm font-bold ${
                        isSelected ? "text-zinc-950" : "text-zinc-300"
                      }`}
                    >
                      {`${col.name}\u2002`}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>

        {/* Primary Save Action */}
        <Button
          title="Save Memory"
          variant="primary"
          size="lg"
          isLoading={isSubmitting}
          onPress={handleCapture}
          accessibilityLabel="Save Memory"
        />
      </ScrollView>
    </SafeAreaView>
  );
};

export default Capture;
