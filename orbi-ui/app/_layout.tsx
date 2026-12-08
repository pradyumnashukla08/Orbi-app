import { useEffect } from "react";
import { Stack } from "expo-router";
import Toast from "react-native-toast-message";
import toastConfig from "../config/toastConfig";
import { registerBackgroundSync } from "../sync/background";
import { syncOutbox } from "../sync/upload";
import "../global.css";

const RootLayout = () => {
  useEffect(() => {
    void registerBackgroundSync();
    void syncOutbox();
  }, []);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }} />
      <Toast config={toastConfig} />
    </>
  );
};

export default RootLayout;
