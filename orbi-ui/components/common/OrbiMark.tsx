import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type OrbiMarkProps = {
  size?: "sm" | "md" | "lg";
  className?: string;
};

const SIZE_STYLES = {
  sm: {
    outer: "h-9 w-9 rounded-full",
    inner: "h-7 w-7 rounded-full",
    icon: 16,
  },
  md: {
    outer: "h-12 w-12 rounded-full",
    inner: "h-9 w-9 rounded-full",
    icon: 20,
  },
  lg: {
    outer: "h-18 w-18 rounded-full p-2",
    inner: "h-14 w-14 rounded-full",
    icon: 28,
  },
};

const OrbiMark = ({ size = "md", className = "" }: OrbiMarkProps) => {
  const styles = SIZE_STYLES[size];

  return (
    <View
      className={`items-center justify-center border border-sky-200 bg-sky-50 ${styles.outer} ${className}`}
    >
      <View
        className={`items-center justify-center border border-blue-200 bg-blue-50 ${styles.inner}`}
      >
        <Ionicons name="planet-outline" size={styles.icon} color="#2563EB" />
      </View>
    </View>
  );
};

export default OrbiMark;
