import { useState } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { readAsStringAsync } from "expo-file-system/legacy";
import { useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from "expo-audio";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import Toast from "react-native-toast-message";
import Button from "../../components/common/Button";
import { useUserStore } from "../../stores/user/useUserStore";
import type { CaptureType } from "../../stores/user/useUserStore";
import api from "../../config/api";
import clientCatchError from "../../config/clientCatchError";

const detectImageMimeType = (base64: string, fallback?: string | null): string => {
  if (base64.startsWith("/9j/")) return "image/jpeg";
  if (base64.startsWith("iVBORw0KGgo")) return "image/png";
  if (base64.startsWith("UklGR")) return "image/webp";
  return fallback || "image/jpeg";
};

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const readUriAsBase64 = async (uri: string): Promise<string> => {
  if (Platform.OS !== "web") {
    try {
      return await new File(uri).base64();
    } catch {
      try {
        return await readAsStringAsync(uri, { encoding: "base64" });
      } catch {
        // Fall back to fetch + FileReader for content:// URIs if needed.
      }
    }
  }
  const blob = await (await fetch(uri)).blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(blob);
  });
};


type PendingAsset = {
  title: string;
  collection: string;
  mimeType: string;
  dataUrl: string;
  fileName?: string;
};




const CAPTURE_MODES: { type: CaptureType; label: string; icon: string; color: string }[] = [
  { type: "image", label: "Screenshot", icon: "📸", color: "#818cf8" },
  { type: "link", label: "Link", icon: "🔗", color: "#38bdf8" },
  { type: "note", label: "Note", icon: "📝", color: "#34d399" },
  { type: "file", label: "File", icon: "📁", color: "#fbbf24" },
  { type: "voice", label: "Voice", icon: "🎙️", color: "#f87171" },
];

