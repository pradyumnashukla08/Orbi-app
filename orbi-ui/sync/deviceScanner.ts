import { storage, readSharedFiles } from "./sharedStorage";
import { Directory, File } from "expo-file-system";
import * as MediaLibrary from "expo-media-library";
import { Platform } from "react-native";
import api from "../config/api";
import {
  useDeviceFilesStore,
  type MediaAccessStatus,
} from "../stores/user/useDeviceFilesStore";
import { useUserStore } from "../stores/user/useUserStore";
import type {
  DeviceFileCategory,
  DeviceFileItem,
  GrantedFolder,
} from "../types/file";

const MAX_MEDIA_SCAN_ASSETS = 2000;
const MEDIA_PAGE_SIZE = 150;
const MAX_FOLDER_DEPTH = 6;
const MAX_FOLDER_FILES = 2500;
const SYNC_BATCH_SIZE = 300;

const SKIPPED_DIRECTORY_NAMES = new Set([
  "android",
  ".thumbnails",
  ".trash",
  ".trashed",
  ".cache",
  "node_modules",
  ".git",
]);

const EXT_TO_MIME: Record<string, { category: DeviceFileCategory; mimeType: string }> = {
  jpg: { category: "image", mimeType: "image/jpeg" },
  jpeg: { category: "image", mimeType: "image/jpeg" },
  png: { category: "image", mimeType: "image/png" },
  webp: { category: "image", mimeType: "image/webp" },
  gif: { category: "image", mimeType: "image/gif" },
  heic: { category: "image", mimeType: "image/heic" },
  heif: { category: "image", mimeType: "image/heif" },
  bmp: { category: "image", mimeType: "image/bmp" },
  avif: { category: "image", mimeType: "image/avif" },
  mp4: { category: "video", mimeType: "video/mp4" },
  mov: { category: "video", mimeType: "video/quicktime" },
  mkv: { category: "video", mimeType: "video/x-matroska" },
  webm: { category: "video", mimeType: "video/webm" },
  avi: { category: "video", mimeType: "video/x-msvideo" },
  m4a: { category: "audio", mimeType: "audio/mp4" },
  mp3: { category: "audio", mimeType: "audio/mpeg" },
  wav: { category: "audio", mimeType: "audio/wav" },
  ogg: { category: "audio", mimeType: "audio/ogg" },
  aac: { category: "audio", mimeType: "audio/aac" },
  flac: { category: "audio", mimeType: "audio/flac" },
  pdf: { category: "document", mimeType: "application/pdf" },
  txt: { category: "document", mimeType: "text/plain" },
  md: { category: "document", mimeType: "text/markdown" },
  csv: { category: "document", mimeType: "text/csv" },
  json: { category: "document", mimeType: "application/json" },
  doc: { category: "document", mimeType: "application/msword" },
  docx: {
    category: "document",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  xls: { category: "document", mimeType: "application/vnd.ms-excel" },
  xlsx: {
    category: "document",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  ppt: { category: "document", mimeType: "application/vnd.ms-powerpoint" },
  pptx: {
    category: "document",
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  },
  zip: { category: "archive", mimeType: "application/zip" },
  rar: { category: "archive", mimeType: "application/vnd.rar" },
  "7z": { category: "archive", mimeType: "application/x-7z-compressed" },
  tar: { category: "archive", mimeType: "application/x-tar" },
  gz: { category: "archive", mimeType: "application/gzip" },
};

export const classifyDeviceFile = (
  name: string,
  rawMimeType?: string
): { category: DeviceFileCategory; mimeType: string } => {
  const cleanedMime = rawMimeType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (cleanedMime.startsWith("image/")) {
    return { category: "image", mimeType: cleanedMime };
  }
  if (cleanedMime.startsWith("video/")) {
    return { category: "video", mimeType: cleanedMime };
  }
  if (cleanedMime.startsWith("audio/")) {
    return { category: "audio", mimeType: cleanedMime };
  }
  if (
    cleanedMime === "application/pdf" ||
    cleanedMime.startsWith("text/") ||
    cleanedMime.includes("wordprocessingml") ||
    cleanedMime.includes("spreadsheetml") ||
    cleanedMime.includes("presentationml")
  ) {
    return { category: "document", mimeType: cleanedMime };
  }
  if (
    cleanedMime.includes("zip") ||
    cleanedMime.includes("compressed") ||
    cleanedMime.includes("tar") ||
    cleanedMime.includes("rar")
  ) {
    return { category: "archive", mimeType: cleanedMime };
  }

  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (Object.prototype.hasOwnProperty.call(EXT_TO_MIME, ext)) {
    return EXT_TO_MIME[ext];
  }

  return {
    category: "other",
    mimeType: cleanedMime || "application/octet-stream",
  };
};

const toMediaStatus = (response: MediaLibrary.PermissionResponse): MediaAccessStatus => {
  if (response.granted) {
    return response.accessPrivileges === "limited" ? "limited" : "granted";
  }
  return "denied";
};

export const requestMediaLibraryAccess = async (): Promise<MediaAccessStatus> => {
  if (Platform.OS === "web") {
    useDeviceFilesStore.getState().setMediaPermissionStatus("denied");
    return "denied";
  }

  try {
    const response = await MediaLibrary.requestPermissionsAsync(false, [
      "photo",
      "video",
      "audio",
    ]);
    const status = toMediaStatus(response);
    useDeviceFilesStore.getState().setMediaPermissionStatus(status);
    if (status === "granted" || status === "limited") {
      void scanMediaLibrary();
    }
    return status;
  } catch {
    useDeviceFilesStore.getState().setMediaPermissionStatus("denied");
    return "denied";
  }
};

export const refreshMediaLibraryPermission = async (): Promise<MediaAccessStatus> => {
  if (Platform.OS === "web") return "denied";
  try {
    const response = await MediaLibrary.getPermissionsAsync(false, [
      "photo",
      "video",
      "audio",
    ]);
    const status = toMediaStatus(response);
    useDeviceFilesStore.getState().setMediaPermissionStatus(status);
    return status;
  } catch {
    return useDeviceFilesStore.getState().mediaPermissionStatus;
  }
};

const resolveFolderName = (uri: string): string => {
  const decoded = decodeURIComponent(uri);
  const parts = decoded.split(/[/:]/).filter(Boolean);
  return parts[parts.length - 1] || "Folder";
};

export const pickAndGrantFolder = async (): Promise<GrantedFolder | null> => {
  try {
    if (Platform.OS === "web") {
      const added = await pickFilesOnDeviceWeb();
      return added > 0
        ? {
            uri: `web-selection-${Date.now()}`,
            name: "Selected Files",
            addedAt: new Date().toISOString(),
            itemCount: added,
          }
        : null;
    }

    const dir = await Directory.pickDirectoryAsync();
    const folder: GrantedFolder = {
      uri: dir.uri,
      name: dir.name || resolveFolderName(dir.uri),
      addedAt: new Date().toISOString(),
    };
    useDeviceFilesStore.getState().addGrantedFolder(folder);
    await scanGrantedFolder(folder);
    void syncDeviceIndexToBackend();
    return folder;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (message.includes("cancel")) return null;
    throw error;
  }
};

export const pickFilesOnDeviceWeb = async (): Promise<number> => {
  try {
    const result = await File.pickFileAsync({ multipleFiles: true });
    if (result.canceled || result.result.length === 0) return 0;

    const mapped: DeviceFileItem[] = result.result.map((file) => {
      const classified = classifyDeviceFile(file.name, file.type);
      return {
        deviceFileId: `folder:${file.uri}`,
        name: file.name || "Untitled file",
        uri: file.uri,
        folderPath: "Selected Files",
        category: classified.category,
        mimeType: classified.mimeType,
        size: file.size || 0,
        modifiedAt: new Date(file.lastModified ?? Date.now()).toISOString(),
        source: "folder",
      };
    });

    await useDeviceFilesStore.getState().upsertDeviceFiles(mapped);
    useDeviceFilesStore.getState().setLastScannedAt(new Date().toISOString());
    void syncDeviceIndexToBackend();
    return mapped.length;
  } catch {
    return 0;
  }
};

const extractMediaItem = async (asset: MediaLibrary.Asset): Promise<DeviceFileItem | null> => {
  try {
    const [filename, mediaType, uri, modTime, createTime] = await Promise.all([
      asset.getFilename(),
      asset.getMediaType(),
      asset.getUri(),
      asset.getModificationTime(),
      asset.getCreationTime(),
    ]);

    const resolvedName = filename || `media-${asset.id}`;
    const classified = classifyDeviceFile(resolvedName);
    const category: DeviceFileCategory =
      mediaType === MediaLibrary.MediaType.VIDEO
        ? "video"
        : mediaType === MediaLibrary.MediaType.AUDIO
          ? "audio"
          : mediaType === MediaLibrary.MediaType.IMAGE
            ? "image"
            : classified.category;

    let size = 0;
    try {
      const fileRef = new File(uri);
      size = fileRef.size || 0;
    } catch {
      size = 0;
    }

    const timestampSec = modTime ?? createTime ?? Date.now() / 1000;
    const modifiedAt = new Date(
      timestampSec > 1e12 ? timestampSec : timestampSec * 1000
    ).toISOString();

    return {
      deviceFileId: `media:${asset.id}`,
      name: resolvedName,
      uri,
      folderPath:
        category === "video"
          ? "Phone Videos"
          : category === "audio"
            ? "Phone Audio"
            : "Phone Photos",
      category,
      mimeType: classified.mimeType,
      size,
      modifiedAt,
      source: "media",
    };
  } catch {
    return null;
  }
};

export const scanMediaLibrary = async (): Promise<number> => {
  if (Platform.OS === "web") return 0;

  const status = await refreshMediaLibraryPermission();
  if (status !== "granted" && status !== "limited") return 0;

  const store = useDeviceFilesStore.getState();
  store.setScanning(true);

  try {
    const collected: DeviceFileItem[] = [];
    let offset = 0;

    while (collected.length < MAX_MEDIA_SCAN_ASSETS) {
      const batch = await new MediaLibrary.Query()
        .within(MediaLibrary.AssetField.MEDIA_TYPE, [
          MediaLibrary.MediaType.IMAGE,
          MediaLibrary.MediaType.VIDEO,
          MediaLibrary.MediaType.AUDIO,
        ])
        .orderBy({
          key: MediaLibrary.AssetField.MODIFICATION_TIME,
          ascending: false,
        })
        .limit(MEDIA_PAGE_SIZE)
        .offset(offset)
        .exe();

      if (batch.length === 0) break;

      for (let i = 0; i < batch.length; i += 25) {
        const chunk = batch.slice(i, i + 25);
        const resolved = await Promise.all(chunk.map(extractMediaItem));
        for (const item of resolved) {
          if (item) collected.push(item);
        }
      }

      offset += batch.length;
      if (batch.length < MEDIA_PAGE_SIZE) break;
    }

    await store.replaceFilesBySource("media", collected);
    store.setLastScannedAt(new Date().toISOString());
    return collected.length;
  } finally {
    store.setScanning(false);
  }
};

const walkDirectory = (
  directory: Directory,
  folderLabel: string,
  depth: number,
  collected: DeviceFileItem[]
): void => {
  if (depth > MAX_FOLDER_DEPTH || collected.length >= MAX_FOLDER_FILES) return;

  let entries: (Directory | File)[];
  try {
    entries = directory.list();
  } catch {
    return;
  }

  for (const entry of entries) {
    if (collected.length >= MAX_FOLDER_FILES) break;

    if (entry instanceof Directory) {
      const dirName = entry.name || resolveFolderName(entry.uri);
      if (SKIPPED_DIRECTORY_NAMES.has(dirName.toLowerCase()) || dirName.startsWith(".")) {
        continue;
      }
      walkDirectory(entry, `${folderLabel}/${dirName}`, depth + 1, collected);
    } else {
      const name = entry.name || resolveFolderName(entry.uri);
      if (name.startsWith(".")) continue;
      const classified = classifyDeviceFile(name, entry.type);
      collected.push({
        deviceFileId: `folder:${entry.uri}`,
        name,
        uri: entry.uri,
        folderPath: folderLabel,
        category: classified.category,
        mimeType: classified.mimeType,
        size: entry.size || 0,
        modifiedAt: new Date(entry.lastModified ?? Date.now()).toISOString(),
        source: "folder",
      });
    }
  }
};

export const scanGrantedFolder = async (folder: GrantedFolder): Promise<number> => {
  if (Platform.OS === "web") return 0;

  const store = useDeviceFilesStore.getState();
  const collected: DeviceFileItem[] = [];

  try {
    const dir = new Directory(folder.uri);
    walkDirectory(dir, folder.name || "Folder", 0, collected);
  } catch {
    return 0;
  }

  await store.upsertDeviceFiles(collected);
  store.updateGrantedFolderCount(folder.uri, collected.length);
  store.setLastScannedAt(new Date().toISOString());
  return collected.length;
};

let activeSyncPromise: Promise<void> | null = null;

export const syncDeviceIndexToBackend = async (): Promise<void> => {
  if (!useUserStore.getState().syncFileIndex) return;
  if (activeSyncPromise) return activeSyncPromise;

  const token = useUserStore.getState().accessToken;
  if (!token) return;

  activeSyncPromise = (async () => {
    try {
      const allFiles = useDeviceFilesStore.getState().files;
      if (allFiles.length === 0) return;

      for (let i = 0; i < allFiles.length; i += SYNC_BATCH_SIZE) {
        if (!useUserStore.getState().syncFileIndex || token !== useUserStore.getState().accessToken) return;
        const chunk = allFiles.slice(i, i + SYNC_BATCH_SIZE).map((item) => ({
          deviceFileId: item.deviceFileId,
          name: item.name,
          uri: item.uri,
          folderPath: item.folderPath,
          category: item.category,
          mimeType: item.mimeType,
          size: item.size,
          modifiedAt: item.modifiedAt,
          source: item.source,
        }));

        await api.post(
          "/device-index/sync",
          { files: chunk },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }

      useDeviceFilesStore.getState().setLastSyncedAt(new Date().toISOString());
    } catch (error: unknown) {
      console.warn("[device-index] Cloud sync failed:", error);
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
};

let activeScanPromise: Promise<void> | null = null;

export const scanAllDeviceSources = async (): Promise<void> => {
  if (Platform.OS === "web") return;
  const full = storage?.hasAccess() ?? false;
  if (!full && useDeviceFilesStore.getState().sharedFiles) {
    useDeviceFilesStore.setState({ sharedFiles: null, sharedError: false });
  }
  if (activeScanPromise) return activeScanPromise;
  const store = useDeviceFilesStore.getState();
  store.setScanning(true);
  activeScanPromise = (async () => {
    if (storage && full) {
      try {
        const sharedFiles = await readSharedFiles(storage, classifyDeviceFile);
        useDeviceFilesStore.setState({
          sharedFiles: storage.hasAccess() ? sharedFiles : null, sharedError: false,
        });
      } catch {
        useDeviceFilesStore.setState({ sharedFiles: null, sharedError: storage.hasAccess() });
      }
      return;
    }
    await store.hydrateDeviceFiles();
    await scanMediaLibrary();
    for (const folder of useDeviceFilesStore.getState().grantedFolders) {
      await scanGrantedFolder(folder);
    }
    await syncDeviceIndexToBackend();
  })().finally(() => {
    store.setScanning(false);
    activeScanPromise = null;
    if (full !== Boolean(storage?.hasAccess())) void scanAllDeviceSources();
  });
  return activeScanPromise;
};
