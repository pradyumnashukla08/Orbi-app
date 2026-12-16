import { env } from "../../config/env.js";
import type { FileDocument } from "../file/file.interface.js";
import { File } from "../file/file.model.js";
import { getAiProvider } from "../processing/ai.provider.js";

export type SearchMode = "vector" | "text";

export interface SearchResult {
  files: FileDocument[];
  mode: SearchMode;
}

const vectorSearch = async (userId: string, query: string): Promise<FileDocument[]> => {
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
      { $match: { deletedAt: null } },
      { $project: { dataUrl: 0, embedding: 0 } },
    ]).exec();

    return files as unknown as FileDocument[];
  } catch (error: unknown) {
    console.warn("[search] Vector search unavailable, falling back to text:", error);
    return [];
  }
};

const textSearch = async (userId: string, query: string): Promise<FileDocument[]> => {
  try {
    const files = await File.find(
      { userId, deletedAt: null, $text: { $search: query } },
      { score: { $meta: "textScore" } },
    )
      .sort({ score: { $meta: "textScore" } })
      .limit(20)
      .exec();

    if (files.length > 0) return files;
  } catch (error: unknown) {
    console.warn("[search] Text index search unavailable, falling back to regex:", error);
  }

  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(escaped, "i");

  return File.find({
    userId,
    deletedAt: null,
    $or: [
      { title: pattern },
      { collection: pattern },
      { "extracted.summary": pattern },
      { "extracted.text": pattern },
      { "extracted.tags": pattern },
      { "extracted.ocrText": pattern },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .exec();
};

export const searchFiles = async (userId: string, query: string): Promise<SearchResult> => {
  const trimmed = query.trim();

  if (env.VECTOR_SEARCH_ENABLED === "true") {
    const vectorFiles = await vectorSearch(userId, trimmed);
    if (vectorFiles.length > 0) {
      return { files: vectorFiles, mode: "vector" };
    }
  }

  const textFiles = await textSearch(userId, trimmed);
  return { files: textFiles, mode: "text" };
};
