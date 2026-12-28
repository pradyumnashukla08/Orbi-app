import { useRef, useState } from "react";
import type { ComponentRef } from "react";
import {
  Keyboard,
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
import { useKeyboardHeight } from "../../config/useKeyboardHeight";
import { validateCollectionName } from "../../config/validation";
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
  { label: "Cobalt", hex: "#2563EB" },
  { label: "Indigo", hex: "#4F46E5" },
  { label: "Sky", hex: "#0284C7" },
  { label: "Emerald", hex: "#059669" },
  { label: "Amber", hex: "#D97706" },
  { label: "Rose", hex: "#E11D48" },
  { label: "Pink", hex: "#DB2777" },
];

const CreateCollectionModal = ({ visible, onClose }: CreateCollectionModalProps) => {
  const addCollection = useUserStore((state) => state.addCollection);
  const collections = useUserStore((state) => state.collections);
  const [name, setName] = useState("");
  const [iconName, setIconName] = useState<keyof typeof Ionicons.glyphMap>("folder-outline");
  const [accentColor, setAccentColor] = useState("#2563EB");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const sheetScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const nameInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const keyboardHeight = useKeyboardHeight(() => {
    setTimeout(() => sheetScrollRef.current?.scrollTo({ y: 90, animated: true }), 80);
  });

  const handleCreate = () => {
    const trimmedName = name.trim();
    const error = validateCollectionName(
      trimmedName,
      collections.map((c) => c.name),
    );
    setNameError(error);
    if (error) {
      Toast.show({
        type: "error",
        text1: "Invalid Collection Name",
        text2: error,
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
    nameInputRef.current?.clear();
    setIconName("folder-outline");
    setAccentColor("#2563EB");
    setNameError(undefined);
    Keyboard.dismiss();
    onClose();
  };

  const handleClose = () => {
    setName("");
    nameInputRef.current?.clear();
    setIconName("folder-outline");
    setAccentColor("#2563EB");
    setNameError(undefined);
    Keyboard.dismiss();
    onClose();
  };

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={Platform.OS === "android" && keyboardHeight > 0 ? { paddingBottom: keyboardHeight } : undefined}
        className="flex-1 justify-end bg-zinc-950/35"
      >
        <View className="max-h-[90%] rounded-t-3xl border-t border-orbi-border bg-orbi-card px-5 pb-8 pt-3">
          {/* Drag Handle */}
          <View className="mb-4 items-center">
            <View className="h-1 w-10 rounded-full bg-stone-300" />
          </View>

          <ScrollView
            ref={sheetScrollRef}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >

          {/* Header */}
          <View className="mb-5 flex-row items-center justify-between">
            <View className="flex-1 pr-2">
              <AppText className="text-2xl font-bold text-zinc-900">New Collection</AppText>
              <AppText className="mt-0.5 text-sm text-slate-500">
                Group related notes, links, and files
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close modal"
              onPress={handleClose}
              className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
            >
              <Ionicons name="close" size={19} color="#475569" />
            </Pressable>
          </View>

          {/* Preview Row */}
          <View className="mb-5 flex-row items-center gap-3 rounded-2xl border border-orbi-border bg-orbi-bg p-3.5">
            <View
              style={{ backgroundColor: `${accentColor}1A`, borderColor: `${accentColor}4D` }}
              className="h-11 w-11 items-center justify-center rounded-xl border"
            >
              <Ionicons name={iconName} size={21} color={accentColor} />
            </View>
            <View className="flex-1">
              <AppText className="text-base font-bold text-zinc-900">
                {name.trim() || "Collection Name"}
              </AppText>
              <AppText className="text-sm text-slate-500">0 items</AppText>
            </View>
          </View>

          {/* Name Input */}
          <View className="mb-4">
            <AppText className="mb-1.5 text-sm font-bold text-zinc-800">Name</AppText>
            <TextInput
              ref={nameInputRef}
              placeholder="e.g. Design Systems, Travel Plans"
              placeholderTextColor="#94A3B8"
              value={name}
              onChangeText={(text) => {
                setName(text);
                if (nameError) setNameError(undefined);
              }}
              onFocus={() => {
                setTimeout(() => sheetScrollRef.current?.scrollTo({ y: 90, animated: true }), 80);
              }}
              maxLength={30}
              accessibilityLabel="Collection name"
              className={`rounded-2xl border bg-orbi-bg px-3.5 py-3 text-base text-zinc-900 ${
                nameError ? "border-rose-500" : "border-orbi-border"
              }`}
            />
            {nameError ? (
              <AppText className="mt-1.5 text-sm text-rose-600">{nameError}</AppText>
            ) : null}
          </View>

          {/* Icon Selection */}
          <View className="mb-4">
            <AppText className="mb-2 text-sm font-bold text-zinc-800">Icon</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
              {PRESET_ICONS.map((item) => {
                const selected = iconName === item;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${item} icon`}
                    onPress={() => setIconName(item)}
                    className={`mr-2 h-10 w-10 items-center justify-center rounded-xl border ${
                      selected
                        ? "border-orbi-primary bg-blue-50"
                        : "border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
                    }`}
                  >
                    <Ionicons
                      name={item}
                      size={18}
                      color={selected ? accentColor : "#64748B"}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Color Selection */}
          <View className="mb-6">
            <AppText className="mb-2 text-sm font-bold text-zinc-800">Accent color</AppText>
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
                      selected ? "border-2 border-zinc-900" : ""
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
              className="flex-1 items-center justify-center rounded-full border border-orbi-border bg-orbi-bg py-3.5 active:bg-orbi-cardHover"
            >
              <AppText className="w-full text-center text-base font-bold text-slate-700">
                Cancel
              </AppText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={handleCreate}
              className="flex-1 items-center justify-center rounded-full bg-orbi-primary py-3.5 active:bg-orbi-primaryDark"
            >
              <AppText className="w-full text-center text-base font-bold text-white">
                Create
              </AppText>
            </Pressable>
          </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default CreateCollectionModal;
