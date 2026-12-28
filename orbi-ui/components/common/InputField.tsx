import { useEffect, useRef, useState } from "react";
import type { ComponentRef, ReactNode } from "react";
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
  maxLength?: number;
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
  maxLength,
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
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (value === "") {
      inputRef.current?.clear();
    }
  }, [value]);

  return (
    <View className={`w-full ${className}`}>
      <View className="mb-2 flex-row flex-wrap items-center justify-between gap-2">
        <AppText className="text-sm font-bold text-zinc-800">{label}</AppText>
        {rightAction}
      </View>

      <View
        className={`flex-row items-center rounded-2xl border bg-orbi-card px-4 py-3.5 ${
          error
            ? "border-rose-500"
            : isFocused
            ? "border-orbi-primary"
            : "border-orbi-border"
        }`}
      >
        {leftIcon ? <View className="mr-2.5">{leftIcon}</View> : null}

        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#94A3B8"
          secureTextEntry={isPassword && !showPassword}
          maxLength={maxLength}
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
          className="flex-1 text-base font-normal text-zinc-900"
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
              color="#64748B"
            />
          </Pressable>
        ) : null}
      </View>

      {error ? <AppText className="mt-1.5 text-sm text-rose-600">{error}</AppText> : null}
    </View>
  );
};

export default InputField;
