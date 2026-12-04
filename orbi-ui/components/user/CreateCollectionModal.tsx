import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "../common/AppText";
import { useUserStore } from "../../stores/user/useUserStore";

type CreateCollectionModalProps = {
  visible: boolean;
  onClose: () => void;
};

const PRESET_ICONS: (keyof typeof Ionicons.glyphMap)[] = [
  "folder-outline",
  "bulb-outline",
  "book-outline",
  "briefcase-outline",
  "code-slash-outline",
  "leaf-outline",
  "color-palette-outline",
  "rocket-outline",
  "layers-outline",
  "star-outline",
];

const PRESET_COLORS = [
  { label: "Violet", hex: "#7C5CFF" },
  { label: "Indigo", hex: "#6366F1" },
  { label: "Sky", hex: "#38BDF8" },
  { label: "Emerald", hex: "#10B981" },
  { label: "Amber", hex: "#F59E0B" },
  { label: "Rose", hex: "#F43F5E" },
  { label: "Pink", hex: "#EC4899" },
];

const CreateCollectionModal = ({ visible, onClose }: CreateCollectionModalProps) => {
  const addCollection = useUserStore((state) => state.addCollection);
  const [name, setName] = useState("");
  const [iconName, setIconName] = useState<keyof typeof Ionicons.glyphMap>("folder-outline");
  const [accentColor, setAccentColor] = useState("#7C5CFF");

  const handleCreate = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      Toast.show({
        type: "error",
        text1: "Name Required",
        text2: "Please enter a title for your new collection.",
      });
      return;
    }

    const newCollection = {
      id: `col-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name: trimmedName,
      emoji: iconName,
      accentColor,
      count: 0,
    };

    addCollection(newCollection);

    Toast.show({
      type: "success",
      text1: "Collection Created",
      text2: `"${trimmedName}" added to your workspace.`,
    });

    setName("");
    setIconName("folder-outline");
    setAccentColor("#7C5CFF");
    onClose();
  };

  const handleClose = () => {
    setName("");
    setIconName("folder-outline");
    setAccentColor("#7C5CFF");
    onClose();
  };

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 justify-end bg-black/70"
      >
        <View className="rounded-t-3xl border-t border-orbi-border bg-orbi-card px-5 pb-8 pt-3">
          {/* Drag Handle */}
          <View className="mb-4 items-center">
            <View className="h-1 w-10 rounded-full bg-zinc-700" />
          </View>

          {/* Header */}
          <View className="mb-5 flex-row items-center justify-between">
            <View className="flex-1 pr-2">
              <AppText className="text-2xl font-bold text-zinc-100">New Collection</AppText>
              <AppText className="mt-0.5 text-sm text-zinc-400">
                Group related notes, links, and files
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close modal"
              onPress={handleClose}
              className="h-10 w-10 items-center justify-center rounded-lg border border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
            >
              <Ionicons name="close" size={19} color="#A1A1AA" />
            </Pressable>
          </View>

          {/* Preview Row */}
          <View className="mb-5 flex-row items-center gap-3 rounded-xl border border-orbi-border bg-orbi-bg p-3.5">
            <View
              style={{ backgroundColor: `${accentColor}1A`, borderColor: `${accentColor}4D` }}
              className="h-11 w-11 items-center justify-center rounded-lg border"
            >
              <Ionicons name={iconName} size={21} color={accentColor} />
            </View>
            <View className="flex-1">
              <AppText className="text-base font-bold text-zinc-100">
                {name.trim() || "Collection Name"}
              </AppText>
              <AppText className="text-sm text-zinc-500">0 items</AppText>
            </View>
          </View>

          {/* Name Input */}
          <View className="mb-4">
            <AppText className="mb-1.5 text-sm font-bold text-zinc-300">Name</AppText>
            <TextInput
              placeholder="e.g. Design Systems, Travel Plans"
              placeholderTextColor="#71717A"
              value={name}
              onChangeText={setName}
              maxLength={30}
              accessibilityLabel="Collection name"
              className="rounded-xl border border-orbi-border bg-orbi-bg px-3.5 py-3 text-base text-zinc-100"
            />
          </View>

          {/* Icon Selection */}
          <View className="mb-4">
            <AppText className="mb-2 text-sm font-bold text-zinc-300">Icon</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
              {PRESET_ICONS.map((item) => {
                const selected = iconName === item;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${item} icon`}
                    onPress={() => setIconName(item)}
                    className={`mr-2 h-10 w-10 items-center justify-center rounded-lg border ${
                      selected
                        ? "border-orbi-primary bg-orbi-primary/15"
                        : "border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
                    }`}
                  >
                    <Ionicons
                      name={item}
                      size={18}
                      color={selected ? accentColor : "#A1A1AA"}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Color Selection */}
          <View className="mb-6">
            <AppText className="mb-2 text-sm font-bold text-zinc-300">Accent color</AppText>
            <View className="flex-row justify-between">
              {PRESET_COLORS.map((c) => {
                const selected = accentColor === c.hex;
                return (
                  <Pressable
                    key={c.hex}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${c.label} color`}
                    onPress={() => setAccentColor(c.hex)}
                    style={{ backgroundColor: c.hex }}
                    className={`h-8 w-8 items-center justify-center rounded-full ${
                      selected ? "border-2 border-white" : ""
                    }`}
                  >
                    {selected && <View className="h-2.5 w-2.5 rounded-full bg-white" />}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Actions */}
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
              onPress={handleCreate}
              className="flex-1 items-center justify-center rounded-xl bg-orbi-primary py-3.5 active:bg-orbi-primaryDark"
            >
              <AppText className="w-full text-center text-base font-bold text-white">
                Create
              </AppText>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default CreateCollectionModal;
