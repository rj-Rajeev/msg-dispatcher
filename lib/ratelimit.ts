import { getRedis } from "@/lib/redis";

const WINDOW_SEC = 60;

export async function rateLimit(
  key: string,
  limit: number
): Promise<{ ok: true } | { ok: false; retryAfterSec: number }> {
  if (!process.env.REDIS_URL) {
    return { ok: true };
  }

  const redis = getRedis();
  const now = Math.floor(Date.now() / 1000);
  const windowKey = `rl:${key}:${Math.floor(now / WINDOW_SEC)}`;
  const count = await redis.incr(windowKey);
  if (count === 1) {
    await redis.expire(windowKey, WINDOW_SEC + 2);
  }
  if (count > limit) {
    return { ok: false, retryAfterSec: WINDOW_SEC - (now % WINDOW_SEC) };
  }
  return { ok: true };
}

export function getRateLimitPerMinute(): number {
  const raw = process.env.RATE_LIMIT_PER_MINUTE;
  const n = raw ? parseInt(raw, 10) : 120;
  return Number.isFinite(n) && n > 0 ? n : 120;
}
