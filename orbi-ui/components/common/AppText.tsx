import { Platform, Text } from "react-native";
import type { TextProps } from "react-native";

type AppTextProps = TextProps & {
  className?: string;
};

const AppText = ({ className, style, children, ...props }: AppTextProps) => {
  return (
    <Text
      textBreakStrategy={Platform.OS === "android" ? "simple" : undefined}
      android_hyphenationFrequency="none"
      className={className}
      style={[
        Platform.OS === "android" ? { fontFamily: "sans-serif" } : undefined,
        style,
      ]}
      {...props}
    >
      {children}
    </Text>
  );
};

export default AppText;