const Capture = () => {
  const { addItem, collections, accessToken } = useUserStore();
  const [asset, setAsset] = useState<PendingAsset | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [selectedType, setSelectedType] = useState<CaptureType>("note");
  const [title, setTitle] = useState<string>("");
  const [snippet, setSnippet] = useState<string>("");
  const [selectedCollection, setSelectedCollection] = useState<string>(collections[0]?.name ?? "Ideas");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const pickImage = async (): Promise<PendingAsset | null> => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Toast.show({ type: "error", text1: "Permission required", text2: "Gallery permission is needed to choose an image." });
      return null;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
      base64: true,
    });
    const picked = result.canceled ? undefined : result.assets[0];
    if (!picked?.base64) return null;

    const cleanBase64 = picked.base64.replace(/[\r\n\s]/g, "");
    const mimeType = detectImageMimeType(cleanBase64, picked.mimeType);
    const nextAsset: PendingAsset = {
      title: title.trim() || "Captured image",
      collection: selectedCollection,
      mimeType,
      dataUrl: `data:${mimeType};base64,${cleanBase64}`,
      fileName: picked.fileName ?? undefined,
    };
    setAsset(nextAsset);
    return nextAsset;
  };

  const captureImage = async (): Promise<PendingAsset | null> => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Toast.show({ type: "error", text1: "Permission required", text2: "Camera permission is needed to capture an image." });
      return null;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.8,
      base64: true,
    });
    const picked = result.canceled ? undefined : result.assets[0];
    if (!picked?.base64) return null;

    const cleanBase64 = picked.base64.replace(/[\r\n\s]/g, "");
    const mimeType = detectImageMimeType(cleanBase64, picked.mimeType);
    const nextAsset: PendingAsset = {
      title: title.trim() || "Captured image",
      collection: selectedCollection,
      mimeType,
      dataUrl: `data:${mimeType};base64,${cleanBase64}`,
      fileName: picked.fileName ?? undefined,
    };
    setAsset(nextAsset);
    return nextAsset;
  };

  const pickFile = async (): Promise<PendingAsset | null> => {
    const result = await DocumentPicker.getDocumentAsync({
      type: "*/*",
      copyToCacheDirectory: true,
      multiple: false,
      base64: true,
    });
    if (result.canceled) return null;

    const selected = result.assets[0];
    if (typeof selected.size === "number" && selected.size > MAX_UPLOAD_BYTES) {
      Toast.show({
        type: "error",
        text1: "File too large",
        text2: "Maximum supported file size is 8 MB.",
      });
      return null;
    }

    try {
      const rawBase64 = selected.base64?.split(",").pop() ?? await readUriAsBase64(selected.uri);
      const base64 = rawBase64.replace(/[\r\n\s]/g, "");
      if (!base64) {
        Toast.show({
          type: "error",
          text1: "File is empty",
          text2: "Please choose a non-empty file.",
        });
        return null;
      }

      const rawMime = (selected.mimeType || "application/octet-stream").split(";")[0].trim().toLowerCase();
      const mimeType = /^(?:image|audio|video|application|text)\/[a-z0-9.+-]+$/.test(rawMime)
        ? rawMime
        : "application/octet-stream";

      const resolvedTitle = title.trim() || selected.name || "Uploaded file";
      if (!title.trim() && selected.name) {
        setTitle(selected.name);
      }

      const nextAsset: PendingAsset = {
        title: resolvedTitle,
        collection: selectedCollection,
        mimeType,
        dataUrl: `data:${mimeType};base64,${base64}`,
        fileName: selected.name,
      };
      setAsset(nextAsset);
      return nextAsset;
    } catch (error: unknown) {
      const detail = error instanceof Error ? error.message : "Please choose the file again.";
      Toast.show({
        type: "error",
        text1: "File could not be read",
        text2: detail,
      });
      return null;
    }
  };

  const startRecording = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Toast.show({ type: "error", text1: "Permission required", text2: "Microphone permission is needed to record a voice note." });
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
      await setAudioModeAsync({ allowsRecording: false });
      const uri = recorder.uri;
      setRecording(false);
      if (!uri) return;

      let mimeType = "audio/mp4";
      let base64: string;
      if (Platform.OS === "web") {
        const blob = await (await fetch(uri)).blob();
        mimeType = blob.type.split(";")[0] || "audio/webm";
        base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(reader.error);
          reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
          reader.readAsDataURL(blob);
        });
      } else {
        base64 = await new File(uri).base64();
      }
      base64 = base64.replace(/[\r\n\s]/g, "");
      setAsset({
        title: title.trim() || "Voice note",
        collection: selectedCollection,
        mimeType,
        dataUrl: `data:${mimeType};base64,${base64}`,
      });

    } catch {
      setRecording(false);
      Toast.show({
        type: "error",
        text1: "Voice recording failed",
        text2: "The recording could not be saved. Please try again.",
      });
    }
  };

  const handleCapture = async () => {
    if (!title.trim() && selectedType !== "file" && selectedType !== "image") {
      Toast.show({
        type: "error",
        text1: "Title Required",
        text2: "Please enter a title or thought to capture.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      let activeAsset = asset;
      if (selectedType === "image") {
        if (!activeAsset) {
          activeAsset = await pickImage();
          if (!activeAsset) return;
        }
      } else if (selectedType === "file") {
        if (!activeAsset) {
          activeAsset = await pickFile();
          if (!activeAsset) return;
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

      const effectiveTitle = title.trim() || activeAsset?.title || "";
      if (!effectiveTitle) {
        Toast.show({
          type: "error",
          text1: "Title Required",
          text2: "Please enter a title or thought to capture.",
        });
        return;
      }

      let remoteId: string | undefined;
      if (activeAsset) {
        const pending: PendingAsset = { ...activeAsset, title: effectiveTitle, collection: selectedCollection };
        if (!accessToken) throw new Error("Please sign in to upload media.");
        const uploadResponse = await api.post<{ data?: { id?: string } }>("/images", pending, {
          timeout: 60000,
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        remoteId = uploadResponse.data?.data?.id;
      }
      // Simulate intelligent AI summarization & organization delay
      await new Promise((resolve) => setTimeout(resolve, 600));

      addItem({
        title: effectiveTitle,
        type: selectedType,
        snippet:
          snippet.trim() ||
          (activeAsset?.fileName
            ? `${activeAsset.fileName} • Saved in ${selectedCollection}`
            : `Auto-indexed under ${selectedCollection}`),
        collection: selectedCollection,
        tags: ["smart-capture", selectedType.toLowerCase()],
        remoteId,
      });

      Toast.show({
        type: "success",
        text1: "Captured Successfully",
        text2: `Saved into ${selectedCollection} with auto-generated AI tags.`,
      });

      setTitle("");
      setSnippet("");
      setAsset(null);
      setRecording(false);
      router.push("/user");
    } catch (error: unknown) {
      clientCatchError(error);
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
        <View className="flex-row items-center justify-between pb-4 pt-2">
          <View>
            <Text className="text-xl font-bold tracking-tight text-white">Capture Anything</Text>
            <Text className="mt-0.5 text-xs text-slate-400">Save from anywhere, anytime</Text>
          </View>

          <Pressable
            accessibilityLabel="Close capture"
            accessibilityRole="button"
            onPress={() => router.push("/user")}
            className="h-9 w-9 items-center justify-center rounded-full border border-orbi-border bg-orbi-card"
          >
            <Text className="text-sm font-bold text-slate-400">✕</Text>
          </Pressable>
        </View>

        {/* Capture Type Selector Grid */}
        <View className="mb-6 flex-row flex-wrap justify-between gap-2.5">
          {CAPTURE_MODES.map((mode) => {
            const isSelected = selectedType === mode.type;
            return (
              <Pressable
                key={mode.type}
                accessibilityLabel={`Select capture type ${mode.label}`}
                accessibilityRole="button"
                disabled={recording}
                onPress={() => { setAsset(null); setSelectedType(mode.type); }}
                className={`flex-1 min-w-[30%] items-center rounded-2xl border p-3.5 ${
                  isSelected
                    ? "border-orbi-primary bg-orbi-primary/20"
                    : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                }`}
              >
                <Text className="text-2xl mb-1">{mode.icon}</Text>
                <Text
                  className={`text-xs font-semibold ${
                    isSelected ? "text-white" : "text-slate-400"
                  }`}
                >
                  {mode.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Capture Form Input */}
        <View className="mb-6 rounded-2xl border border-orbi-border bg-orbi-card p-4 gap-3.5">
          <View>
            <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Title / Thought
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="What are you capturing?"
              placeholderTextColor="#64748b"
              accessibilityLabel="Capture title"
              className="rounded-xl border border-orbi-border bg-orbi-bg px-3.5 py-2.5 text-sm font-medium text-white"
            />
          </View>

          {selectedType === "image" && (
            <View className="gap-2">
              <View className="flex-row gap-2">
                <Button title="Gallery" variant="secondary" size="md" onPress={pickImage} className="flex-1" />
                <Button title="Camera" variant="secondary" size="md" onPress={captureImage} className="flex-1" />
              </View>
              {asset && (
                <Text className="text-[11px] font-medium text-emerald-400">
                  Image ready{asset.fileName ? `: ${asset.fileName}` : " ✓"}
                </Text>
              )}
            </View>
          )}

          {selectedType === "file" && (
            <View>
              <Button
                title={asset?.fileName ? `Selected: ${asset.fileName}` : "Choose a document"}
                variant="secondary"
                size="md"
                onPress={pickFile}
                className="w-full"
                accessibilityLabel="Choose a document to upload"
              />
              <Text className="mt-1.5 text-[11px] text-slate-500">
                Document access is requested only when you choose a file.
              </Text>
            </View>
          )}

          {selectedType === "note" && (
            <View>
              <Button
                title={asset?.fileName ? `Attached: ${asset.fileName}` : "Attach a file"}
                variant="secondary"
                size="md"
                onPress={pickFile}
                className="w-full"
                accessibilityLabel="Attach a file to this note"
              />
              <Text className="mt-1.5 text-[11px] text-slate-500">
                Attach a document to save alongside your note. File access is requested only when you choose one.
              </Text>
            </View>
          )}

          {selectedType === "voice" && (
            <View>
              <Button
                title={recording ? "Stop recording" : asset ? "Voice note recorded ✓" : "Record voice note"}
                variant="secondary"
                size="md"
                onPress={recording ? stopRecording : startRecording}
                className="w-full"
                accessibilityLabel={recording ? "Stop voice recording" : "Record voice note"}
              />
              <Text className="mt-1.5 text-[11px] text-slate-500">
                Microphone permission is requested before recording or voice analysis.
              </Text>
            </View>
          )}

          <View>
            <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              {selectedType === "link" ? "Paste Link" : selectedType === "note" ? "Note" : "Details"}
            </Text>
            <TextInput
              value={snippet}
              onChangeText={setSnippet}
              placeholder={selectedType === "link" ? "Paste a URL..." : "Type context or notes..."}
              placeholderTextColor="#64748b"
              multiline
              numberOfLines={3}
              accessibilityLabel="Capture details"
              className="rounded-xl border border-orbi-border bg-orbi-bg px-3.5 py-2.5 text-sm font-medium text-white"
            />
          </View>

          {/* Collection Target Selector */}
          <View>
            <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Save To Collection
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
              {collections.map((col) => {
                const isSelected = selectedCollection === col.name;
                return (
                  <Pressable
                    key={col.id}
                    onPress={() => setSelectedCollection(col.name)}
                    className={`mr-2 flex-row items-center gap-1.5 rounded-xl border px-3 py-1.5 ${
                      isSelected
                        ? "border-orbi-primary bg-orbi-primary/30"
                        : "border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
                    }`}
                  >
                    <Text className="text-sm">{col.emoji}</Text>
                    <Text
                      className={`text-xs font-semibold ${
                        isSelected ? "text-white" : "text-slate-400"
                      }`}
                    >
                      {col.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>

        {/* Big Central Tap to Capture CTA Button */}
        <View className="mb-6 items-center">
          <Pressable
            accessibilityLabel="Tap to capture button"
            accessibilityRole="button"
            onPress={handleCapture}
            disabled={isSubmitting}
            className="h-24 w-24 items-center justify-center rounded-full border-4 border-orbi-primary/30 bg-gradient-to-tr from-orbi-primary to-orbi-glow shadow-xl shadow-purple-500/50 active:opacity-80"
          >
            <Text className="text-3xl text-white">✨</Text>
            <Text className="text-[10px] font-bold text-white uppercase mt-0.5">Capture</Text>
          </Pressable>
          <Text className="mt-3 text-xs font-medium text-slate-400">
            Tap to capture or save to your knowledge graph
          </Text>
        </View>

        {/* Smart Capture Feature Banner */}
        <View className="flex-row items-center gap-3 rounded-2xl border border-orbi-border bg-orbi-card p-3.5">
          <View className="h-9 w-9 items-center justify-center rounded-xl bg-purple-950 border border-purple-800/60">
            <Text className="text-base">⚡</Text>
          </View>
          <View className="flex-1">
            <Text className="text-xs font-bold text-white">Smart Auto-Capture</Text>
            <Text className="text-[11px] text-slate-400">
              Auto-organize • AI summaries • Intelligent tagging
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default Capture;
