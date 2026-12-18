import { Pressable, View } from "react-native";
import type { ReactNode } from "react";

type CardProps = {
  children: ReactNode;
  className?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
};

const Card = ({ children, className = "", onPress, accessibilityLabel }: CardProps) => {
  const baseClassName = `rounded-2xl border border-orbi-border bg-orbi-card p-4 ${className}`;

  if (onPress) {
    return (
      <Pressable
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        onPress={onPress}
        className={`${baseClassName} active:border-orbi-borderLight active:bg-orbi-cardHover`}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View accessibilityRole="none" className={baseClassName}>
      {children}
    </View>
  );
};

export default Card;
