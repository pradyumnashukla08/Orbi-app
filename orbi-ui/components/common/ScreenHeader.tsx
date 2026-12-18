import { Pressable, View } from "react-native";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Ionicons } from "@expo/vector-icons";
import AppText from "./AppText";

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightAction?: ReactNode;
  className?: string;
};

const ScreenHeader = ({
  title,
  subtitle,
  showBack = false,
  onBack,
  rightAction,
  className = "",
}: ScreenHeaderProps) => {
  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  };

  return (
    <View className={`flex-row items-center justify-between pb-4 pt-2 ${className}`}>
      <View className="flex-1 flex-row items-center gap-3 pr-2">
        {showBack && (
          <Pressable
            accessibilityLabel="Go back"
            accessibilityRole="button"
            onPress={handleBack}
            className="h-10 w-10 items-center justify-center rounded-full border border-orbi-border bg-orbi-card active:bg-orbi-cardHover"
          >
            <Ionicons name="chevron-back" size={20} color="#334155" />
          </Pressable>
        )}
        <View className="flex-1">
          <AppText className="text-2xl font-bold tracking-tight text-zinc-900">
            {title}
          </AppText>
          {subtitle ? (
            <AppText className="mt-0.5 text-sm font-normal text-slate-500">
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </View>
      {rightAction ? <View>{rightAction}</View> : null}
    </View>
  );
};

export default ScreenHeader;
