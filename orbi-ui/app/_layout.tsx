import { useEffect } from "react";
import { AppState, StatusBar, type AppStateStatus } from "react-native";
import { Stack } from "expo-router";
import { useUserStore } from "../stores/user/useUserStore";
import { useDeviceFilesStore } from "../stores/user/useDeviceFilesStore";
import Toast from "react-native-toast-message";
import toastConfig from "../config/toastConfig";
import { registerBackgroundSync } from "../sync/background";
import { scanAllDeviceSources, syncDeviceIndexToBackend } from "../sync/deviceScanner";
import { syncRemoteMemories } from "../sync/remoteSync";
import { syncOutbox } from "../sync/upload";
import { pauseAllJobPolling, resumeAllJobPolling, syncJobPollingFromStore, stopJobPolling } from "../sync/jobPolling";
import "../global.css";

const RootLayout = () => {
  useEffect(() => {
    void registerBackgroundSync();
    void syncOutbox();
    void syncRemoteMemories();
    syncJobPollingFromStore();
    void useDeviceFilesStore.getState().hydrateDeviceFiles().then(() => scanAllDeviceSources());

    let previousState = useUserStore.getState();
    const unsubscribe = useUserStore.subscribe((state) => {
      const shouldFlush =
        state.hasHydrated &&
        Boolean(state.accessToken) &&
        (!previousState.hasHydrated || !previousState.accessToken);
      previousState = state;
      if (shouldFlush) {
        void syncOutbox();
        void syncRemoteMemories();
        void syncDeviceIndexToBackend();
      }
    });

    const onAppState = (state: AppStateStatus) => {
      if (state === "active") {
        void syncOutbox();
        void syncRemoteMemories();
        void scanAllDeviceSources();
        resumeAllJobPolling();
      } else pauseAllJobPolling();
    };
    const sub = AppState.addEventListener("change", onAppState);

    return () => {
      unsubscribe();
      sub.remove();
      for (const item of useUserStore.getState().items) {
        if (item.jobId) stopJobPolling(item.jobId);
      }
    };
  }, []);

  return (
    <>
      <StatusBar barStyle="dark-content" />
      <Stack screenOptions={{ headerShown: false }} />
      <Toast config={toastConfig} />
    </>
  );
};

export default RootLayout;
