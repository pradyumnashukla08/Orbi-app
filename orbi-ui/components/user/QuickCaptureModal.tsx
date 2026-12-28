import { useEffect, useRef, useState } from "react";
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
import Button from "../common/Button";
import InputField from "../common/InputField";
import clientCatchError from "../../config/clientCatchError";
import { useKeyboardHeight } from "../../config/useKeyboardHeight";
import {
  buildNoteTitle,
  normalizeUrl,
  validateNoteContent,
} from "../../config/validation";
import { useUserStore } from "../../stores/user/useUserStore";
import { saveTextMemoryWithSync } from "../../sync/remoteSync";

type QuickCaptureModalProps = {
  visible: boolean;
  mode: "link" | "note";
  onClose: () => void;
};

const QuickCaptureModal = ({ visible, mode, onClose }: QuickCaptureModalProps) => {
  const { collections, accessToken } = useUserStore();
  const defaultCollection =
    collections.find((col) => col.name.toLowerCase() === "ideas")?.name ??
    collections[0]?.name ??
    "Ideas";

  const [value, setValue] = useState<string>("");
  const [selectedCollection, setSelectedCollection] = useState<string>(defaultCollection);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const sheetScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const noteInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const keyboardHeight = useKeyboardHeight(() => {
    setTimeout(() => sheetScrollRef.current?.scrollToEnd({ animated: true }), 80);
  });

  useEffect(() => {
    if (visible) {
      setValue("");
      setError(null);
      setSelectedCollection(defaultCollection);
    }
  }, [visible, mode, defaultCollection]);

  const handleClose = () => {
    if (isSubmitting) return;
    setError(null);
    onClose();
  };

  const handleSave = async () => {
    if (isSubmitting) return;

    if (mode === "link") {
      const normalized = normalizeUrl(value);
      if (normalized.error || !normalized.url) {
        const msg = normalized.error ?? "Enter a valid URL link.";
        setError(msg);
        Toast.show({
          type: "error",
          text1: "Invalid URL",
          text2: msg,
        });
        return;
      }

      setIsSubmitting(true);
      try {
        await saveTextMemoryWithSync({
          title: normalized.displayTitle || normalized.hostname || "Saved Link",
          collection: selectedCollection,
          text: normalized.url,
          type: "link",
          tags: ["quick", "link"],
        });

        Toast.show({
          type: "success",
          text1: "Link Saved",
          text2: accessToken
            ? `Syncing to ${selectedCollection}.`
            : `Added to ${selectedCollection}.`,
        });
        setValue("");
        noteInputRef.current?.clear();
        setError(null);
        Keyboard.dismiss();
        onClose();
      } catch (err: unknown) {
        clientCatchError(err);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const noteError = validateNoteContent(value);
    if (noteError) {
      setError(noteError);
      Toast.show({
        type: "error",
        text1: "Note Required",
        text2: noteError,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await saveTextMemoryWithSync({
        title: buildNoteTitle(value),
        collection: selectedCollection,
        text: value.trim(),
        type: "note",
        tags: ["quick", "note"],
      });

      Toast.show({
        type: "success",
        text1: "Note Saved",
        text2: accessToken
          ? `Syncing to ${selectedCollection}.`
          : `Added to ${selectedCollection}.`,
      });
      setValue("");
      noteInputRef.current?.clear();
      setError(null);
      Keyboard.dismiss();
      onClose();
    } catch (err: unknown) {
      clientCatchError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLink = mode === "link";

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
          <View className="mb-4 flex-row items-center justify-between">
            <View className="flex-1 flex-row items-center gap-2.5 pr-2">
              <View
                className={`h-9 w-9 items-center justify-center rounded-xl border ${
                  isLink ? "border-sky-100 bg-sky-50" : "border-emerald-100 bg-emerald-50"
                }`}
              >
                <Ionicons
                  name={isLink ? "link-outline" : "document-text-outline"}
                  size={18}
                  color={isLink ? "#0284C7" : "#059669"}
                />
              </View>
              <View className="flex-1">
                <AppText className="text-lg font-bold text-zinc-900">
                  {isLink ? "Quick Link" : "Quick Note"}
                </AppText>
                <AppText className="text-xs text-slate-500">
                  {isLink ? "Save a website or article URL" : "Capture a fast thought"}
                </AppText>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close quick capture"
              onPress={handleClose}
              className="h-9 w-9 items-center justify-center rounded-full border border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
            >
              <Ionicons name="close" size={18} color="#475569" />
            </Pressable>
          </View>

          {/* Input */}
          <View className="mb-4">
            {isLink ? (
              <InputField
                label="Link URL"
                placeholder="https://example.com/article"
                value={value}
                onChangeText={(text) => {
                  setValue(text);
                  if (error) setError(null);
                }}
                keyboardType="url"
                autoCapitalize="none"
                leftIcon={<Ionicons name="link-outline" size={18} color="#0284C7" />}
                error={error ?? undefined}
              />
            ) : (
              <View>
                <AppText className="mb-2 text-sm font-bold text-zinc-800">Note</AppText>
                <TextInput
                  ref={noteInputRef}
                  value={value}
                  onChangeText={(text) => {
                    setValue(text);
                    if (error) setError(null);
                  }}
                  onFocus={() => {
                    setTimeout(() => sheetScrollRef.current?.scrollToEnd({ animated: true }), 80);
                  }}
                  placeholder="Write your thought or reminder..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  textAlignVertical="top"
                  accessibilityLabel="Quick note content"
                  className={`min-h-[120px] rounded-2xl border bg-orbi-bg px-4 py-3.5 text-base text-zinc-900 ${
                    error ? "border-rose-500" : "border-orbi-border"
                  }`}
                />
                {error ? (
                  <AppText className="mt-1.5 text-xs font-medium text-rose-500">
                    {error}
                  </AppText>
                ) : null}
              </View>
            )}
          </View>

          {/* Collection Selector */}
          <View className="mb-5">
            <AppText className="mb-2 text-sm font-bold text-zinc-800">Collection</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
              {collections.map((col) => {
                const selected = selectedCollection.toLowerCase() === col.name.toLowerCase();
                return (
                  <Pressable
                    key={col.id}
                    onPress={() => setSelectedCollection(col.name)}
                    className={`mr-2 flex-row items-center gap-2 rounded-full border px-3.5 py-2 ${
                      selected
                        ? "border-orbi-primary bg-orbi-primary"
                        : "border-orbi-border bg-orbi-bg active:bg-orbi-cardHover"
                    }`}
                  >
                    <View
                      style={{ backgroundColor: selected ? "#FFFFFF" : col.accentColor }}
                      className="h-2.5 w-2.5 rounded-full"
                    />
                    <AppText
                      className={`text-sm font-bold ${
                        selected ? "text-white" : "text-slate-700"
                      }`}
                    >
                      {`${col.name}\u2002`}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Actions */}
          <View className="flex-row gap-2.5">
            <Button
              title="Cancel"
              variant="secondary"
              size="md"
              onPress={handleClose}
              className="flex-1"
            />
            <Button
              title={isLink ? "Save Link" : "Save Note"}
              variant="primary"
              size="md"
              isLoading={isSubmitting}
              onPress={() => {
                void handleSave();
              }}
              className="flex-1"
            />
          </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default QuickCaptureModal;
