import { useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AppText from "./AppText";

type SearchBarProps = {
  placeholder?: string;
  value?: string;
  onChangeText?: (text: string) => void;
  onSubmit?: () => void;
  onPress?: () => void;
  onVoicePress?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  isReadOnly?: boolean;
  className?: string;
};

const SearchBar = ({
  placeholder = "Search memories...",
  value = "",
  onChangeText,
  onSubmit,
  onPress,
  onVoicePress,
  onFocus,
  onBlur,
  isReadOnly = false,
  className = "",
}: SearchBarProps) => {
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (value === "") {
      inputRef.current?.clear();
    }
  }, [value]);

  if (isReadOnly && onPress) {
    return (
      <Pressable
        accessibilityLabel="Search input trigger"
        accessibilityRole="button"
        onPress={onPress}
        className={`flex-row items-center justify-between rounded-full border border-orbi-border bg-orbi-card px-4 py-3 active:bg-orbi-cardHover ${className}`}
      >
        <View className="flex-1 flex-row items-center gap-2.5 pr-2">
          <Ionicons name="sparkles-outline" size={18} color="#2563EB" />
          <AppText className="flex-1 text-base font-normal text-slate-500">
            {placeholder}
          </AppText>
        </View>
        {onVoicePress ? (
          <Pressable
            accessibilityLabel="Activate voice assistant"
            accessibilityRole="button"
            onPress={(event) => {
              event.stopPropagation();
              onVoicePress();
            }}
            className="h-9 w-9 items-center justify-center rounded-full border border-blue-200 bg-blue-50 active:bg-blue-100"
          >
            <Ionicons name="mic" size={17} color="#2563EB" />
          </Pressable>
        ) : (
          <View className="h-8 w-8 items-center justify-center rounded-full border border-orbi-border bg-orbi-bg">
            <Ionicons name="mic-outline" size={17} color="#475569" />
          </View>
        )}
      </Pressable>
    );
  }

  return (
    <View
      className={`flex-row items-center justify-between rounded-full border bg-orbi-card pl-4 pr-2.5 py-2.5 ${
        isFocused ? "border-orbi-primary" : "border-orbi-border"
      } ${className}`}
    >
      <View className="flex-1 flex-row items-center gap-2.5 pr-2">
        <Ionicons
          name="search-outline"
          size={19}
          color={isFocused ? "#2563EB" : "#64748B"}
        />
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          onFocus={() => {
            setIsFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            setIsFocused(false);
            onBlur?.();
          }}
          placeholder={placeholder}
          placeholderTextColor="#94A3B8"
          returnKeyType="search"
          accessibilityLabel={placeholder}
          className="flex-1 text-base font-normal text-zinc-900"
        />
      </View>
      <View className="flex-row items-center gap-1.5">
        {onVoicePress ? (
          <Pressable
            accessibilityLabel="Voice search"
            accessibilityRole="button"
            onPress={onVoicePress}
            className="h-8 w-8 items-center justify-center rounded-full bg-orbi-bg active:opacity-70"
          >
            <Ionicons name="mic-outline" size={18} color="#475569" />
          </Pressable>
        ) : null}
        {onSubmit ? (
          <Pressable
            accessibilityLabel="Run search"
            accessibilityRole="button"
            onPress={onSubmit}
            className="h-8 w-8 items-center justify-center rounded-full bg-orbi-primary active:bg-orbi-primaryDark"
          >
            <Ionicons name="arrow-up" size={16} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

export default SearchBar;
