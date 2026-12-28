export const normalizeLink = (raw: string): string | null => {
  const input = raw.trim();
  if (!input || /[\s\\]/.test(input)) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(input) && !/^https?:\/\//i.test(input) &&
      !/^(localhost|[a-z0-9.-]+\.[a-z0-9-]+):\d+(?:[/?#]|$)/i.test(input)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : "https://" + input);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost" && !url.hostname.startsWith("[")) return null;
    if (url.hostname.split(".").some(part => !part)) return null;
    return url.href;
  } catch {
    return null;
  }
};
