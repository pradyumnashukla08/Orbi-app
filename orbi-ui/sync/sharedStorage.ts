import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import type { DeviceFileItem } from "../types/file";

type Entry = Pick<DeviceFileItem, "uri" | "name" | "folderPath" | "size"> & { modified: number };
export type FolderListing = { path: string; parent: string; children: string[] };
export type FileChange = "rename" | "move" | "copy";

type StorageModule = {
  hasAccess(): boolean;
  openSettings(): Promise<void>;
  sendFile(uri: string, mime: string, share: boolean): Promise<void>;
  folders(path: string): Promise<FolderListing>;
  makeFolder(path: string, name: string): Promise<void>;
  changeFile(uri: string, path: string, name: string, operation: FileChange): Promise<string>;
  nextPage(reset: boolean): Promise<Entry[]>;
};

export const storage = Platform.OS === "android" && Number(Platform.Version) >= 30
  ? requireOptionalNativeModule<StorageModule>("OrbiStorage")
  : null;

export const readSharedFiles = async (
  native: StorageModule,
  classify: (name: string) => Pick<DeviceFileItem, "category" | "mimeType">
) => {
  const files: DeviceFileItem[] = [];
  let reset = true;
  while (native.hasAccess()) {
    const batch = await native.nextPage(reset);
    reset = false;
    if (!batch.length) return files.sort((a, b) => a.modifiedAt === b.modifiedAt ? 0 : a.modifiedAt < b.modifiedAt ? 1 : -1);
    for (const { modified, ...entry } of batch) {
      files.push({
        ...entry, ...classify(entry.name), source: "shared",
        deviceFileId: entry.uri, modifiedAt: new Date(modified).toISOString(),
      });
    }
  }
  return null;
};
