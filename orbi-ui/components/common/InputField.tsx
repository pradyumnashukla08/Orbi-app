import { useState } from "react";
import type { ReactNode } from "react";
import { Pressable, TextInput, View } from "react-native";
import type { KeyboardTypeOptions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AppText from "./AppText";

type InputFieldProps = {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  isPassword?: boolean;
  error?: string;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  leftIcon?: ReactNode;
  rightAction?: ReactNode;
  accessibilityLabel?: string;
  className?: string;
  onFocus?: () => void;
  onBlur?: () => void;
};

const InputField = ({
  label,
  placeholder,
  value,
  onChangeText,
  isPassword = false,
  error,
  keyboardType = "default",
  autoCapitalize = "none",
  leftIcon,
  rightAction,
  accessibilityLabel,
  className = "",
  onFocus,
  onBlur,
}: InputFieldProps) => {
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isFocused, setIsFocused] = useState<boolean>(false);

  return (
    <View className={`w-full ${className}`}>
      <View className="mb-2 flex-row flex-wrap items-center justify-between gap-2">
        <AppText className="text-sm font-bold text-zinc-200">{label}</AppText>
        {rightAction}
      </View>

      <View
        className={`flex-row items-center rounded-xl border bg-orbi-card px-4 py-3.5 ${
          error
            ? "border-rose-500/80"
            : isFocused
            ? "border-orbi-primary"
            : "border-orbi-border"
        }`}
      >
        {leftIcon ? <View className="mr-2.5">{leftIcon}</View> : null}

        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#71717A"
          secureTextEntry={isPassword && !showPassword}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          onFocus={() => {
            setIsFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            setIsFocused(false);
            onBlur?.();
          }}
          accessibilityLabel={accessibilityLabel ?? label}
          className="flex-1 text-base font-normal text-zinc-100"
        />

        {isPassword ? (
          <Pressable
            accessibilityLabel={showPassword ? "Hide password" : "Show password"}
            accessibilityRole="button"
            onPress={() => setShowPassword(!showPassword)}
            className="p-1 active:opacity-70"
          >
            <Ionicons
              name={showPassword ? "eye-off-outline" : "eye-outline"}
              size={20}
              color="#A1A1AA"
            />
          </Pressable>
        ) : null}
      </View>

      {error ? <AppText className="mt-1.5 text-sm text-rose-400">{error}</AppText> : null}
    </View>
  );
};

export default InputField;
