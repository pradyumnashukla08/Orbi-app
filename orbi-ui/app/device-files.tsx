import FileActions from "../components/user/FileActions";
import { storage } from "../sync/sharedStorage";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { File, Paths } from "expo-file-system";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, usePathname } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../components/common/AppText";
import Button from "../components/common/Button";
import SearchBar from "../components/common/SearchBar";
import FilePreviewModal, {
  formatFileSize,
  isPreviewableImage,
} from "../components/user/FilePreviewModal";
import { useDeviceFilesStore } from "../stores/user/useDeviceFilesStore";
import type { CaptureType } from "../stores/user/useUserStore";
import {
  pickAndGrantFolder,
  requestMediaLibraryAccess,
  scanAllDeviceSources,
} from "../sync/deviceScanner";
import { queueMediaCapture } from "../sync/queue";
import type { DeviceFileCategory, DeviceFileItem, SavedFile } from "../types/file";

type CategoryMeta = {
  key: DeviceFileCategory;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bgClass: string;
};

const CATEGORIES: CategoryMeta[] = [
  {
    key: "image",
    label: "Images",
    icon: "image-outline",
    color: "#2563EB",
    bgClass: "bg-blue-50 border-blue-100",
  },
  {
    key: "video",
    label: "Videos",
    icon: "videocam-outline",
    color: "#7C3AED",
    bgClass: "bg-violet-50 border-violet-100",
  },
  {
    key: "audio",
    label: "Audio",
    icon: "musical-notes-outline",
    color: "#E11D48",
    bgClass: "bg-rose-50 border-rose-100",
  },
  {
    key: "document",
    label: "Documents",
    icon: "document-text-outline",
    color: "#059669",
    bgClass: "bg-emerald-50 border-emerald-100",
  },
  {
    key: "archive",
    label: "Archives",
    icon: "archive-outline",
    color: "#D97706",
    bgClass: "bg-amber-50 border-amber-100",
  },
  {
    key: "other",
    label: "Other",
    icon: "document-outline",
    color: "#475569",
    bgClass: "bg-slate-100 border-slate-200",
  },
];

const toPreviewSavedFile = (item: DeviceFileItem): SavedFile => ({
  id: item.deviceFileId,
  clientId: null,
  title: item.name,
  collection: item.folderPath,
  mimeType: item.mimeType,
  url: item.uri,
  size: item.size,
  processingStatus: "ready",
  summary: `${item.category} • ${item.folderPath}`,
  tags: [item.category, item.source],
  createdAt: item.modifiedAt,
});

const toCaptureType = (category: DeviceFileCategory): CaptureType => {
  if (category === "image") return "image";
  if (category === "audio") return "voice";
  return "file";
};

