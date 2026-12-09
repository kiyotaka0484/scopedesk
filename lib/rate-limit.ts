import { getUpstashRedisConfig } from "@/lib/env";

/**
 * Fixed-window rate limiter for endpoints and actions.
 *
 * Uses Upstash Redis REST automatically when UPSTASH_REDIS_REST_URL and
 * UPSTASH_REDIS_REST_TOKEN are configured, and falls back to an in-memory
 * per-instance bucket map otherwise.
 */
export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

function rateLimitInMemory(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    if (buckets.size >= MAX_BUCKETS) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
      if (buckets.size >= MAX_BUCKETS) buckets.clear();
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  bucket.count += 1;
  if (bucket.count > limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

async function rateLimitUpstash(
  url: string,
  token: string,
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const redisKey = `scopedesk:rl:${key}`;
  const res = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["INCR", redisKey],
      ["PEXPIRE", redisKey, windowMs, "NX"],
      ["PTTL", redisKey],
    ]),
    signal: AbortSignal.timeout(3_000),
  });

  if (!res.ok) {
    throw new Error(`Upstash pipeline responded with ${res.status}`);
  }

  const results = (await res.json()) as Array<{ result?: number; error?: string }>;
  const count = Number(results?.[0]?.result ?? 0);
  const pttl = Number(results?.[2]?.result ?? windowMs);

  if (!Number.isFinite(count) || count <= 0) {
    throw new Error("Unexpected Upstash INCR response");
  }

  if (count > limit) {
    const ttlMs = Number.isFinite(pttl) && pttl > 0 ? pttl : windowMs;
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(ttlMs / 1000)) };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const upstash = getUpstashRedisConfig();
  if (upstash) {
    try {
      return await rateLimitUpstash(upstash.url, upstash.token, key, limit, windowMs);
    } catch (err) {
      console.error("[rate-limit:upstash] Falling back to in-memory:", err);
    }
  }
  return rateLimitInMemory(key, limit, windowMs);
}

export function clientIp(headers: Headers) {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "unknown"
  );
}
