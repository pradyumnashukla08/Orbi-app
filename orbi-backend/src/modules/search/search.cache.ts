import { env } from "../../config/env.js";
import type { FileDocument } from "../file/file.interface.js";
import { searchFiles } from "./search.service.js";
import { redisGet, redisSetEx } from "../../queue/redis.js";

export type SearchMode = "vector" | "text";
export interface SearchResult { files: FileDocument[]; mode: SearchMode; }

const norm = (q: string) => q.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 200);
export const searchCacheKey = (userId: string, q: string) => `orbi:search:${userId}:${norm(q)}`;

const parseCachedResult = (raw: string): SearchResult | null => {
  try {
    return JSON.parse(raw) as SearchResult;
  } catch {
    return null;
  }
};

export const searchFilesCached = async (userId: string, query: string): Promise<SearchResult & { cached: boolean }> => {
  const key = searchCacheKey(userId, query);
  const cached = await redisGet(key);
  if (cached) {
    const parsed = parseCachedResult(cached);
    if (parsed) return { ...parsed, cached: true };
  }
  const result = await searchFiles(userId, query);
  await redisSetEx(key, env.SEARCH_CACHE_TTL_SECONDS, JSON.stringify(result));
  return { ...result, cached: false };
};