const DeviceFilesScreen = () => {
  const isTab = usePathname() === "/user/files";
  const [limit, setLimit] = useState(40);
  const [disk, setDisk] = useState<{ total: number; free: number } | null>(null);
  const {
    files: limitedFiles,
    sharedFiles,
    sharedError,
    grantedFolders,
    mediaPermissionStatus,
    isScanning,
    hydrateDeviceFiles,
    removeGrantedFolder,
    removeDeviceFile,
  } = useDeviceFilesStore();

  const [fullAccess, setFullAccess] = useState(() => Boolean(storage?.hasAccess()));
  const [opening, setOpening] = useState(false);
  const files = fullAccess && sharedFiles ? sharedFiles : limitedFiles;
  useEffect(() => {
    if (!storage) return;
    const refreshAccess = () => {
      const allowed = Boolean(storage?.hasAccess());
      setFullAccess(allowed);
      if (!allowed) setSelectedPreview(null);
      if (allowed !== Boolean(useDeviceFilesStore.getState().sharedFiles)) void scanAllDeviceSources();
    };
    refreshAccess();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") refreshAccess();
    });
    return () => subscription.remove();
  }, []);

  const openStorageSettings = async () => {
    if (!storage) return;
    setOpening(true);
    try {
      await storage.openSettings();
    } catch {
      Toast.show({ type: "error", text1: "Open Android Settings", text2: "Choose Special app access → All files access → Orbi." });
    } finally { setOpening(false); }
  };

  const [activeCategory, setActiveCategory] = useState<"all" | DeviceFileCategory>("all");
  const [query, setQuery] = useState("");
  const [actions, setActions] = useState<DeviceFileItem | null>(null);
  const [selectedPreview, setSelectedPreview] = useState<SavedFile | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    void hydrateDeviceFiles();
  }, [hydrateDeviceFiles]);

  const stats = useMemo(() => {
    const byCat: Record<DeviceFileCategory, { count: number; bytes: number }> = {
      image: { count: 0, bytes: 0 },
      video: { count: 0, bytes: 0 },
      audio: { count: 0, bytes: 0 },
      document: { count: 0, bytes: 0 },
      archive: { count: 0, bytes: 0 },
      other: { count: 0, bytes: 0 },
    };
    let totalBytes = 0;
    for (const file of files) {
      byCat[file.category].count += 1;
      byCat[file.category].bytes += file.size || 0;
      totalBytes += file.size || 0;
    }
    return { byCat, totalBytes };
  }, [files]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    try {
      const total = Paths.totalDiskSpace;
      if (total > 0) setDisk({ total, free: Paths.availableDiskSpace });
    } catch { setDisk(null); }
  }, [files]);
  useEffect(() => setLimit(40), [activeCategory, query]);

  const filteredFiles = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed && activeCategory === "all") return files;
    return files
      .filter((item) => {
        if (activeCategory !== "all" && item.category !== activeCategory) return false;
        if (!trimmed) return true;
        return (
          item.name.toLowerCase().includes(trimmed) ||
          item.folderPath.toLowerCase().includes(trimmed) ||
          item.mimeType.toLowerCase().includes(trimmed)
        );
      });
  }, [files, activeCategory, query]);

  const handleGrantMedia = async () => {
    const status = await requestMediaLibraryAccess();
    if (status === "granted" || status === "limited") {
      Toast.show({
        type: "success",
        text1: "Media Access Granted",
        text2: "Scanning photos, videos, and audio on your device.",
      });
    } else {
      Toast.show({
        type: "info",
        text1: "Permission Needed",
        text2: "Enable media access in settings or grant a folder below.",
      });
    }
  };

  const handleAddFolder = async () => {
    try {
      const folder = await pickAndGrantFolder();
      if (folder) {
        Toast.show({
          type: "success",
          text1: "Folder Connected",
          text2: `Indexed files from "${folder.name}".`,
        });
      }
    } catch {
      Toast.show({
        type: "error",
        text1: "Folder Error",
        text2: "Could not access the selected folder.",
      });
    }
  };

  const openExternal = async (item: DeviceFileItem) => {
    try {
      if (item.source === "shared" && storage) await storage.sendFile(item.uri, item.mimeType, false);
      else await Linking.openURL(item.uri);
    } catch {
      Toast.show({ type: "info", text1: "No compatible viewer available", text2: "Check file access or try another app." });
    }
  };

  const handleOpenFile = async (item: DeviceFileItem) => {
    if (isPreviewableImage(item.mimeType)) {
      setSelectedPreview(toPreviewSavedFile(item));
      return;
    }

    if (item.source === "shared") return openExternal(item);
    if (Platform.OS !== "web") {
      try {
        const fileRef = new File(item.uri);
        const canNativePreview = await fileRef.canPreview({ mimeType: item.mimeType });
        if (canNativePreview) {
          await fileRef.preview({ mimeType: item.mimeType, title: item.name });
          return;
        }
      } catch {
        // Fall through to FilePreviewModal or browser link
      }
    }

    setSelectedPreview(toPreviewSavedFile(item));
  };

  const handleSaveToCloud = async (item: DeviceFileItem) => {
    if (savingId) return;
    setSavingId(item.deviceFileId);
    try {
      const targetCollection =
        item.category === "document"
          ? "Work"
          : item.category === "image"
            ? "Screenshots"
            : "Personal";

      await queueMediaCapture({
        title: item.name,
        collection: targetCollection,
        type: toCaptureType(item.category),
        mimeType: item.mimeType,
        sourceUri: item.uri,
        fileName: item.name,
        size: item.size,
        snippet: `Saved from ${item.folderPath}`,
        tags: ["device-file", item.category],
      });

      Toast.show({
        type: "success",
        text1: "Queued for Cloud Vault",
        text2: `"${item.name}" is uploading to ${targetCollection}.`,
      });
    } catch {
      Toast.show({
        type: "error",
        text1: "Save Failed",
        text2: `Could not queue "${item.name}". Try opening or picking it again.`,
      });
    } finally {
      setSavingId(null);
    }
  };

  const hasMediaAccess =
    mediaPermissionStatus === "granted" || mediaPermissionStatus === "limited";

  return (
    <SafeAreaView className="flex-1 bg-orbi-bg">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 96 }}
        showsVerticalScrollIndicator={false}
        className="flex-1 px-5"
        refreshControl={
          <RefreshControl
            refreshing={isScanning}
            onRefresh={() => void scanAllDeviceSources()}
            tintColor="#2563EB"
            colors={["#2563EB"]}
          />
        }
      >
        {/* Header */}
        <View className="flex-row items-center justify-between pb-4 pt-2">
          <View className="flex-1 flex-row items-center gap-3 pr-2">
            {!isTab && <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => router.back()}
              className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            >
              <Ionicons name="chevron-back" size={18} color="#334155" />
            </Pressable>}

            <View className="flex-1">
              <AppText className="text-2xl font-bold text-zinc-900">Device Files</AppText>
              <AppText className="mt-0.5 text-sm text-slate-500">
                {isScanning
                  ? "Scanning device files…"
                  : `${files.length} indexed • ${formatFileSize(stats.totalBytes)}`}
              </AppText>
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            {!fullAccess && <Pressable
              accessibilityLabel="Grant folder access"
              accessibilityRole="button"
              onPress={() => void handleAddFolder()}
              className="h-10 flex-row items-center gap-1 rounded-full border border-orbi-border bg-orbi-card px-3 active:bg-orbi-cardHover"
            >
              <Ionicons name="folder-open-outline" size={16} color="#2563EB" />
              <AppText className="text-xs font-bold text-orbi-primary">Folder</AppText>
            </Pressable>}

            <Pressable
              accessibilityLabel="Rescan device files"
              accessibilityRole="button"
              disabled={isScanning}
              onPress={() => void scanAllDeviceSources()}
              className={`h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover ${
                isScanning ? "opacity-50" : ""
              }`}
            >
              {isScanning ? (
                <ActivityIndicator size="small" color="#2563EB" />
              ) : (
                <Ionicons name="refresh-outline" size={18} color="#334155" />
              )}
            </Pressable>
          </View>
        </View>

        {disk && (
          <View className="mb-4 rounded-3xl bg-blue-50 p-4">
            <AppText className="font-bold text-zinc-900">Device storage</AppText>
            <View className="my-3 h-2 overflow-hidden rounded-full bg-blue-100">
              <View className="h-full rounded-full bg-blue-600" style={{ width: `${100 * (1 - disk.free / disk.total)}%` }} />
            </View>
            <AppText className="text-sm text-slate-600">{formatFileSize(disk.free)} free of {formatFileSize(disk.total)}</AppText>
          </View>
        )}
        {storage && (
          <View className="mb-4 rounded-3xl border border-blue-200 bg-blue-50 p-4">
            <AppText className="text-base font-bold text-zinc-900">
              {fullAccess ? "All files access enabled" : "Browse shared storage"}
            </AppText>
            <AppText className="mb-3 mt-1 text-sm leading-5 text-slate-600">
              {fullAccess
                ? "Shared files are indexed locally. Private app folders are excluded."
                : "Android will let Orbi read and manage shared files, including Downloads and Documents. Enable All files access in Settings, then return here to scan."}
            </AppText>
            <Button title={fullAccess ? "Manage access" : "Allow all files access"}
              accessibilityLabel="Manage all files access" variant={fullAccess ? "secondary" : "primary"}
              size="sm" isLoading={opening} onPress={openStorageSettings} />
            {sharedError && fullAccess && <AppText className="mt-2 text-sm text-rose-700">Scan failed. Check permissions and tap refresh.</AppText>}
          </View>
        )}
        {/* Access Setup Banner */}
        {!fullAccess && ((!hasMediaAccess && Platform.OS !== "web") || grantedFolders.length === 0) ? (
          <View className="mb-5 rounded-3xl border border-blue-200 bg-blue-50/70 p-4">
            <AppText className="text-base font-bold text-zinc-900">
              {storage ? "Choose limited access instead" : "Browse media and selected folders"}
            </AppText>
            <AppText className="mt-1 text-sm leading-5 text-slate-600">
              {Platform.OS === "web"
                ? "Select local files from your computer to preview, search, or back up to Orbi."
                : Platform.OS === "android" && !storage && Number(Platform.Version) >= 30
                  ? "This build supports media and selected folders. Install the updated Orbi APK for all files access."
                  : "Allow media or choose specific folders to browse."}
            </AppText>
            <View className="mt-3 flex-row flex-wrap gap-2">
              {Platform.OS !== "web" && !hasMediaAccess ? (
                <Button
                  title="Allow Media Library"
                  variant="primary"
                  size="sm"
                  onPress={() => void handleGrantMedia()}
                  accessibilityLabel="Allow media library access"
                />
              ) : null}
              <Button
                title={
                  Platform.OS === "web"
                    ? "Choose Local Files"
                    : grantedFolders.length > 0
                      ? "Add Another Folder"
                      : "Grant Folder Access"
                }
                variant={Platform.OS === "web" || hasMediaAccess ? "primary" : "secondary"}
                size="sm"
                onPress={() => void handleAddFolder()}
                accessibilityLabel="Grant folder access"
              />
            </View>
          </View>
        ) : null}

        {/* Granted Folders Chips */}
        {!fullAccess && grantedFolders.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4 flex-row">
            {grantedFolders.map((folder) => (
              <View
                key={folder.uri}
                className="mr-2 flex-row items-center gap-2 rounded-full border border-orbi-border bg-orbi-card px-3 py-1.5"
              >
                <Ionicons name="folder" size={14} color="#2563EB" />
                <AppText className="text-xs font-bold text-zinc-800">{folder.name}</AppText>
                {typeof folder.itemCount === "number" ? (
                  <AppText className="text-xs text-slate-500">({folder.itemCount})</AppText>
                ) : null}
                <Pressable
                  accessibilityLabel={`Remove folder ${folder.name}`}
                  onPress={() => removeGrantedFolder(folder.uri)}
                  className="pl-1"
                >
                  <Ionicons name="close-circle" size={15} color="#94A3B8" />
                </Pressable>
              </View>
            ))}
          </ScrollView>
        ) : null}

        {/* Search Bar */}
        <View className="mb-4">
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Search phone files, folders, PDFs..."
          />
        </View>

        {/* Google-Files-Style Category Grid (when All + no search query) */}
        {activeCategory === "all" && !query.trim() ? (
          <View className="mb-5">
            <AppText className="mb-2.5 text-sm font-bold text-slate-600">
              Categories
            </AppText>
            <View className="flex-row flex-wrap justify-between gap-2.5">
              {CATEGORIES.map((cat) => {
                const stat = stats.byCat[cat.key];
                return (
                  <Pressable
                    key={cat.key}
                    accessibilityLabel={`Filter ${cat.label}`}
                    accessibilityRole="button"
                    onPress={() => setActiveCategory(cat.key)}
                    className="w-[48%] flex-row items-center gap-2 rounded-2xl border border-orbi-border bg-orbi-card p-2.5 active:bg-orbi-cardHover"
                  >
                    <View
                      className={`h-10 w-10 items-center justify-center rounded-xl border ${cat.bgClass}`}
                    >
                      <Ionicons name={cat.icon} size={19} color={cat.color} />
                    </View>
                    <View className="flex-1">
                      <AppText numberOfLines={1} adjustsFontSizeToFit className="text-sm font-bold text-zinc-900">
                        {cat.label}
                      </AppText>
                      <AppText className="text-xs text-slate-500">
                        {stat.count} • {formatFileSize(stat.bytes)}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Category Filter Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4 flex-row">
          <Pressable
            accessibilityRole="button"
            onPress={() => setActiveCategory("all")}
            className={`mr-2 rounded-full border px-4 py-2 ${
              activeCategory === "all"
                ? "border-orbi-primary bg-orbi-primary"
                : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
            }`}
          >
            <AppText
              className={`text-sm font-bold ${
                activeCategory === "all" ? "text-white" : "text-slate-600"
              }`}
            >
              {"\u2009All\u2002"}
            </AppText>
          </Pressable>
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.key;
            return (
              <Pressable
                key={cat.key}
                accessibilityRole="button"
                onPress={() => setActiveCategory(cat.key)}
                className={`mr-2 rounded-full border px-4 py-2 ${
                  active
                    ? "border-orbi-primary bg-orbi-primary"
                    : "border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
                }`}
              >
                <AppText
                  className={`text-sm font-bold ${active ? "text-white" : "text-slate-600"}`}
                >
                  {`\u2009${cat.label}\u2002`}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Indexed File List */}
        <AppText className="mb-2.5 text-sm font-bold text-slate-600">
          {filteredFiles.length > 0
            ? "Recent files (" + filteredFiles.length + ")"
            : "Files"}
        </AppText>

        {filteredFiles.length === 0 ? (
          <View className="items-center rounded-3xl border border-orbi-border bg-orbi-card p-8">
            <Ionicons name="folder-open-outline" size={28} color="#94A3B8" />
            <AppText className="mt-2.5 text-base font-bold text-zinc-900">
              {isScanning ? "Scanning storage…" : files.length ? "No matching files" : "No device files indexed yet"}
            </AppText>
            <AppText className="mt-1 text-center text-sm text-slate-500">
              {isScanning ? "Large libraries can take a moment." : files.length ? "Try a different keyword or category." : fullAccess ? "Pull down to scan again." : "Allow media or folder access to see files here."}
            </AppText>
          </View>
        ) : (
          <View className="gap-2.5">
            {filteredFiles.slice(0, limit).map((item) => {
              const meta =
                CATEGORIES.find((c) => c.key === item.category) ?? CATEGORIES[5];
              const showThumb =
                isPreviewableImage(item.mimeType, item.uri || item.name) &&
                !failedThumbIds[item.deviceFileId];
              const isSaving = savingId === item.deviceFileId;

              return (
                <Pressable
                  key={item.deviceFileId}
                  accessibilityLabel={`Open ${item.name}`}
                  accessibilityRole="button"
                  onLongPress={() => setActions(item)}
                  onPress={() => void handleOpenFile(item)}
                  className="flex-row items-center justify-between rounded-2xl border border-orbi-border bg-orbi-card p-3.5 active:bg-orbi-cardHover"
                >
                  <View className="flex-1 flex-row items-center gap-3 pr-2">
                    {showThumb ? (
                      <Image
                        source={{ uri: item.uri }}
                        resizeMode="cover"
                        style={{ width: 44, height: 44, borderRadius: 12 }}
                        onError={() =>
                          setFailedThumbIds((prev) => ({
                            ...prev,
                            [item.deviceFileId]: true,
                          }))
                        }
                      />
                    ) : (
                      <View
                        className={`h-11 w-11 items-center justify-center rounded-xl border ${meta.bgClass}`}
                      >
                        <Ionicons name={meta.icon} size={20} color={meta.color} />
                      </View>
                    )}

                    <View className="flex-1">
                      <AppText numberOfLines={1} className="text-base font-bold text-zinc-900">
                        {item.name}
                      </AppText>
                      <AppText numberOfLines={1} className="mt-0.5 text-xs text-slate-500">
                        {item.folderPath} • {formatFileSize(item.size)} •{" "}
                        {new Date(item.modifiedAt).toLocaleDateString()}
                      </AppText>
                    </View>
                  </View>

                  <View className="flex-row items-center gap-1.5">
                    <Pressable
                      accessibilityLabel={`Save ${item.name} to Orbi Cloud`}
                      accessibilityRole="button"
                      disabled={isSaving}
                      onPress={(event) => {
                        event.stopPropagation();
                        void handleSaveToCloud(item);
                      }}
                      className="h-9 w-9 items-center justify-center rounded-full border border-blue-200 bg-blue-50 active:bg-blue-100"
                    >
                      {isSaving ? (
                        <ActivityIndicator size="small" color="#2563EB" />
                      ) : (
                        <Ionicons name="cloud-upload-outline" size={17} color="#2563EB" />
                      )}
                    </Pressable>

                    <Pressable accessibilityLabel={"Actions for " + item.name} accessibilityRole="button"
                      onPress={event => { event.stopPropagation(); setActions(item); }}
                      className="h-10 w-10 items-center justify-center rounded-full active:bg-orbi-cardHover">
                      <Ionicons name="ellipsis-vertical" size={19} color="#475569" />
                    </Pressable>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
        {filteredFiles.length > limit && (
          <Button title="Show more files" onPress={() => setLimit(value => value + 40)} />
        )}
      </ScrollView>

      {actions && <FileActions item={actions} close={() => setActions(null)} />}
      <FilePreviewModal
        visible={selectedPreview !== null}
        file={selectedPreview}
        onClose={() => setSelectedPreview(null)}
        onDeleted={(fileId) => {
          void removeDeviceFile(fileId);
          setSelectedPreview(null);
        }}
      />
    </SafeAreaView>
  );
};

export default DeviceFilesScreen;
