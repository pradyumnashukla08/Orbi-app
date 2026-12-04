import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../common/AppText";
import { useUserStore } from "../../stores/user/useUserStore";
import type { BrainItem, CaptureType } from "../../stores/user/useUserStore";

type MemoryDetailModalProps = {
  item: BrainItem | null;
  visible: boolean;
  onClose: () => void;
};

const TYPE_CONFIG: Record<
  CaptureType,
  { icon: keyof typeof Ionicons.glyphMap; label: string; color: string }
> = {
  note: { icon: "document-text-outline", label: "Note", color: "#34D399" },
  link: { icon: "link-outline", label: "Link", color: "#38BDF8" },
  image: { icon: "image-outline", label: "Image", color: "#A78BFA" },
  voice: { icon: "mic-outline", label: "Voice", color: "#FB7185" },
  file: { icon: "document-outline", label: "File", color: "#FBBF24" },
};

const MemoryDetailModal = ({ item, visible, onClose }: MemoryDetailModalProps) => {
  const { editItem, deleteItem, collections } = useUserStore();
  const [selectedCollection, setSelectedCollection] = useState("Ideas");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (item) {
      setSelectedCollection(item.collection || "Ideas");
      setConfirmDelete(false);
    }
  }, [item]);

  if (!item) {
    return null;
  }

  const config = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.note;

  const handleSave = () => {
    editItem({
      ...item,
      collection: selectedCollection,
    });

    Toast.show({
      type: "success",
      text1: "Memory Updated",
      text2: `Saved to ${selectedCollection}.`,
    });

    onClose();
  };

  const handleDelete = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    deleteItem(item.id);

    Toast.show({
      type: "info",
      text1: "Memory Removed",
      text2: `"${item.title}" was deleted.`,
    });

    setConfirmDelete(false);
    onClose();
  };

  const handleClose = () => {
    setConfirmDelete(false);
    onClose();
  };

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={handleClose}>
      <View className="flex-1 justify-end bg-black/70">
        <View className="rounded-t-3xl border-t border-orbi-border bg-orbi-card px-5 pb-8 pt-3">
          {/* Drag Handle */}
          <View className="mb-4 items-center">
            <View className="h-1 w-10 rounded-full bg-zinc-700" />
          </View>

          {/* Header Row */}
          <View className="mb-5 flex-row items-center justify-between">
            <View className="flex-1 flex-row flex-wrap items-center gap-2 pr-2">
              <View className="flex-row items-center gap-1.5 rounded-lg border border-orbi-border bg-orbi-bg px-2.5 py-1">
                <Ionicons name={config.icon} size={15} color={config.color} />
                <AppText className="text-sm font-bold text-zinc-200">
                  {`${config.label}\u2009`}
                </AppText>
              </View>
              <AppText className="text-sm text-zinc-500">{item.timestamp}</AppText>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={handleClose}
              className="h-9 w-9 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
            >
              <Ionicons name="close" size={18} color="#A1A1AA" />
            </Pressable>
          </View>

          {/* Collection Picker */}
          <View className="mb-5">
            <AppText className="mb-2 text-sm font-bold text-zinc-300">
              Collection
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
              {collections.map((col) => {
                const selected = selectedCollection.toLowerCase() === col.name.toLowerCase();
                return (
                  <Pressable
                    key={col.id}
                    onPress={() => setSelectedCollection(col.name)}
                    className={`mr-2 flex-row items-center gap-2 rounded-lg border px-3.5 py-2 ${
                      selected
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
                        selected ? "text-zinc-950" : "text-zinc-300"
                      }`}
                    >
                      {`${col.name}\u2002`}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Tags */}
          {item.tags && item.tags.length > 0 && (
            <View className="mb-5">
              <AppText className="mb-2 text-sm font-bold text-zinc-300">Tags</AppText>
              <View className="flex-row flex-wrap gap-2">
                {item.tags.map((tag) => (
                  <View
                    key={tag}
                    className="rounded-md border border-orbi-border bg-orbi-bg px-2.5 py-1"
                  >
                    <AppText className="text-sm text-zinc-400">{`#${tag}\u2009`}</AppText>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Action Buttons */}
          <View className="mt-2 gap-2.5">
            <View className="flex-row gap-2.5">
              <Pressable
                accessibilityRole="button"
                onPress={handleClose}
                className="flex-1 items-center justify-center rounded-xl border border-orbi-border bg-orbi-bg py-3.5 active:bg-orbi-cardHover"
              >
                <AppText className="w-full text-center text-base font-bold text-zinc-300">
                  Cancel
                </AppText>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={handleSave}
                className="flex-1 items-center justify-center rounded-xl bg-orbi-primary py-3.5 active:bg-orbi-primaryDark"
              >
                <AppText className="w-full text-center text-base font-bold text-white">
                  Save Changes
                </AppText>
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={handleDelete}
              className={`flex-row items-center justify-center gap-2 rounded-xl border py-3 active:opacity-80 ${
                confirmDelete
                  ? "border-rose-500/70 bg-rose-600/20"
                  : "border-rose-900/40 bg-rose-950/20"
              }`}
            >
              <Ionicons
                name={confirmDelete ? "warning-outline" : "trash-outline"}
                size={16}
                color="#FB7185"
              />
              <AppText className="text-sm font-bold text-rose-400">
                {confirmDelete
                  ? "Tap again to permanently delete\u2002"
                  : "Delete Memory\u2002"}
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default MemoryDetailModal;
