import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { redisIncrWithTtl } from "../queue/redis.js";

const MEMORY_WINDOW_MS = 60_000;
const MAX_MEMORY_BUCKETS = 10_000;
const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

const incrementMemoryBucket = (userKey: string, now: number): { count: number; retryAfterSec: number } => {
  if (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
    for (const [entryKey, bucket] of memoryBuckets.entries()) {
      if (bucket.resetAt <= now) {
        memoryBuckets.delete(entryKey);
      }
    }
    if (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
      memoryBuckets.clear();
    }
  }

  const existing = memoryBuckets.get(userKey);
  if (!existing || existing.resetAt <= now) {
    memoryBuckets.set(userKey, { count: 1, resetAt: now + MEMORY_WINDOW_MS });
    return { count: 1, retryAfterSec: Math.ceil(MEMORY_WINDOW_MS / 1000) };
  }

  existing.count += 1;
  return {
    count: existing.count,
    retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
};

export async function uploadRateLimit(req: Request, res: Response, next: () => void) {
  if (env.NODE_ENV === "test") {
    next();
    return;
  }

  const userId = req.auth?.userId || req.ip || "anon";
  const now = Date.now();
  const key = `orbi:rl:upload:${userId}:${Math.floor(now / MEMORY_WINDOW_MS)}`;
  const count = await redisIncrWithTtl(key, 70);

  if (count === null) {
    const fallback = incrementMemoryBucket(userId, now);
    if (fallback.count > env.UPLOAD_RATE_LIMIT_PER_MINUTE) {
      res.set("Retry-After", String(fallback.retryAfterSec));
      res.status(429).json({
        success: false,
        message: "Too many uploads. Please try again later.",
        requestId: req.id,
      });
      return;
    }
    next();
    return;
  }

  if (count > env.UPLOAD_RATE_LIMIT_PER_MINUTE) {
    res.set("Retry-After", "60");
    res.status(429).json({ success: false, message: "Too many uploads. Please try again later.", requestId: req.id });
    return;
  }
  next();
}
