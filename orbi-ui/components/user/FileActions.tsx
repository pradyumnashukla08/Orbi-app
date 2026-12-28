import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as FS from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as IntentLauncher from "expo-intent-launcher";
import Toast from "react-native-toast-message";
import AppText from "../common/AppText";
import Button from "../common/Button";
import { formatFileSize } from "./FilePreviewModal";
import { storage, type FolderListing, type FileChange } from "../../sync/sharedStorage";
import { scanAllDeviceSources } from "../../sync/deviceScanner";
import type { DeviceFileItem } from "../../types/file";

type Props = { item: DeviceFileItem; close: () => void };
type Action = FileChange | "open" | "share" | "details";
const choices: [Action, keyof typeof Ionicons.glyphMap, string][] = [
  ["open", "open-outline", "Open with"],
  ["share", "share-social-outline", "Share with"],
  ["move", "folder-open-outline", "Move to"],
  ["copy", "copy-outline", "Copy to"],
  ["rename", "pencil-outline", "Rename"],
  ["details", "information-circle-outline", "File details"],
];

const send = async (item: DeviceFileItem, share: boolean) => {
  if (item.source === "shared" && storage) return storage.sendFile(item.uri, item.mimeType, share);
  if (!share && Platform.OS === "android" && item.uri.startsWith("content://")) {
    await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
      data: item.uri, type: item.mimeType, flags: 1,
    });
    return;
  }
  if (!FS.cacheDirectory) throw new Error("Missing cache");
  // Expo Go can only share through its own provider. Keep the copy alive while the receiving app reads.
  const dir = FS.cacheDirectory + "orbi-send-" + Date.now() + "/";
  await FS.makeDirectoryAsync(dir);
  const uri = dir + encodeURIComponent(item.name.replace(/[\/]/g, "_"));
  await FS.copyAsync({ from: item.uri, to: uri });
  setTimeout(() => { void FS.deleteAsync(dir, { idempotent: true }).catch(() => {}); }, 600000);
  if (share || Platform.OS === "ios") {
    await Sharing.shareAsync(uri, { mimeType: item.mimeType, dialogTitle: item.name });
  } else {
    await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
      data: await FS.getContentUriAsync(uri), type: item.mimeType, flags: 1,
    });
  }
};

