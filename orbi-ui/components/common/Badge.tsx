import { View } from "react-native";
import AppText from "./AppText";

export type BadgeVariant = "default" | "success" | "warning" | "error" | "info" | "purple";

type BadgeProps = {
  label: string;
  variant?: BadgeVariant;
  className?: string;
};

const VARIANT_STYLES: Record<BadgeVariant, { container: string; text: string }> = {
  default: {
    container: "bg-zinc-800/80 border-zinc-700",
    text: "text-zinc-300",
  },
  success: {
    container: "bg-emerald-950/60 border-emerald-800/50",
    text: "text-emerald-300",
  },
  warning: {
    container: "bg-amber-950/60 border-amber-800/50",
    text: "text-amber-300",
  },
  error: {
    container: "bg-rose-950/60 border-rose-800/50",
    text: "text-rose-300",
  },
  info: {
    container: "bg-sky-950/60 border-sky-800/50",
    text: "text-sky-300",
  },
  purple: {
    container: "bg-orbi-primary/15 border-orbi-primary/30",
    text: "text-orbi-glow",
  },
};

const Badge = ({ label, variant = "default", className = "" }: BadgeProps) => {
  const styles = VARIANT_STYLES[variant];

  return (
    <View
      accessibilityRole="text"
      className={`self-start rounded-full border px-3 py-1 ${styles.container} ${className}`}
    >
      <AppText className={`text-sm font-bold ${styles.text}`}>{label}</AppText>
    </View>
  );
};

export default Badge;
