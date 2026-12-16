import { isAxiosError } from "axios";
import Toast from "react-native-toast-message";

const AUTH_ERROR_CODES = ["AUTH_TOKEN_INVALID", "AUTH_TOKEN_MISSING"];

type ApiErrorBody = {
  message?: string;
  error?: string;
  code?: string;
  details?: unknown;
};

const getString = (value: unknown): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined;

const detailMessage = (details: unknown): string | undefined => {
  if (!Array.isArray(details)) return undefined;
  const parts = details
    .map((detail) => {
      if (!detail || typeof detail !== "object") return undefined;
      const record = detail as { field?: unknown; message?: unknown };
      const field = getString(record.field);
      const message = getString(record.message);
      if (!message) return undefined;
      return field ? `${field}: ${message}` : message;
    })
    .filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.slice(0, 3).join("; ") : undefined;
};

const clientCatchError = (error: unknown): void => {
  if (isAxiosError(error)) {
    if (!error.response) {
      const target = error.config?.baseURL ?? "backend server";
      const message =
        error.code === "ECONNABORTED"
          ? `Request timed out connecting to ${target}`
          : `Cannot reach ${target}. Make sure the backend server is running.`;
      Toast.show({ type: "error", text1: "Connection Error", text2: message });
      return;
    }

    const data = error.response?.data as ApiErrorBody | undefined;

    const errorCode = getString(data?.code) ?? getString(data?.error);
    if (errorCode && AUTH_ERROR_CODES.includes(errorCode)) {
      return;
    }

    const base =
      getString(data?.message) ??
      getString(data?.error) ??
      getString(error.response?.statusText) ??
      "Server error";
    const details = detailMessage(data?.details);
    const message = details ? `${base}: ${details}` : base;

    Toast.show({ type: "error", text1: "Error", text2: message });
    return;
  }

  if (error instanceof Error) {
    Toast.show({ type: "error", text1: "Error", text2: error.message });
    return;
  }

  Toast.show({ type: "error", text1: "Error", text2: "Internal server error" });
};

export default clientCatchError;
