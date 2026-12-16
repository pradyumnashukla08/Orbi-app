import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { redisIncrWithTtl } from "../queue/redis.js";

export async function uploadRateLimit(req: Request, res: Response, next: () => void) {
  const userId = req.auth?.userId || req.ip || "anon";
  const key = `orbi:rl:upload:${userId}:${Math.floor(Date.now() / 60000)}`;
  const count = await redisIncrWithTtl(key, 70);
  if (count === null) return next(); // redis down => allow
  if (count > env.UPLOAD_RATE_LIMIT_PER_MINUTE) {
    res.status(429).json({ success: false, message: "Too many uploads. Please try again later.", requestId: req.id });
    return;
  }
  next();
}
