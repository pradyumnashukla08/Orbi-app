import axios, { type InternalAxiosRequestConfig } from "axios";
import Constants from "expo-constants";
import { NativeModules, Platform } from "react-native";
import { useUserStore } from "../stores/user/useUserStore";

const getMetroHost = (): string | undefined => {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as { expoGoConfig?: { debuggerHost?: string } }).expoGoConfig?.debuggerHost;
  if (hostUri) return hostUri.split(":")[0];

  const scriptUrl = (NativeModules as { SourceCode?: { scriptURL?: string } }).SourceCode?.scriptURL;
  if (scriptUrl) {
    try {
      return new URL(scriptUrl).hostname;
    } catch {
      return undefined;
    }
  }
  return undefined;
};

const rawHost = getMetroHost() || "localhost";
const host =
  Platform.OS === "android" && (rawHost === "localhost" || rawHost === "127.0.0.1")
    ? "10.0.2.2"
    : rawHost;
const DEFAULT_PROD_ORIGIN = "https://orbi-app.onrender.com";
const configuredOrigin = process.env.EXPO_PUBLIC_API_URL?.trim();
if (!configuredOrigin) {
  console.log(
    __DEV__
      ? `[api] EXPO_PUBLIC_API_URL not set; using detected host ${host}:3000`
      : `[api] EXPO_PUBLIC_API_URL not set; using ${DEFAULT_PROD_ORIGIN}`
  );
}
const normalizeOrigin = (value: string): string => {
  const cleaned = value.replace(/\/+$/, "");
  return Platform.OS === "android"
    ? cleaned.replace(/^(https?):\/\/(?:localhost|127\.0\.0\.1)(?=:|\/|$)/, "$1://10.0.2.2")
    : cleaned;
};
const fallbackOrigin = __DEV__ ? `http://${host}:3000` : DEFAULT_PROD_ORIGIN;
const origin = normalizeOrigin(configuredOrigin || fallbackOrigin);

export const resolveMediaUri = (uri?: string | null): string | undefined => {
  if (!uri) return undefined;
  const trimmed = uri.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("/api/")) return `${origin}${trimmed}`;
  const filesPathMatch = trimmed.match(/^https?:\/\/[^/]+(\/api\/v1\/(?:files|images)\/.+)$/i);
  if (filesPathMatch) {
    return `${origin}${filesPathMatch[1]}`;
  }
  return trimmed;
};

const api = axios.create({
  baseURL: `${origin}/api/v1`,
  timeout: 45000,
  headers: {
    "Content-Type": "application/json",
  },
});

type RetryRequest = InternalAxiosRequestConfig & { retried?: boolean };
let rotation: { refresh: string; promise: Promise<string> } | undefined;

async function rotate(refresh: string) {
  try {
    const { data } = await api.post("/auth/rotate-token", { refreshToken: refresh });
    const session = useUserStore.getState();
    if (session.refreshToken !== refresh) throw new Error("Session changed");
    session.setAuthTokens(data.data.accessToken, data.data.refreshToken);
    return data.data.accessToken as string;
  } catch (error) {
    const session = useUserStore.getState();
    if (axios.isAxiosError(error) && error.response?.status === 401 && session.refreshToken === refresh) session.logout();
    throw error;
  } finally {
    if (rotation?.refresh === refresh) rotation = undefined;
  }
}

api.interceptors.response.use(response => response, async error => {
  const request: RetryRequest | undefined = error.config;
  const session = useUserStore.getState();
  if (error.response?.status !== 401 || !request?.headers.Authorization || request.retried ||
      !session.refreshToken || request.headers.Authorization !== "Bearer " + session.accessToken) throw error;
  request.retried = true;
  if (rotation?.refresh !== session.refreshToken) {
    rotation = { refresh: session.refreshToken, promise: rotate(session.refreshToken) };
  }
  request.headers.Authorization = "Bearer " + await rotation.promise;
  return api.request(request);
});

export default api;
