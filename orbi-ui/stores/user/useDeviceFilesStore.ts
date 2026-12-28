import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  clearDeviceIndexOnDisk,
  readDeviceIndexFromDisk,
  writeDeviceIndexToDisk,
} from "../../sync/deviceIndexStorage";
import type { DeviceFileItem, DeviceFileSource, GrantedFolder } from "../../types/file";

export type MediaAccessStatus = "unknown" | "granted" | "limited" | "denied";

type DeviceFilesState = {
  files: DeviceFileItem[];
  // All-files results stay in memory, separate from the persistent and syncable index.
  sharedFiles: DeviceFileItem[] | null;
  sharedError: boolean;
  indexLoaded: boolean;
  prefsHydrated: boolean;
  mediaPermissionStatus: MediaAccessStatus;
  grantedFolders: GrantedFolder[];
  isScanning: boolean;
  lastScannedAt: string | null;
  lastSyncedAt: string | null;
  setPrefsHydrated: (hydrated: boolean) => void;
  setMediaPermissionStatus: (status: MediaAccessStatus) => void;
  setScanning: (scanning: boolean) => void;
  setLastScannedAt: (iso: string) => void;
  setLastSyncedAt: (iso: string) => void;
  hydrateDeviceFiles: () => Promise<void>;
  replaceFilesBySource: (source: DeviceFileSource, incoming: DeviceFileItem[]) => Promise<void>;
  upsertDeviceFiles: (incoming: DeviceFileItem[]) => Promise<void>;
  removeDeviceFile: (deviceFileId: string) => Promise<void>;
  addGrantedFolder: (folder: GrantedFolder) => void;
  updateGrantedFolderCount: (uri: string, itemCount: number) => void;
  removeGrantedFolder: (uri: string) => void;
  clearAllDeviceFiles: () => Promise<void>;
};

const mergeDeviceFiles = (
  existing: DeviceFileItem[],
  incoming: DeviceFileItem[]
): DeviceFileItem[] => {
  const byId = new Map<string, DeviceFileItem>();
  for (const item of existing) {
    byId.set(item.deviceFileId, item);
  }
  for (const item of incoming) {
    byId.set(item.deviceFileId, item);
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
  );
};

export const useDeviceFilesStore = create<DeviceFilesState>()(
  persist(
    (set, get) => ({
      sharedFiles: null,
      sharedError: false,
      files: [],
      indexLoaded: false,
      prefsHydrated: false,
      mediaPermissionStatus: "unknown",
      grantedFolders: [],
      isScanning: false,
      lastScannedAt: null,
      lastSyncedAt: null,

      setPrefsHydrated: (hydrated) => set({ prefsHydrated: hydrated }),
      setMediaPermissionStatus: (status) => set({ mediaPermissionStatus: status }),
      setScanning: (scanning) => set({ isScanning: scanning }),
      setLastScannedAt: (iso) => set({ lastScannedAt: iso }),
      setLastSyncedAt: (iso) => set({ lastSyncedAt: iso }),

      hydrateDeviceFiles: async () => {
        if (get().indexLoaded) return;
        const loaded = await readDeviceIndexFromDisk();
        set((state) => ({
          files: state.files.length > 0 ? mergeDeviceFiles(loaded, state.files) : loaded,
          indexLoaded: true,
        }));
      },

      replaceFilesBySource: async (source, incoming) => {
        const current = get().files;
        const retained = current.filter((item) => item.source !== source);
        const next = mergeDeviceFiles(retained, incoming);
        set({ files: next, indexLoaded: true });
        await writeDeviceIndexToDisk(next);
      },

      upsertDeviceFiles: async (incoming) => {
        if (incoming.length === 0) return;
        const next = mergeDeviceFiles(get().files, incoming);
        set({ files: next, indexLoaded: true });
        await writeDeviceIndexToDisk(next);
      },

      removeDeviceFile: async (deviceFileId) => {
        const next = get().files.filter((item) => item.deviceFileId !== deviceFileId);
        set({ files: next });
        await writeDeviceIndexToDisk(next);
      },

      addGrantedFolder: (folder) =>
        set((state) => {
          const exists = state.grantedFolders.some((item) => item.uri === folder.uri);
          if (exists) {
            return {
              grantedFolders: state.grantedFolders.map((item) =>
                item.uri === folder.uri ? { ...item, ...folder } : item
              ),
            };
          }
          return { grantedFolders: [folder, ...state.grantedFolders] };
        }),

      updateGrantedFolderCount: (uri, itemCount) =>
        set((state) => ({
          grantedFolders: state.grantedFolders.map((item) =>
            item.uri === uri ? { ...item, itemCount } : item
          ),
        })),

      removeGrantedFolder: (uri) =>
        set((state) => ({
          grantedFolders: state.grantedFolders.filter((item) => item.uri !== uri),
        })),

      clearAllDeviceFiles: async () => {
        set({ files: [], sharedFiles: null, sharedError: false, lastScannedAt: null, lastSyncedAt: null });
        await clearDeviceIndexOnDisk();
      },
    }),
    {
      name: "orbi-device-prefs",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        mediaPermissionStatus: state.mediaPermissionStatus,
        grantedFolders: state.grantedFolders,
        lastScannedAt: state.lastScannedAt,
        lastSyncedAt: state.lastSyncedAt,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setPrefsHydrated(true);
      },
    }
  )
);
