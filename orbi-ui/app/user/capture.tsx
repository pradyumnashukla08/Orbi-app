import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from "expo-audio";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../../components/common/AppText";
import Button from "../../components/common/Button";
import InputField from "../../components/common/InputField";
import AudioMemoryPlayer from "../../components/user/AudioMemoryPlayer";
import { isPreviewableImage } from "../../components/user/FilePreviewModal";
import clientCatchError from "../../config/clientCatchError";
import { useKeyboardHeight } from "../../config/useKeyboardHeight";
import {
  buildNoteTitle,
  normalizeUrl,
  validateNoteContent,
} from "../../config/validation";
import { useUserStore } from "../../stores/user/useUserStore";
import type { CaptureType } from "../../stores/user/useUserStore";
import { queueMediaCapture } from "../../sync/queue";
import { saveTextMemoryWithSync } from "../../sync/remoteSync";

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

type PendingAsset = {
  title: string;
  collection: string;
  mimeType: string;
  uri: string;
  fileName?: string;
  size?: number;
};

const CAPTURE_MODES: {
  type: CaptureType;
  label: string;
  uploadTitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}[] = [
  {
    type: "note",
    label: "Note",
    uploadTitle: "Upload Note",
    icon: "document-text-outline",
    color: "#059669",
  },
  {
    type: "link",
    label: "Link",
    uploadTitle: "Upload Link",
    icon: "link-outline",
    color: "#0284C7",
  },
  {
    type: "image",
    label: "Image",
    uploadTitle: "Upload Image",
    icon: "image-outline",
    color: "#2563EB",
  },
  {
    type: "file",
    label: "File",
    uploadTitle: "Upload File",
    icon: "document-outline",
    color: "#D97706",
  },
  {
    type: "voice",
    label: "Voice",
    uploadTitle: "Record Audio",
    icon: "mic-outline",
    color: "#E11D48",
  },
];

