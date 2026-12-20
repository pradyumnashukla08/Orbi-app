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
        const { GoogleSignin, isSuccessResponse } = await import("@react-native-google-signin/google-signin");
        GoogleSignin.configure({ webClientId: clientId, iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID });
        if (Platform.OS === "android") await GoogleSignin.hasPlayServices();
        const response = await GoogleSignin.signIn();
        if (isSuccessResponse(response) && response.data.idToken) {
          await handleCredentialResponse({ credential: response.data.idToken });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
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
