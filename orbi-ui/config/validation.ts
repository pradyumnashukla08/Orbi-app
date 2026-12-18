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
