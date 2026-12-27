import { Platform, Share } from "react-native";
import * as FS from "expo-file-system/legacy";
import type { BrainItem, Collection } from "../stores/user/useUserStore";

export const exportMemories = async (items: BrainItem[], collections: Collection[]) => {
  const name = "Orbi-" + Date.now() + ".json";
  const json = JSON.stringify({
    version: 1,
    exportedAt: new Date().toISOString(),
    collections,
    memories: items.map(({ id, title, type, snippet, timestamp, collection, tags, mimeType }) =>
      ({ id, title, type, snippet, timestamp, collection, tags, mimeType })),
  }, null, 2);

  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const download = document.createElement("a");
    download.href = url;
    download.download = name;
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return "Download started";
  }
  if (Platform.OS === "android") {
    const saf = FS.StorageAccessFramework;
    const folder = await saf.requestDirectoryPermissionsAsync();
    if (!folder.granted) return;
    const uri = await saf.createFileAsync(folder.directoryUri, name, "application/json");
    await FS.writeAsStringAsync(uri, json);
    return "Saved to your selected folder";
  }
  if (!FS.cacheDirectory) throw new Error("Missing cache");
  const url = FS.cacheDirectory + name;
  await FS.writeAsStringAsync(url, json);
  try {
    const result = await Share.share({ url });
    if (result.action === Share.sharedAction) return "Export shared";
  } finally {
    await FS.deleteAsync(url, { idempotent: true });
  }
};