const FileActions = ({ item, close }: Props) => {
  const [page, setPage] = useState<Action | "menu">("menu");
  const [folder, setFolder] = useState<FolderListing | null>(null);
  const [name, setName] = useState(item.name);
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canManage = item.source === "shared" && storage?.hasAccess();
  const back = () => {
    if (busy) return;
    setError("");
    if (newFolder !== null) setNewFolder(null);
    else if (page !== "menu") setPage("menu");
    else close();
  };
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setError("");
    setBusy(true);
    try { await work(); }
    catch (err) {
      setError(String(err).includes("NAME_IN_USE")
        ? "A file with that name already exists. Change the name or folder."
        : "Action unavailable. Check file permissions, free space and compatible apps.");
    } finally { setBusy(false); }
  };
  const browse = (path: string) => run(async () => {
    if (storage) setFolder(await storage.folders(path));
  });
  const select = (action: Action) => run(async () => {
    if (action === "share" || action === "open") {
      await send(item, action === "share");
      close();
      return;
    }
    if ((action === "move" || action === "copy") && storage) setFolder(await storage.folders(""));
    setName(item.name);
    setPage(action);
  });
  const apply = () => run(async () => {
    if (!storage || !canManage) throw new Error("Permission required");
    if (newFolder !== null && folder) {
      await storage.makeFolder(folder.path, newFolder.trim());
      const next = folder.path + "/" + newFolder.trim();
      setNewFolder(null);
      setFolder(await storage.folders(next));
      return;
    }
    if (page !== "move" && page !== "copy" && page !== "rename") return;
    await storage.changeFile(item.uri, folder?.path ?? "", name.trim(), page);
    close();
    Toast.show({ type: "success", text1: page === "copy" ? "File copied" : page === "move" ? "File moved" : "File renamed" });
    await scanAllDeviceSources();
  });
  const destination = page === "move" || page === "copy";
  const editing = destination || page === "rename";
  const field = newFolder ?? name;
  return (
    <Modal transparent animationType="slide" onRequestClose={back}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1 justify-end bg-black/40">
        <Pressable accessibilityLabel="Close file actions" accessibilityRole="button" disabled={busy} onPress={close} className="flex-1" />
        <View className="max-h-[85%] rounded-t-3xl bg-orbi-card px-5 pb-8 pt-4">
          <View className="mb-3 flex-row items-center gap-3">
            <View className="flex-1">
              <AppText numberOfLines={1} className="text-lg font-bold text-zinc-900">{item.name}</AppText>
              <AppText className="mt-1 text-sm text-slate-500">{formatFileSize(item.size)} · {item.mimeType}</AppText>
            </View>
            {busy ? <ActivityIndicator /> : <Pressable accessibilityLabel="Back" accessibilityRole="button" onPress={back} className="p-2">
              <Ionicons name={page === "menu" ? "close" : "arrow-back"} color="#334155" size={24} />
            </Pressable>}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            {page === "menu" && choices.map(([action, icon, label]) => {
              if (action !== "details" && Platform.OS === "web") return null;
              if (["copy", "move", "rename"].includes(action) && !canManage) return null;
              return (
                <Pressable key={action} accessibilityRole="button" accessibilityLabel={label} disabled={busy}
                  onPress={() => select(action)} className="flex-row items-center gap-4 border-t border-orbi-border py-4">
                  <Ionicons name={icon} size={21} color="#2563EB" />
                  <AppText className="text-base font-semibold text-zinc-900">{label}</AppText>
                </Pressable>
              );
            })}
            {page === "menu" && !canManage && Platform.OS === "android" && (
              <AppText className="text-sm text-slate-600">Move, copy and rename require the Android app with All files access.</AppText>
            )}
            {page === "details" && (
              <View className="gap-3 py-4">
                <AppText selectable className="text-base text-zinc-900">{item.folderPath}</AppText>
                <AppText selectable className="text-sm text-slate-600">{item.uri}</AppText>
                <AppText className="text-sm text-slate-600">Modified {new Date(item.modifiedAt).toLocaleString()}</AppText>
              </View>
            )}
            {editing && (
              <View className="gap-3 pb-3">
                <AppText className="font-semibold text-slate-600">{newFolder !== null ? "New folder name" : "File name"}</AppText>
                <TextInput accessibilityLabel={newFolder !== null ? "New folder name" : "File name"} value={field}
                  autoCapitalize="none" autoCorrect={false} editable={!busy}
                  onChangeText={newFolder !== null ? setNewFolder : setName}
                  className="rounded-xl border border-orbi-border bg-orbi-bg p-3 text-base text-zinc-900" />
                {destination && folder && (
                  <>
                    <AppText selectable className="text-sm font-bold text-blue-700">{folder.path}</AppText>
                    {newFolder === null && (
                      <>
                        <View className="flex-row gap-3">
                          {!!folder.parent && <Button size="sm" variant="secondary" title="Up one level" disabled={busy} onPress={() => browse(folder.parent)} />}
                          <Button size="sm" variant="secondary" title="New folder" disabled={busy} onPress={() => setNewFolder("")} />
                        </View>
                        {folder.children.map(child => (
                          <Pressable key={child} accessibilityRole="button" accessibilityLabel={"Open " + child} disabled={busy}
                            className="flex-row items-center gap-3 py-2" onPress={() => browse(folder.path + "/" + child)}>
                            <Ionicons name="folder" size={22} color="#2563EB" />
                            <AppText className="flex-1 text-base text-zinc-900">{child}</AppText>
                          </Pressable>
                        ))}
                      </>
                    )}
                  </>
                )}
              </View>
            )}
          </ScrollView>
          {!!error && <AppText accessibilityRole="alert" className="py-3 text-rose-700">{error}</AppText>}
          {editing && <Button title={newFolder !== null ? "Create folder" : page === "rename" ? "Rename" : page === "move" ? "Move here" : "Copy here"}
            disabled={!field.trim() || busy || (page === "rename" && name.trim() === item.name)}
            isLoading={busy} onPress={apply} />}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default FileActions;
