import { NextRequest, NextResponse } from "next/server";

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetTime: number; // Unix timestamp in ms
}

export interface RateLimitOptions {
  limit?: number;
  windowMs?: number;
}

// In-memory sliding window store
interface WindowEntry {
  timestamps: number[];
}

const rateLimitStore = new Map<string, WindowEntry>();

// Default configuration presets
export const RATE_LIMIT_PRESETS = {
  chat: { limit: 60, windowMs: 60_000 }, // 60 req/min
  jobs: { limit: 30, windowMs: 60_000 }, // 30 req/min
  mcpProxy: { limit: 120, windowMs: 60_000 }, // 120 req/min
  auth: { limit: 15, windowMs: 60_000 }, // 15 req/min
  health: { limit: 300, windowMs: 60_000 }, // 300 req/min
  default: { limit: 100, windowMs: 60_000 }, // 100 req/min
} as const;

/**
 * Extracts the client IP address reliably from incoming request headers.
 */
export function getClientIp(req: Request | NextRequest): string {
  try {
    const headers = req.headers;
    const xForwardedFor = headers.get("x-forwarded-for");
    if (xForwardedFor) {
      // First IP is the actual client in multi-proxy chains
      const clientIp = xForwardedFor.split(",")[0].trim();
      if (clientIp) return clientIp;
    }

    const xRealIp = headers.get("x-real-ip");
    if (xRealIp?.trim()) return xRealIp.trim();

    const cfConnectingIp = headers.get("cf-connecting-ip");
    if (cfConnectingIp?.trim()) return cfConnectingIp.trim();
  } catch {
    // fallback
  }

  return "127.0.0.1";
}

/**
 * In-memory sliding window rate limiter.
 * Automatically cleans up expired timestamps and records current hit.
 */
export function rateLimit(
  key: string,
  limit: number = 60,
  windowMs: number = 60_000
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;

  let entry = rateLimitStore.get(key);
  if (!entry) {
    entry = { timestamps: [] };
    rateLimitStore.set(key, entry);
  }

  // Filter timestamps within the current sliding window
  entry.timestamps = entry.timestamps.filter((ts) => ts > windowStart);

  if (entry.timestamps.length >= limit) {
    const oldestTimestamp = entry.timestamps[0] || now;
    const resetTime = oldestTimestamp + windowMs;
    return {
      success: false,
      limit,
      remaining: 0,
      resetTime,
    };
  }

  // Record this hit
  entry.timestamps.push(now);
  const remaining = Math.max(0, limit - entry.timestamps.length);
  const resetTime = now + windowMs;

  return {
    success: true,
    limit,
    remaining,
    resetTime,
  };
}

/**
 * Returns a standardized 429 Too Many Requests response with standard RateLimit headers.
 */
export function rateLimitResponse(
  result: RateLimitResult,
  customMessage?: string
): NextResponse {
  const retryAfterSeconds = Math.max(1, Math.ceil((result.resetTime - Date.now()) / 1000));

  const response = NextResponse.json(
    {
      error: {
        message: customMessage || "Too many requests. Please slow down and try again.",
        code: "RATE_LIMIT_EXCEEDED",
        retryAfter: retryAfterSeconds,
      },
    },
    { status: 429 }
  );

  response.headers.set("X-RateLimit-Limit", String(result.limit));
  response.headers.set("X-RateLimit-Remaining", String(result.remaining));
  response.headers.set("X-RateLimit-Reset", String(Math.ceil(result.resetTime / 1000)));
  response.headers.set("Retry-After", String(retryAfterSeconds));

  return response;
}

/**
 * Attaches rate limit tracking headers to successful responses.
 */
export function applyRateLimitHeaders(response: NextResponse | Response, result: RateLimitResult): void {
  try {
    response.headers.set("X-RateLimit-Limit", String(result.limit));
    response.headers.set("X-RateLimit-Remaining", String(result.remaining));
    response.headers.set("X-RateLimit-Reset", String(Math.ceil(result.resetTime / 1000)));
  } catch {
    // Headers might be immutable on certain Response instances
  }
}

/**
 * Clear rate limit store (useful for unit tests and diagnostics).
 */
export function resetRateLimits(): void {
  rateLimitStore.clear();
}
