import { BaseToast } from "react-native-toast-message";
import type { ToastConfig, ToastConfigParams } from "react-native-toast-message";

const TOAST_THEME = {
  success: {
    accent: "#16a34a",
    background: "#FFFFFF",
    title: "#18181B",
  },
  error: {
    accent: "#dc2626",
    background: "#FFFFFF",
    title: "#18181B",
  },
  info: {
    accent: "#2563EB",
    background: "#FFFFFF",
    title: "#18181B",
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
          borderColor: "#E6DFD3",
          borderWidth: 1,
          backgroundColor: theme.background,
          borderRadius: 16,
        }}
        contentContainerStyle={{ paddingHorizontal: 14 }}
        text1Style={[
          { fontSize: 14, fontWeight: "600", color: theme.title },
          props.text1Style,
        ]}
        text2Style={[{ fontSize: 12, color: "#64748B" }, props.text2Style]}
      />
    );

const toastConfig: ToastConfig = {
  success: createToast(TOAST_THEME.success),
  error: createToast(TOAST_THEME.error),
  info: createToast(TOAST_THEME.info),
};

export default toastConfig;
