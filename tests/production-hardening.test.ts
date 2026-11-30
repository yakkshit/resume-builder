import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  rateLimit,
  rateLimitResponse,
  resetRateLimits,
  getClientIp,
} from "@/lib/security/rate-limiter";
import { OPTIONS, POST as proxyPOST } from "@/app/api/mcp/proxy/route";
import { GET as healthGET, HEAD as healthHEAD } from "@/app/api/health/route";
import { resolveModelAlias, AVAILABLE_MODELS } from "@/lib/chat-models";
import { getModelCapabilities } from "@/lib/model-capabilities";

describe("Phase 9: Production Hardening & Resilience", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  describe("1. Server-Side Rate Limiter", () => {
    it("allows requests under the limit", () => {
      const res1 = rateLimit("test-ip-1", 3, 1000);
      expect(res1.success).toBe(true);
      expect(res1.remaining).toBe(2);

      const res2 = rateLimit("test-ip-1", 3, 1000);
      expect(res2.success).toBe(true);
      expect(res2.remaining).toBe(1);

      const res3 = rateLimit("test-ip-1", 3, 1000);
      expect(res3.success).toBe(true);
      expect(res3.remaining).toBe(0);
    });

    it("rejects requests exceeding the limit with 429 status and proper headers", () => {
      // Consume 2 out of 2 limit
      rateLimit("test-ip-blocked", 2, 60000);
      rateLimit("test-ip-blocked", 2, 60000);

      // 3rd request should fail
      const blocked = rateLimit("test-ip-blocked", 2, 60000);
      expect(blocked.success).toBe(false);
      expect(blocked.remaining).toBe(0);

      const response = rateLimitResponse(blocked, "Custom rate limit message");
      expect(response.status).toBe(429);
      expect(response.headers.get("X-RateLimit-Limit")).toBe("2");
      expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
      expect(response.headers.get("Retry-After")).toBeDefined();
    });

    it("resets limits when explicitly cleared", () => {
      rateLimit("test-ip-reset", 1, 60000);
      expect(rateLimit("test-ip-reset", 1, 60000).success).toBe(false);

      resetRateLimits();

      expect(rateLimit("test-ip-reset", 1, 60000).success).toBe(true);
    });

    it("correctly extracts client IP from proxy headers", () => {
      const reqWithForwarded = new NextRequest("http://localhost:3000/api/test", {
        headers: { "x-forwarded-for": "203.0.113.195, 70.41.3.18" },
      });
      expect(getClientIp(reqWithForwarded)).toBe("203.0.113.195");

      const reqWithRealIp = new NextRequest("http://localhost:3000/api/test", {
        headers: { "x-real-ip": "198.51.100.4" },
      });
      expect(getClientIp(reqWithRealIp)).toBe("198.51.100.4");

      const reqWithCfIp = new NextRequest("http://localhost:3000/api/test", {
        headers: { "cf-connecting-ip": "192.0.2.1" },
      });
      expect(getClientIp(reqWithCfIp)).toBe("192.0.2.1");

      const reqFallback = new NextRequest("http://localhost:3000/api/test");
      expect(getClientIp(reqFallback)).toBe("127.0.0.1");
    });
  });

  describe("2. MCP Proxy CORS & Preflight", () => {
    it("handles OPTIONS preflight request with correct CORS headers", async () => {
      const res = await OPTIONS();
      expect(res.status).toBe(204);
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expect(res.headers.get("Access-Control-Allow-Methods")).toContain("POST");
      expect(res.headers.get("Access-Control-Allow-Headers")).toContain("Content-Type");
    });

    it("returns CORS headers on POST response error", async () => {
      const req = new NextRequest("http://localhost:3000/api/mcp/proxy", {
        method: "POST",
        body: JSON.stringify({}),
      });

      const res = await proxyPOST(req);
      expect(res.status).toBe(400);
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
      const data = await res.json();
      expect(data.error.message).toContain("Missing target URL");
    });
  });

  describe("3. Monitoring & Uptime Health Endpoint", () => {
    it("GET /api/health returns 200 with service status and uptime", async () => {
      const res = await healthGET();
      expect(res.status).toBe(200);

      const body = await res.json();
      expect(body.status).toBe("healthy");
      expect(body.version).toBe("2.14.0");
      expect(typeof body.uptime).toBe("number");
      expect(body.services.api).toBe("ok");
      expect(["ready", "heuristic"]).toContain(body.services.classifier);
      expect(body.services.sync).toBe("operational");
      expect(body.services.vault).toBe("zero-knowledge-encrypted");
    });

    it("HEAD /api/health returns 200 with no-store cache headers", async () => {
      const res = await healthHEAD();
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toContain("no-store");
    });
  });

  describe("4. Phase 4 Model Matrix & Aliasing", () => {
    it("resolves legacy model aliases to canonical IDs", () => {
      expect(resolveModelAlias("gemini-pro")).toBe("gemini-2.5-flash");
      expect(resolveModelAlias("gpt-4")).toBe("gpt-4o");
      expect(resolveModelAlias("claude-3-sonnet")).toBe("claude-3-7-sonnet");
      expect(resolveModelAlias("deepseek-v2")).toBe("deepseek-v3");
      expect(resolveModelAlias("gemini-2.5-flash")).toBe("gemini-2.5-flash");
    });

    it("contains DeepSeek V3.2 in available models", () => {
      const match = AVAILABLE_MODELS.find((m) => m.value === "deepseek-v3.2");
      expect(match).toBeDefined();
      expect(match?.label).toBe("DeepSeek V3.2");
    });

    it("correctly resolves capabilities for aliased and modern models", () => {
      const gpt4Caps = getModelCapabilities("gpt-4"); // resolves to gpt-4o
      expect(gpt4Caps.imageInput).toBe(true);
      expect(gpt4Caps.toolUsage).toBe(true);

      const ds32Caps = getModelCapabilities("deepseek-v3.2");
      expect(ds32Caps.thinking).toBe(true);
      expect(ds32Caps.toolUsage).toBe(true);
    });
  });
});
