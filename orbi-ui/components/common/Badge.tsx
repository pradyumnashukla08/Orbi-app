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
    container: "bg-orbi-cardHover border-orbi-border",
    text: "text-slate-700",
  },
  success: {
    container: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-700",
  },
  warning: {
    container: "bg-amber-50 border-amber-200",
    text: "text-amber-700",
  },
  error: {
    container: "bg-rose-50 border-rose-200",
    text: "text-rose-700",
  },
  info: {
    container: "bg-sky-50 border-sky-200",
    text: "text-sky-700",
  },
  purple: {
    container: "bg-blue-50 border-blue-200",
    text: "text-orbi-primary",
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