const Capture = () => {
  const { type: routeType } = useLocalSearchParams<{ type?: string }>();
  const { collections } = useUserStore();
  const [selectedType, setSelectedType] = useState<CaptureType>("image");
  const [asset, setAsset] = useState<PendingAsset | null>(null);
  const [linkUrl, setLinkUrl] = useState<string>("");
  const [noteText, setNoteText] = useState<string>("");
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [selectedCollection, setSelectedCollection] = useState<string>(
    collections[0]?.name ?? "Ideas"
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const noteInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const cardOffsetRef = useRef<number>(0);

  const scrollToInputCard = useCallback(() => {
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, cardOffsetRef.current - 24),
        animated: true,
      });
    }, 80);
  }, []);

  const keyboardHeight = useKeyboardHeight(() => {
    if (selectedType === "link" || selectedType === "note") {
      scrollToInputCard();
    }
  });

  useEffect(() => {
    if (
      !recording &&
      (routeType === "note" ||
        routeType === "link" ||
        routeType === "image" ||
        routeType === "file" ||
        routeType === "voice")
    ) {
      setSelectedType(routeType);
      setAsset(null);
      setUploadError(null);
    }
  }, [recording, routeType]);

  useEffect(() => {
    setPreviewError(false);
    if (asset?.uri) setUploadError(null);
  }, [asset?.uri]);

  const activeMode =
    CAPTURE_MODES.find((mode) => mode.type === selectedType) ?? CAPTURE_MODES[0];

  const handleSelectType = (type: CaptureType) => {
    if (recording) return;
    setSelectedType(type);
    setAsset(null);
    setUploadError(null);
  };

  const pickImage = async (): Promise<PendingAsset | null> => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      const msg = "Gallery permission is needed to choose an image.";
      setUploadError(msg);
      Toast.show({
        type: "error",
        text1: "Permission required",
        text2: msg,
      });
      return null;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    const picked = result.canceled ? undefined : result.assets[0];
    if (!picked?.uri) return null;

    const nextAsset: PendingAsset = {
      title: picked.fileName || "Captured image",
      collection: selectedCollection,
      mimeType:
        picked.mimeType && picked.mimeType !== "image"
          ? picked.mimeType
          : "image/jpeg",
      uri: picked.uri,
      fileName: picked.fileName ?? undefined,
      size: picked.fileSize,
    };
    setAsset(nextAsset);
    return nextAsset;
  };

  const captureImage = async (): Promise<PendingAsset | null> => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      const msg = "Camera permission is needed to capture an image.";
      setUploadError(msg);
      Toast.show({
        type: "error",
        text1: "Permission required",
        text2: msg,
      });
      return null;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    const picked = result.canceled ? undefined : result.assets[0];
    if (!picked?.uri) return null;

    const nextAsset: PendingAsset = {
      title: picked.fileName || "Captured image",
      collection: selectedCollection,
      mimeType:
        picked.mimeType && picked.mimeType !== "image"
          ? picked.mimeType
          : "image/jpeg",
      uri: picked.uri,
      fileName: picked.fileName ?? undefined,
      size: picked.fileSize,
    };
    setAsset(nextAsset);
    return nextAsset;
  };

  const pickFile = async (): Promise<PendingAsset | null> => {
    const result = await DocumentPicker.getDocumentAsync({
      type: "*/*",
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled) return null;

    const selected = result.assets[0];
    if (typeof selected.size === "number" && selected.size > MAX_UPLOAD_BYTES) {
      const msg = "Maximum supported file size is 50 MB.";
      setUploadError(msg);
      Toast.show({
        type: "error",
        text1: "File too large",
        text2: msg,
      });
      return null;
    }

    if (!selected.uri) {
      const msg = "File could not be read. Please choose the file again.";
      setUploadError(msg);
      Toast.show({
        type: "error",
        text1: "File could not be read",
        text2: "Please choose the file again.",
      });
      return null;
    }

    const rawMime = (selected.mimeType || "application/octet-stream").split(";")[0].trim().toLowerCase();
    const mimeType = /^(?:image|audio|video|application|text)\/[a-z0-9.+-]+$/.test(rawMime)
      ? rawMime
      : "application/octet-stream";

    const nextAsset: PendingAsset = {
      title: selected.name || "Uploaded file",
      collection: selectedCollection,
      mimeType,
      uri: selected.uri,
      fileName: selected.name,
      size: selected.size,
    };
    setAsset(nextAsset);
    return nextAsset;
  };

  const startRecording = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Toast.show({
          type: "error",
          text1: "Permission required",
          text2: "Microphone permission is needed to record a voice note.",
        });
        return;
      }

      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
    } catch {
      Toast.show({
        type: "error",
        text1: "Voice recording unavailable",
        text2: "Use a development build with audio support to record voice notes.",
      });
    }
  };

  const stopRecording = async () => {
    if (!recording) return;
    try {
      await recorder.stop();
      setRecording(false);
      const uri = recorder.uri;
      if (!uri) return;

      const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const mimeType = Platform.OS === "web" ? "audio/webm" : "audio/mp4";
      const fileName = `voice-${Date.now()}.${Platform.OS === "web" ? "webm" : "m4a"}`;
      setAsset({
        title: `Voice note ${timestamp}`,
        collection: selectedCollection,
        mimeType,
        uri,
        fileName,
      });
    } catch {
      setRecording(false);
      Toast.show({ type: "error", text1: "Recording failed", text2: "Could not save audio clip." });
    }
  };

  const handleUploadPress = async () => {
    if (selectedType === "image") {
      await pickImage();
      return;
    }
    if (selectedType === "voice") {
      if (recording) {
        await stopRecording();
      } else {
        await startRecording();
      }
      return;
    }
    await pickFile();
  };

  const handleCapture = async () => {
    setIsSubmitting(true);
    try {
      if (selectedType === "link") {
        const normalized = normalizeUrl(linkUrl);
        if (normalized.error || !normalized.url) {
          const msg = normalized.error ?? "Enter a valid URL link.";
          setUploadError(msg);
          Toast.show({
            type: "error",
            text1: "Invalid URL",
            text2: msg,
          });
          return;
        }

        const savedId = await saveTextMemoryWithSync({
          title: normalized.displayTitle || normalized.hostname || "Saved Link",
          collection: selectedCollection,
          text: normalized.url,
          type: "link",
          tags: ["link"],
        });

        const failed = useUserStore.getState().items.find(item => item.id === savedId)?.uploadStatus === "failed";
        Toast.show({
          type: failed ? "info" : "success",
          text1: failed ? "Saved on this device" : "Link Saved",
          text2: failed ? "Cloud upload failed. Your local copy is available." : `Saved to ${selectedCollection}.`,
        });

        Keyboard.dismiss();
        setLinkUrl("");
        setUploadError(null);
        router.push("/user");
        return;
      }

      if (selectedType === "note") {
        const noteError = validateNoteContent(noteText);
        if (noteError) {
          setUploadError(noteError);
          Toast.show({
            type: "error",
            text1: "Note Required",
            text2: noteError,
          });
          return;
        }

        const savedId = await saveTextMemoryWithSync({
          title: buildNoteTitle(noteText),
          collection: selectedCollection,
          text: noteText.trim(),
          type: "note",
          tags: ["note"],
        });

        const failed = useUserStore.getState().items.find(item => item.id === savedId)?.uploadStatus === "failed";
        Toast.show({
          type: failed ? "info" : "success",
          text1: failed ? "Saved on this device" : "Note Saved",
          text2: failed ? "Cloud upload failed. Your local copy is available." : `Saved to ${selectedCollection}.`,
        });

        Keyboard.dismiss();
        setNoteText("");
        noteInputRef.current?.clear();
        setUploadError(null);
        router.push("/user");
        return;
      }

      let activeAsset = asset;
      if (selectedType === "image" && !activeAsset) {
        activeAsset = await pickImage();
        if (!activeAsset) {
          setUploadError((prev) => prev ?? "Select an image from Gallery or Camera before saving.");
          return;
        }
      } else if (selectedType === "file" && !activeAsset) {
        activeAsset = await pickFile();
        if (!activeAsset) {
          setUploadError((prev) => prev ?? "Choose a file from your device before saving.");
          return;
        }
      } else if (selectedType === "voice") {
        if (recording) {
          await stopRecording();
          return;
        }
        if (!activeAsset) {
          await startRecording();
          return;
        }
      }

      if (activeAsset) {
        await queueMediaCapture({
          title: activeAsset.title,
          collection: selectedCollection,
          type: selectedType,
          mimeType: activeAsset.mimeType,
          sourceUri: activeAsset.uri,
          fileName: activeAsset.fileName,
          size: activeAsset.size,
          tags: [selectedType.toLowerCase()],
        });

        Toast.show({
          type: "success",
          text1: "Saved locally",
          text2: `Uploading to ${selectedCollection} in the background.`,
        });
      }

      setAsset(null);
      setRecording(false);
      router.push("/user");
    } catch (error: unknown) {
      clientCatchError(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const showImagePreview = Boolean(
    asset?.uri &&
      isPreviewableImage(asset.mimeType, asset.uri || asset.fileName) &&
      !previewError
  );

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={{
            paddingBottom: 90 + (Platform.OS === "android" ? keyboardHeight : 0),
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          className="flex-1 px-5"
        >
        {/* Header */}
        <View className="flex-row items-center justify-between pb-4 pt-3">
          <View className="flex-1 pr-2">
            <AppText className="text-3xl font-bold text-zinc-900">
              New Memory
            </AppText>
            <AppText className="mt-0.5 text-base text-slate-600">
              Upload content to your workspace
            </AppText>
          </View>

          <Pressable
            accessibilityLabel="Close capture"
            accessibilityRole="button"
            onPress={() => router.push("/user")}
            className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
          >
            <Ionicons name="close" size={20} color="#475569" />
          </Pressable>
        </View>

        {/* Type Selector (2-column grid) */}
        <View className="mb-5">
          <AppText className="mb-2.5 text-sm font-bold text-slate-600">Type</AppText>
          <View className="flex-row flex-wrap gap-2.5">
            {CAPTURE_MODES.map((mode) => {
              const isSelected = selectedType === mode.type;
              return (
                <Pressable
                  key={mode.type}
                  accessibilityLabel={`Select capture type ${mode.label}`}
                  accessibilityRole="button"
                  disabled={recording || isSubmitting}
                  onPress={() => handleSelectType(mode.type)}
                  className={`w-[48%] flex-row items-center gap-2.5 rounded-2xl border px-4 py-3 ${
                    isSelected
                      ? "border-orbi-primary bg-blue-50"
                      : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                  }`}
                >
                  <Ionicons
                    name={mode.icon}
                    size={19}
                    color={isSelected ? "#2563EB" : mode.color}
                  />
                  <AppText
                    className={`flex-1 text-base font-bold ${
                      isSelected ? "text-orbi-primary" : "text-zinc-800"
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
        <View
          onLayout={(e) => {
            cardOffsetRef.current = e.nativeEvent.layout.y;
          }}
          className="mb-5 gap-4 rounded-3xl border border-orbi-border bg-orbi-card p-4"
        >
          {selectedType === "link" ? (
            <View>
              <InputField
                label="Link URL"
                placeholder="https://example.com/article"
                maxLength={8192}
                value={linkUrl}
                onChangeText={(text) => {
                  setLinkUrl(text);
                  if (uploadError) setUploadError(null);
                }}
                onFocus={scrollToInputCard}
                keyboardType="url"
                autoCapitalize="none"
                leftIcon={<Ionicons name="link-outline" size={18} color="#0284C7" />}
                error={uploadError ?? undefined}
              />
              <AppText className="mt-2 text-xs text-slate-500">
                Paste any web URL (https:// is added automatically if omitted).
              </AppText>
            </View>
          ) : selectedType === "note" ? (
            <View>
              <AppText className="mb-2 text-sm font-bold text-slate-700">Note</AppText>
              <TextInput
                ref={noteInputRef}
                maxLength={30000}
                value={noteText}
                onChangeText={(text) => {
                  setNoteText(text);
                  if (uploadError) setUploadError(null);
                }}
                onFocus={scrollToInputCard}
                placeholder="Write a note, idea, or reminder..."
                placeholderTextColor="#94A3B8"
                multiline
                textAlignVertical="top"
                accessibilityLabel="Note content"
                className={`min-h-[140px] rounded-2xl border bg-orbi-bg px-4 py-3.5 text-base text-zinc-900 ${
                  uploadError ? "border-rose-500" : "border-orbi-border"
                }`}
              />
              {uploadError ? (
                <AppText className="mt-2 text-sm text-rose-600">{uploadError}</AppText>
              ) : null}
            </View>
          ) : (
            <View>
              <AppText className="mb-2 text-sm font-bold text-slate-700">Upload</AppText>

              {showImagePreview && asset ? (
                <View className="overflow-hidden rounded-2xl border border-blue-300 bg-orbi-bg">
                  <Image
                    key={asset.uri}
                    source={{ uri: asset.uri }}
                    resizeMode="cover"
                    accessibilityLabel={asset.fileName || "Selected image preview"}
                    style={{ width: "100%", height: 210, borderRadius: 12 }}
                    onError={() => setPreviewError(true)}
                  />
                  <View className="flex-row items-center justify-between border-t border-orbi-border px-3.5 py-2.5">
                    <AppText numberOfLines={1} className="flex-1 pr-2 text-sm font-bold text-emerald-700">
                      {asset.fileName || asset.title}
                    </AppText>
                    <Pressable
                      accessibilityLabel="Remove selected image"
                      accessibilityRole="button"
                      onPress={() => setAsset(null)}
                      className="rounded-full border border-orbi-border bg-orbi-card px-3 py-1 active:bg-orbi-cardHover"
                    >
                      <AppText className="text-xs font-bold text-slate-700">Remove</AppText>
                    </Pressable>
                  </View>
                </View>
              ) : selectedType === "voice" && asset && !recording ? (
                <View className="gap-3 rounded-2xl border border-blue-200 bg-orbi-card p-3">
                  <AudioMemoryPlayer
                    uri={asset.uri}
                    title={asset.fileName || asset.title}
                  />
                  <View className="flex-row gap-2">
                    <Button
                      title="Re-record"
                      variant="secondary"
                      size="sm"
                      onPress={() => {
                        setAsset(null);
                        void startRecording();
                      }}
                      className="flex-1"
                    />
                    <Button
                      title="Remove"
                      variant="secondary"
                      size="sm"
                      onPress={() => setAsset(null)}
                      className="flex-1"
                    />
                  </View>
                </View>
              ) : (
                <Pressable
                  accessibilityLabel={activeMode.uploadTitle}
                  accessibilityRole="button"
                  onPress={() => {
                    void handleUploadPress();
                  }}
                  className={`items-center justify-center rounded-2xl border border-dashed px-4 py-8 active:bg-orbi-cardHover ${
                    asset || recording
                      ? "border-orbi-primary bg-blue-50/70"
                      : "border-orbi-borderLight bg-orbi-bg"
                  }`}
                >
                  <View className="mb-3 h-12 w-12 items-center justify-center rounded-full border border-orbi-border bg-orbi-card">
                    <Ionicons
                      name={
                        recording
                          ? "stop-circle-outline"
                          : asset
                            ? "checkmark-circle-outline"
                            : "cloud-upload-outline"
                      }
                      size={24}
                      color={recording ? "#E11D48" : asset ? "#059669" : activeMode.color}
                    />
                  </View>
                  <AppText className="w-full text-center text-base font-bold text-zinc-900">
                    {recording
                      ? "Recording… Tap to Stop"
                      : asset
                        ? asset.fileName || asset.title
                        : activeMode.uploadTitle}
                  </AppText>
                  <AppText className="mt-1 w-full text-center text-sm text-slate-500">
                    {recording
                      ? "Microphone active"
                      : asset
                        ? "Attached and ready to save"
                        : selectedType === "voice"
                          ? "Tap to record a voice note"
                          : "Tap to choose a file from your device"}
                  </AppText>
                </Pressable>
              )}

              {selectedType === "image" ? (
                <View className="mt-2.5 flex-row gap-2.5">
                  <Button
                    title="Gallery"
                    variant="secondary"
                    size="sm"
                    onPress={() => {
                      void pickImage();
                    }}
                    className="flex-1"
                  />
                  <Button
                    title="Camera"
                    variant="secondary"
                    size="sm"
                    onPress={() => {
                      void captureImage();
                    }}
                    className="flex-1"
                  />
                </View>
              ) : null}

              {uploadError ? (
                <AppText className="mt-2 text-sm text-rose-600">{uploadError}</AppText>
              ) : null}
            </View>
          )}

          {/* Collection Selector */}
          <View>
            <AppText className="mb-2 text-sm font-bold text-slate-700">
              Collection
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
              {collections.map((col) => {
                const isSelected = selectedCollection === col.name;
                return (
                  <Pressable
                    key={col.id}
                    onPress={() => setSelectedCollection(col.name)}
                    className={`mr-2 flex-row items-center gap-2 rounded-full border px-3.5 py-2 ${
                      isSelected
                        ? "border-orbi-primary bg-orbi-primary"
                        : "border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
                    }`}
                  >
                    <View
                      style={{ backgroundColor: isSelected ? "#FFFFFF" : col.accentColor }}
                      className="h-2.5 w-2.5 rounded-full"
                    />
                    <AppText
                      className={`text-sm font-bold ${
                        isSelected ? "text-white" : "text-slate-700"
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

        <Button
          title={selectedType === "link" ? "Save Link" : "Save Memory"}
          variant="primary"
          size="lg"
          isLoading={isSubmitting}
          onPress={() => {
            void handleCapture();
          }}
          accessibilityLabel="Save memory"
        />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default Capture;
