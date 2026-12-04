import { useState } from "react";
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
  isReadOnly = false,
  className = "",
}: SearchBarProps) => {
  const [isFocused, setIsFocused] = useState(false);

  if (isReadOnly && onPress) {
    return (
      <Pressable
        accessibilityLabel="Search input trigger"
        accessibilityRole="button"
        onPress={onPress}
        className={`flex-row items-center justify-between rounded-xl border border-orbi-border bg-orbi-card px-4 py-3.5 active:bg-orbi-cardHover ${className}`}
      >
        <View className="flex-1 flex-row items-center gap-2.5 pr-2">
          <Ionicons name="search-outline" size={19} color="#71717A" />
          <AppText className="flex-1 text-base font-normal text-zinc-400">
            {placeholder}
          </AppText>
        </View>
        <View className="rounded-lg border border-orbi-border bg-orbi-bg px-2 py-1">
          <Ionicons name="mic-outline" size={17} color="#71717A" />
        </View>
      </Pressable>
    );
  }

  return (
    <View
      className={`flex-row items-center justify-between rounded-xl border bg-orbi-card px-4 py-3 ${
        isFocused ? "border-orbi-borderLight" : "border-orbi-border"
      } ${className}`}
    >
      <View className="flex-1 flex-row items-center gap-2.5 pr-2">
        <Ionicons
          name="search-outline"
          size={19}
          color={isFocused ? "#A78BFA" : "#71717A"}
        />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder={placeholder}
          placeholderTextColor="#71717A"
          returnKeyType="search"
          accessibilityLabel={placeholder}
          className="flex-1 text-base font-normal text-zinc-100"
        />
      </View>
      {onVoicePress ? (
        <Pressable
          accessibilityLabel="Voice search"
          accessibilityRole="button"
          onPress={onVoicePress}
          className="p-1 active:opacity-70"
        >
          <Ionicons name="mic-outline" size={20} color="#A1A1AA" />
        </Pressable>
      ) : null}
    </View>
  );
};

export default SearchBar;
