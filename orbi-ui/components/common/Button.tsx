import { ActivityIndicator, Pressable, View } from "react-native";
import type { ReactNode } from "react";
import AppText from "./AppText";

export type ButtonVariant = "primary" | "secondary" | "outline" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  disabled?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  className?: string;
  textClassName?: string;
  accessibilityLabel?: string;
};

const VARIANT_CONTAINER_STYLES: Record<ButtonVariant, string> = {
  primary: "bg-orbi-primary active:bg-orbi-primaryDark border-orbi-primary",
  secondary: "bg-orbi-card active:bg-orbi-cardHover border-orbi-border",
  outline: "bg-transparent active:bg-orbi-cardHover border-orbi-borderLight",
  danger: "bg-rose-50 active:bg-rose-100 border-rose-200",
  ghost: "bg-transparent active:bg-orbi-cardHover border-transparent",
};

const VARIANT_TEXT_STYLES: Record<ButtonVariant, string> = {
  primary: "text-white font-bold",
  secondary: "text-zinc-900 font-bold",
  outline: "text-zinc-800 font-bold",
  danger: "text-rose-600 font-bold",
  ghost: "text-slate-600 font-normal",
};

const SIZE_CONTAINER_STYLES: Record<ButtonSize, string> = {
  sm: "px-4 py-2.5 rounded-full",
  md: "px-5 py-3.5 rounded-full",
  lg: "px-6 py-4 rounded-full",
};

const SIZE_TEXT_STYLES: Record<ButtonSize, string> = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-lg",
};

const Button = ({
  title,
  onPress,
  variant = "primary",
  size = "md",
  isLoading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  className = "",
  textClassName = "",
  accessibilityLabel,
}: ButtonProps) => {
  const isActionDisabled = disabled || isLoading;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityRole="button"
      accessibilityState={{ disabled: isActionDisabled }}
      disabled={isActionDisabled}
      onPress={onPress}
      className={`flex-row items-center justify-center border ${VARIANT_CONTAINER_STYLES[variant]} ${SIZE_CONTAINER_STYLES[size]} ${
        isActionDisabled ? "opacity-50" : "opacity-100"
      } ${className}`}
    >
      {isLoading ? (
        <ActivityIndicator
          size="small"
          color={
            variant === "primary"
              ? "#ffffff"
              : variant === "danger"
                ? "#e11d48"
                : "#2563EB"
          }
        />
      ) : (
        <View className="w-full flex-row items-center justify-center gap-2">
          {leftIcon}
          <AppText
            className={`${!leftIcon && !rightIcon ? "w-full text-center" : ""} ${VARIANT_TEXT_STYLES[variant]} ${SIZE_TEXT_STYLES[size]} ${textClassName}`}
          >
            {title}
          </AppText>
          {rightIcon}
        </View>
      )}
    </Pressable>
  );
};

export default Button;
