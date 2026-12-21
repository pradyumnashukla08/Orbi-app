import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { isRunningInExpoGo } from "expo";
import { router } from "expo-router";
import Toast from "react-native-toast-message";
import { Ionicons } from "@expo/vector-icons";
import AppText from "./AppText";
import api from "../../config/api";
import clientCatchError from "../../config/clientCatchError";
import { useUserStore } from "../../stores/user/useUserStore";

type GsiCallbackResponse = {
  credential?: string;
};

type GsiIdApi = {
  initialize: (config: {
    client_id: string;
    callback: (response: GsiCallbackResponse) => void;
  }) => void;
  renderButton: (element: HTMLElement, options: Record<string, string | number>) => void;
};

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GsiIdApi;
      };
    };
  }
}

type GoogleLoginProps = {
  redirectPath: string;
};

const GoogleLogin = ({ redirectPath }: GoogleLoginProps) => {
  const { login, setAuthTokens } = useUserStore();
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [gisError, setGisError] = useState<string | null>(null);
  const isLoadingRef = useRef<boolean>(false);

  const handleCredentialResponse = async (response: GsiCallbackResponse) => {
    const idToken = response.credential;
    if (!idToken) {
      Toast.show({
        type: "error",
        text1: "Google Sign-In",
        text2: "Google did not return a token. Please try again.",
      });
      return;
    }
    if (isLoadingRef.current) return;

    isLoadingRef.current = true;
    setIsLoading(true);
    try {
      const result = await api.post("/auth/google", { idToken });
      const data = result.data.data as {
        user: { fullName: string; email: string };
        accessToken: string;
        refreshToken: string;
      };

      login(data.user.fullName, data.user.email);
      setAuthTokens(data.accessToken, data.refreshToken);

      Toast.show({
        type: "success",
        text1: "Signed in with Google",
        text2: `Welcome, ${data.user.fullName}.`,
      });
      router.replace(redirectPath);
    } catch (error: unknown) {
      clientCatchError(error);
    } finally {
      isLoadingRef.current = false;
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (Platform.OS !== "web") return;

    const clientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId || clientId.startsWith("xxxx")) {
      setGisError("Google Sign-In is disabled until EXPO_PUBLIC_GOOGLE_CLIENT_ID is set.");
      return;
    }

    const initGoogleButton = () => {
      const google = window.google?.accounts?.id;
      const container = document.getElementById("googleBtn");
      if (!google || !container) {
        setGisError("Google Sign-In failed to load.");
        return;
      }
      google.initialize({
        client_id: clientId,
        callback: handleCredentialResponse,
      });
      container.innerHTML = "";
      google.renderButton(container, {
        theme: "outline",
        size: "large",
        width: 280,
      });
    };

    const existingScript = document.getElementById("gsi-client-script");
    if (existingScript) {
      if (window.google?.accounts?.id) {
        initGoogleButton();
      } else {
        existingScript.addEventListener("load", initGoogleButton);
      }
      return;
    }

    const script = document.createElement("script");
    script.id = "gsi-client-script";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGoogleButton;
    script.onerror = () => setGisError("Could not load Google Sign-In.");
    document.head.appendChild(script);
  }, []);

  if (Platform.OS !== "web") {
    // Expo Go lacks RNGoogleSignin. Importing it can fail during module evaluation.
    if (isRunningInExpoGo()) {
      return (
        <AppText className="text-center text-sm text-slate-500">
          Google Sign-In is unavailable in Expo Go. Use the web app or an Orbi development build.
        </AppText>
      );
    }

    const signIn = async () => {
      const clientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
      if (!clientId || clientId.startsWith("xxxx")) {
        Toast.show({
          type: "info",
          text1: "Google Sign-In Not Configured",
          text2: "Set EXPO_PUBLIC_GOOGLE_CLIENT_ID in .env and use a development build.",
        });
        return;
      }
      try {
        const { GoogleSignin, isSuccessResponse } = await import(
          "@react-native-google-signin/google-signin"
        );
        const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || undefined;
        GoogleSignin.configure({ webClientId: clientId, iosClientId });
        if (Platform.OS === "android") await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        const response = await GoogleSignin.signIn();
        if (isSuccessResponse(response)) {
          if (!response.data.idToken) {
            Toast.show({
              type: "error",
              text1: "Google Sign-In",
              text2: "Google did not return an ID token. Check webClientId configuration.",
            });
            return;
          }
          await handleCredentialResponse({ credential: response.data.idToken });
          return;
        }
        const errorCode = (response as { type?: string }).type;
        if (errorCode === "cancelled") {
          return;
        }
      } catch (error) {
        const err = error as { code?: string; message?: string };
        const message = err?.message ?? (error instanceof Error ? error.message : "");
        const code = err?.code;
        if (code === "SIGN_IN_CANCELLED" || code === "-5") {
          return;
        }
        if (code === "IN_PROGRESS") {
          return;
        }
        if (code === "PLAY_SERVICES_NOT_AVAILABLE") {
          Toast.show({
            type: "error",
            text1: "Google Play Services Required",
            text2: "Please update or enable Google Play Services on this device.",
          });
          return;
        }
        if (code === "10" || message.includes("DEVELOPER_ERROR")) {
          Toast.show({
            type: "error",
            text1: "Google OAuth Setup Needed",
            text2: "Add Android package com.orbiinformation.orbi and EAS SHA-1 in Google Cloud Console.",
          });
          return;
        }
        if (message.includes("RNGoogleSignin") || message.includes("TurboModuleRegistry")) {
          Toast.show({
            type: "info",
            text1: "Development Build Required",
            text2: "Native Google Sign-In requires a dev build (npx expo run:android).",
          });
          return;
        }
        clientCatchError(error);
      }
    };
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        onPress={signIn}
        disabled={isLoading}
        className={`flex-row items-center justify-center gap-2.5 rounded-full border border-orbi-border bg-orbi-card px-4 py-3.5 active:bg-orbi-cardHover ${isLoading ? "opacity-50" : ""}`}
      >
        <Ionicons name="logo-google" size={18} color="#18181B" />
        <AppText className="text-base font-bold text-zinc-900">
          {isLoading ? "Signing in with Google…" : "Continue with Google\u2002"}
        </AppText>
      </Pressable>
    );
  }

  return (
    <View className="items-center" accessibilityLabel="Continue with Google">
      {isLoading && (
        <AppText className="mb-2 text-xs font-semibold text-slate-600">Signing in with Google…</AppText>
      )}
      {gisError ? (
        <AppText className="text-center text-xs text-slate-500">{gisError}</AppText>
      ) : (
        <View
          nativeID="googleBtn"
          pointerEvents={isLoading ? "none" : "auto"}
          className={`min-h-[44px] items-center justify-center ${isLoading ? "opacity-50" : ""}`}
        />
      )}
    </View>
  );
};

export default GoogleLogin;
