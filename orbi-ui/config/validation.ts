const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_REGEX = /^\d{6}$/;

export const validateEmail = (value: string): string | undefined => {
  const trimmed = value.trim();
  if (!trimmed) return "Email address is required.";
  if (!EMAIL_REGEX.test(trimmed)) return "Enter a valid email address (e.g. you@example.com).";
  return undefined;
};

export const validateRequiredPassword = (value: string): string | undefined => {
  if (!value.trim()) return "Password is required.";
  return undefined;
};

export const validateStrongPassword = (value: string): string | undefined => {
  if (!value) return "Password is required.";
  if (value.length < 8) return "Password must be at least 8 characters.";
  if (value.length > 72) return "Password must be at most 72 characters.";
  return undefined;
};

export const validateFullName = (value: string): string | undefined => {
  const trimmed = value.trim();
  if (!trimmed) return "Full name is required.";
  if (trimmed.length < 2) return "Full name must be at least 2 characters.";
  if (trimmed.length > 80) return "Full name must be at most 80 characters.";
  return undefined;
};

export const validateOtp = (value: string): string | undefined => {
  const trimmed = value.trim();
  if (!trimmed) return "Verification code is required.";
  if (!OTP_REGEX.test(trimmed)) return "Enter the 6-digit numeric code.";
  return undefined;
};

export const validateCollectionName = (
  value: string,
  existingNames: string[],
): string | undefined => {
  const trimmed = value.trim();
  if (!trimmed) return "Collection name is required.";
  if (trimmed.length < 2) return "Collection name must be at least 2 characters.";
  if (trimmed.length > 30) return "Collection name must be at most 30 characters.";
  const duplicate = existingNames.some(
    (existing) => existing.trim().toLowerCase() === trimmed.toLowerCase(),
  );
  if (duplicate) return "A collection with this name already exists.";
  return undefined;
};


export type NormalizedUrlResult = {
  url?: string;
  hostname?: string;
  displayTitle?: string;
  error?: string;
};

export const normalizeUrl = (raw: string): NormalizedUrlResult => {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: "Please enter a URL link." };
  }
  if (/\s/.test(trimmed)) {
    return { error: "URL links cannot contain spaces." };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return { error: "Only http:// and https:// links are supported." };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { error: "Only http:// and https:// links are supported." };
    }

    const host = parsed.hostname.toLowerCase();
    const isIpv4 = /^(\d{1,3}\.){3}\d{1,3}$/.test(host);
    const isDomain =
      host === "localhost" ||
      (!host.startsWith(".") &&
        !host.endsWith(".") &&
        !host.includes("..") &&
        /\.[a-z0-9-]{2,}$/i.test(host));

    if (!host || (!isIpv4 && !isDomain)) {
      return { error: "Enter a valid URL (e.g. https://example.com)." };
    }

    const cleanHost = host.replace(/^www\./, "");
    const pathPart =
      parsed.pathname && parsed.pathname !== "/" ? parsed.pathname.slice(0, 32) : "";

    return {
      url: parsed.toString(),
      hostname: cleanHost,
      displayTitle: `${cleanHost}${pathPart}`,
    };
  } catch {
    return { error: "Enter a valid URL (e.g. https://example.com)." };
  }
};

export const validateNoteContent = (raw: string): string | undefined => {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "Please enter a note before saving.";
  }
  if (trimmed.length > 8000) {
    return "Note must be under 8,000 characters.";
  }
  return undefined;
};

export const buildNoteTitle = (raw: string): string => {
  const firstLine =
    raw
      .trim()
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "";
  const compact = firstLine.replace(/\s+/g, " ");
  if (!compact) return "Quick Note";
  return compact.length > 48 ? `${compact.slice(0, 45).trimEnd()}...` : compact;
};
