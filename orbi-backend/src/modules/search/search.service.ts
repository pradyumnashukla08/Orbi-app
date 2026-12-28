import { env } from "../../config/env.js";
import type { FileDocument } from "../file/file.interface.js";
import { File } from "../file/file.model.js";
import { getAiProvider } from "../processing/ai.provider.js";

export type SearchMode = "vector" | "text";

export interface SearchResult {
  files: FileDocument[];
  mode: SearchMode;
}

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildFieldOr = (pattern: RegExp) => [
  { title: pattern },
  { collection: pattern },
  { "extracted.summary": pattern },
  { "extracted.text": pattern },
  { "extracted.transcript": pattern },
  { "extracted.tags": pattern },
  { "extracted.ocrText": pattern },
];

const dedupeFiles = (groups: FileDocument[][]): FileDocument[] => {
  const seen = new Set<string>();
  const merged: FileDocument[] = [];
  for (const group of groups) {
    for (const file of group) {
      const id = file._id.toString();
      if (seen.has(id)) continue;
      seen.add(id);
      merged.push(file);
    }
  }
  return merged;
};

const vectorSearch = async (
  userId: string,
  query: string,
  collectionFilter?: RegExp,
): Promise<FileDocument[]> => {
  const provider = getAiProvider();
  if (!provider.canEmbed) return [];

  const vector = await provider.embed(query);
  if (!vector) return [];

  try {
    const files = await File.aggregate([
      {
        $vectorSearch: {
          index: env.ATLAS_VECTOR_INDEX,
          path: "embedding",
          queryVector: vector,
          numCandidates: 100,
          limit: 20,
          filter: { userId },
        },
      },
      {
        $match: {
          deletedAt: null,
          ...(collectionFilter ? { collection: collectionFilter } : {}),
        },
      },
      { $project: { dataUrl: 0, embedding: 0 } },
    ]).exec();

    return files as unknown as FileDocument[];
  } catch (error: unknown) {
    console.warn("[search] Vector search unavailable, falling back to text:", error);
    return [];
  }
};

const textSearch = async (
  userId: string,
  query: string,
  collectionFilter?: RegExp,
): Promise<FileDocument[]> => {
  const escaped = escapeRegex(query);
  const pattern = new RegExp(escaped, "i");
  const baseFilter: Record<string, unknown> = {
    userId,
    deletedAt: null,
    ...(collectionFilter ? { collection: collectionFilter } : {}),
  };

  let textHits: FileDocument[] = [];
  try {
    textHits = await File.find(
      { ...baseFilter, $text: { $search: query } },
      { score: { $meta: "textScore" } },
    )
      .sort({ score: { $meta: "textScore" } })
      .limit(20)
      .exec();
  } catch (error: unknown) {
    console.warn("[search] Text index search unavailable, falling back to regex:", error);
  }

  const collectionHits = collectionFilter
    ? []
    : await File.find({ userId, deletedAt: null, collection: pattern })
        .sort({ createdAt: -1 })
        .limit(20)
        .exec();

  const mergedDirect = dedupeFiles([collectionHits, textHits]).slice(0, 20);
  if (mergedDirect.length > 0) return mergedDirect;

  const phraseHits = await File.find({
    ...baseFilter,
    $or: buildFieldOr(pattern),
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .exec();

  if (phraseHits.length > 0) return phraseHits;

  const tokens = query
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1)
    .slice(0, 5);

  if (tokens.length <= 1) return [];

  return File.find({
    ...baseFilter,
    $and: tokens.map((token) => ({
      $or: buildFieldOr(new RegExp(escapeRegex(token), "i")),
    })),
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .exec();
};

export const searchFiles = async (
  userId: string,
  query: string,
  options?: { collection?: string },
): Promise<SearchResult> => {
  const trimmed = query.trim();
  const collectionFilter = options?.collection?.trim()
    ? new RegExp(`^${escapeRegex(options.collection.trim())}$`, "i")
    : undefined;

  const textPromise = textSearch(userId, trimmed, collectionFilter);

  if (env.VECTOR_SEARCH_ENABLED === "true") {
    const [vectorFiles, textFiles] = await Promise.all([
      vectorSearch(userId, trimmed, collectionFilter),
      textPromise,
    ]);
    if (vectorFiles.length > 0) {
      const merged = dedupeFiles([vectorFiles, textFiles]).slice(0, 20);
      return { files: merged, mode: "vector" };
    }
    return { files: textFiles, mode: "text" };
  }

  const textFiles = await textPromise;
  return { files: textFiles, mode: "text" };
};
