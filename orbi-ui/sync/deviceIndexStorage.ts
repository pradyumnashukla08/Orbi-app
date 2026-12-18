import AsyncStorage from "@react-native-async-storage/async-storage";
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import type { DeviceFileItem } from "../types/file";

const INDEX_FILE_NAME = "orbi-device-index.json";
const WEB_STORAGE_KEY = "orbi-device-index-v1";
const WEB_MAX_ITEMS = 1500;

export const readDeviceIndexFromDisk = async (): Promise<DeviceFileItem[]> => {
  try {
    if (Platform.OS === "web") {
      const raw = await AsyncStorage.getItem(WEB_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as DeviceFileItem[]) : [];
    }

    const indexFile = new File(Paths.document, INDEX_FILE_NAME);
    if (!indexFile.exists) return [];
    const raw = await indexFile.text();
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as DeviceFileItem[]) : [];
  } catch {
    return [];
  }
};

export const writeDeviceIndexToDisk = async (items: DeviceFileItem[]): Promise<void> => {
  try {
    if (Platform.OS === "web") {
      const trimmed = items.slice(0, WEB_MAX_ITEMS);
      await AsyncStorage.setItem(WEB_STORAGE_KEY, JSON.stringify(trimmed));
      return;
    }

    const indexFile = new File(Paths.document, INDEX_FILE_NAME);
    if (!indexFile.exists) {
      indexFile.create({ intermediates: true, overwrite: true });
    }
    await indexFile.write(JSON.stringify(items));
  } catch (error: unknown) {
    console.warn("[device-index] Failed to persist index:", error);
  }
};

export const clearDeviceIndexOnDisk = async (): Promise<void> => {
  try {
    if (Platform.OS === "web") {
      await AsyncStorage.removeItem(WEB_STORAGE_KEY);
      return;
    }
    const indexFile = new File(Paths.document, INDEX_FILE_NAME);
    if (indexFile.exists) {
      indexFile.delete();
    }
  } catch {
    // Ignore cleanup errors
  }
};
