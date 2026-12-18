import { Redis } from "ioredis";
import { env } from "../config/env.js";

let client: Redis | null = null;
let warned = false;

const enabled = () => env.REDIS_ENABLED === "true" && Boolean(env.REDIS_URL?.trim());

export function getRedis(): Redis | null {
  if (!enabled()) return null;
  if (client) return client;
  client = new Redis(env.REDIS_URL!, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });
  client.on("error", (err: Error) => {
    if (!warned) { console.warn("[redis] unavailable, falling back:", err.message); warned = true; }
  });
  void client.connect().catch(() => {});
  return client;
}

export async function redisGet(key: string): Promise<string | null> {
  try { const r = getRedis(); return r ? await r.get(key) : null; } catch { return null; }
}
export async function redisSetEx(key: string, ttlSeconds: number, value: string): Promise<void> {
  try {
    const r = getRedis();
    if (r) await r.set(key, value, "EX", ttlSeconds);
  } catch {
    return;
  }
}
export async function redisDel(key: string): Promise<void> {
  try {
    const r = getRedis();
    if (r) await r.del(key);
  } catch {
    return;
  }
}
export async function redisIncrWithTtl(key: string, ttlSeconds: number): Promise<number | null> {
  try {
    const r = getRedis(); if (!r) return null;
    const v = await r.incr(key);
    if (v === 1) await r.expire(key, ttlSeconds);
    return v;
  } catch { return null; }
}
export async function redisSetNx(key: string, ttlSeconds: number, value: string): Promise<boolean | null> {
  try { const r = getRedis(); if (!r) return null; const res = await r.set(key, value, "EX", ttlSeconds, "NX"); return res === "OK"; } catch { return null; }
}
export async function closeRedis(): Promise<void> {
  try {
    await client?.quit();
  } catch {
    client = null;
    return;
  }
  client = null;
}
