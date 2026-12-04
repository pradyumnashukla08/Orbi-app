import { BaseToast } from "react-native-toast-message";
import type { ToastConfig, ToastConfigParams } from "react-native-toast-message";

const TOAST_THEME = {
  success: {
    accent: "#22c55e",
    background: "#141418",
    title: "#f4f4f5",
  },
  error: {
    accent: "#ef4444",
    background: "#141418",
    title: "#f4f4f5",
  },
  info: {
    accent: "#7C5CFF",
    background: "#141418",
    title: "#f4f4f5",
  },
};

type ToastTheme = (typeof TOAST_THEME)[keyof typeof TOAST_THEME];

const createToast =
  (theme: ToastTheme) => (props: ToastConfigParams<unknown>) =>
    (
      <BaseToast
        {...props}
        style={{
          borderLeftColor: theme.accent,
          borderLeftWidth: 4,
          borderColor: "#23232B",
          borderWidth: 1,
          backgroundColor: theme.background,
          borderRadius: 12,
        }}
        contentContainerStyle={{ paddingHorizontal: 14 }}
        text1Style={[
          { fontSize: 14, fontWeight: "600", color: theme.title },
          props.text1Style,
        ]}
        text2Style={[{ fontSize: 12, color: "#a1a1aa" }, props.text2Style]}
      />
    );

const toastConfig: ToastConfig = {
  success: createToast(TOAST_THEME.success),
  error: createToast(TOAST_THEME.error),
  info: createToast(TOAST_THEME.info),
};

export default toastConfig;
