import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clientIp, rateLimit } from "@/lib/rate-limit";

describe("rateLimit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T12:00:00Z"));
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("enforces fixed-window limits in memory and resets after windowMs", async () => {
    const key = "unit-test:mem-1";
    const r1 = await rateLimit(key, 2, 10_000);
    const r2 = await rateLimit(key, 2, 10_000);
    const r3 = await rateLimit(key, 2, 10_000);

    expect(r1).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(r2).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBe(10);

    vi.advanceTimersByTime(10_001);
    const r4 = await rateLimit(key, 2, 10_000);
    expect(r4).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });

  it("uses Upstash Redis REST pipeline when configured", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://us1-test.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-secret-token");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: 1 }, { result: 1 }, { result: 60_000 }]), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: 6 }, { result: 0 }, { result: 42_500 }]), {
          status: 200,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const okRes = await rateLimit("unit-test:upstash", 5, 60_000);
    expect(okRes).toEqual({ allowed: true, retryAfterSeconds: 0 });

    const blockedRes = await rateLimit("unit-test:upstash", 5, 60_000);
    expect(blockedRes).toEqual({ allowed: false, retryAfterSeconds: 43 });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://us1-test.upstash.io/pipeline");
  });

  it("falls back to in-memory limiter if Upstash fails", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://us1-test.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "upstash-secret-token");

    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

    const res = await rateLimit("unit-test:fallback", 1, 5_000);
    expect(res).toEqual({ allowed: true, retryAfterSeconds: 0 });

    const res2 = await rateLimit("unit-test:fallback", 1, 5_000);
    expect(res2.allowed).toBe(false);
  });

  it("extracts clientIp from proxy headers safely", () => {
    const h1 = new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" });
    expect(clientIp(h1)).toBe("203.0.113.5");

    const h2 = new Headers({ "x-real-ip": "198.51.100.7" });
    expect(clientIp(h2)).toBe("198.51.100.7");

    expect(clientIp(new Headers())).toBe("unknown");
  });
});
