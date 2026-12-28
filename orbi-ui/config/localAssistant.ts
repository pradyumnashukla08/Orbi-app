import type { BrainItem, Collection } from "../stores/user/useUserStore";
import type { DeviceFileItem } from "../types/file";

const LOCAL_STOP_WORDS = new Set([
  "what",
  "did",
  "do",
  "does",
  "i",
  "save",
  "saved",
  "in",
  "on",
  "at",
  "from",
  "to",
  "my",
  "the",
  "a",
  "an",
  "summarize",
  "summary",
  "show",
  "find",
  "search",
  "list",
  "all",
  "any",
  "collection",
  "collections",
  "folder",
  "folders",
  "category",
  "categories",
  "memories",
  "memory",
  "items",
  "about",
  "for",
  "and",
  "or",
  "are",
  "is",
  "have",
  "has",
  "there",
  "recently",
  "recent",
]);

export const deviceFileToBrainItem = (file: DeviceFileItem): BrainItem => ({
  id: file.deviceFileId,
  title: file.name,
  type:
    file.category === "image"
      ? "image"
      : file.category === "audio"
        ? "voice"
        : "file",
  snippet: `On phone • ${file.folderPath}`,
  timestamp: new Date(file.modifiedAt).toLocaleDateString(),
  collection: file.folderPath,
  tags: ["phone", file.category],
  localUri: file.uri,
  mimeType: file.mimeType,
});

export const runLocalAssistantQuery = ({
  queryText,
  items,
  collections,
  deviceFiles,
  isOfflineOrSignedOut = false,
}: {
  queryText: string;
  items: BrainItem[];
  collections: Collection[];
  deviceFiles: DeviceFileItem[];
  isOfflineOrSignedOut?: boolean;
}): { reply: string; matches: BrainItem[] } => {
  const q = queryText.trim().toLowerCase();
  const knownCollectionNames = Array.from(
    new Set(
      [
        ...collections.map((c) => c.name.trim()),
        ...items.map((it) => it.collection.trim()),
      ].filter(Boolean)
    )
  ).sort((a, b) => b.length - a.length);

  const matchedCollection = knownCollectionNames.find((name) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(queryText);
  });

  if (/\b(collections?|folders?|categories)\b/i.test(q) && !matchedCollection) {
    const counts = knownCollectionNames.map((name) => {
      const count = items.filter(
        (it) => it.collection.trim().toLowerCase() === name.toLowerCase()
      ).length;
      return `${name} (${count})`;
    });
    return {
      reply:
        counts.length > 0
          ? `Your collections are: ${counts.join(", ")}.`
          : "You don't have any collections yet.",
      matches: items.slice(0, 6),
    };
  }

  const colWords = new Set(
    (matchedCollection ?? "").toLowerCase().split(/\s+/).filter(Boolean)
  );
  const tokens = q
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !LOCAL_STOP_WORDS.has(t) && !colWords.has(t));

  if (matchedCollection) {
    const inCollection = items.filter(
      (item) => item.collection.trim().toLowerCase() === matchedCollection.toLowerCase()
    );
    const refined =
      tokens.length > 0
        ? inCollection.filter((item) => {
            const haystack = `${item.title} ${item.snippet} ${item.type} ${item.tags.join(" ")}`.toLowerCase();
            return tokens.some((token) => haystack.includes(token));
          })
        : inCollection;
    const matches = refined.length > 0 ? refined : inCollection;

    if (matches.length === 0) {
      return {
        reply: `${matchedCollection} currently has 0 saved memories.`,
        matches: [],
      };
    }

    const preview = matches
      .slice(0, 3)
      .map((m) =>
        m.snippet && m.snippet.toLowerCase() !== m.title.toLowerCase()
          ? `"${m.title}" (${m.snippet.slice(0, 80)})`
          : `"${m.title}"`
      )
      .join(" • ");
    return {
      reply: `In ${matchedCollection}, you have ${matches.length} saved item${matches.length === 1 ? "" : "s"}: ${preview}`,
      matches,
    };
  }

  const matchesCloud = items.filter((item) => {
    const haystack = `${item.title} ${item.snippet} ${item.collection} ${item.type} ${item.tags.join(" ")}`.toLowerCase();
    if (haystack.includes(q)) return true;
    return tokens.length > 0 && tokens.some((token) => haystack.includes(token));
  });
  const deviceMatches = deviceFiles
    .filter((file) => {
      const haystack = `${file.name} ${file.folderPath} ${file.category} ${file.mimeType}`.toLowerCase();
      if (haystack.includes(q)) return true;
      return tokens.length > 0 && tokens.some((token) => haystack.includes(token));
    })
    .slice(0, 8)
    .map(deviceFileToBrainItem);
  const matches = [...matchesCloud, ...deviceMatches];

  if (matches.length === 0) {
    return {
      reply: isOfflineOrSignedOut
        ? `No local or phone matches found for "${queryText}". Sign in to search cloud-indexed memories too.`
        : `No saved memories matched "${queryText}".`,
      matches: [],
    };
  }

  const preview = matches
    .slice(0, 3)
    .map((m) =>
      m.snippet && m.snippet.toLowerCase() !== m.title.toLowerCase()
        ? `"${m.title}" [${m.collection}]: ${m.snippet.slice(0, 80)}`
        : `"${m.title}" [${m.collection}]`
    )
    .join(" • ");

  return {
    reply: `Found ${matches.length} matching memor${matches.length === 1 ? "y" : "ies"}: ${preview}`,
    matches,
  };
};
