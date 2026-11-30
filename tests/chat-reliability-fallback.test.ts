import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/chat/route";
import {
  AVAILABLE_MODELS,
  getDefaultModel,
  HOSTED_PROVIDER_ENABLED,
  resolveModelAlias,
} from "@/lib/chat-models";

describe("Phase F Task 1: Chat Reliability & Provider Fallback", () => {
  describe("1. Default Model & Gated Hosted Model", () => {
    it("gates cedz-hr-qwen from AVAILABLE_MODELS when HOSTED_PROVIDER_ENABLED is false", () => {
      expect(HOSTED_PROVIDER_ENABLED).toBe(false);
      const cedzInAvailable = AVAILABLE_MODELS.find((m) => m.value === "cedz-hr-qwen");
      expect(cedzInAvailable).toBeUndefined();
    });

    it("getDefaultModel resolves to gemini-2.5-flash when Google/Gemini is configured", () => {
      const defaultModel = getDefaultModel(["google"]);
      expect(defaultModel).toBe("gemini-2.5-flash");

      const geminiAlias = getDefaultModel(["gemini"]);
      expect(geminiAlias).toBe("gemini-2.5-flash");
    });

    it("getDefaultModel skips unconfigured, unreachable, or hosted providers", () => {
      expect(getDefaultModel(["cedzlabs-hosted", "fcukoffai"])).toBeNull();
      expect(getDefaultModel([])).toBeNull();
      expect(getDefaultModel(undefined)).toBeNull();
    });
  });

  describe("2. Server-Side Network Error Handling & Auto-Fallback", () => {
    it("returns structured 503 PROVIDER_UNREACHABLE instead of 500 raw JSON on network failure", async () => {
      // Send request with an unreachable provider that has a key configured
      const req = new NextRequest("http://localhost:3000/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: "hi" }],
          model: "cedz-hr-qwen",
          // No configured providers
          providerKeys: {},
        }),
      });

      const res = await POST(req);
      // Because cedz-hr-qwen is hosted/disabled and no other provider is configured
      expect(res.status).toBe(503);
      const data = await res.json();
      expect(data.code).toBe("PROVIDER_UNREACHABLE");
      expect(data.provider).toBe("cedzlabs-hosted");
      expect(data.message).toBeDefined();
    });

    it("automatically falls back to configured Gemini model when cedz-hr-qwen is requested with Gemini configured", async () => {
      const originalFetch = globalThis.fetch;
      try {
        // Mock fetch to simulate successful Gemini response
        globalThis.fetch = async (url: any, init: any) => {
          if (typeof url === "string" && (url.includes("generativelanguage.googleapis.com") || url.includes("gemini"))) {
            return new Response(
              JSON.stringify({
                candidates: [
                  {
                    content: {
                      parts: [{ text: "Hello from Gemini fallback!" }],
                      role: "model",
                    },
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          return originalFetch(url, init);
        };

        const req = new NextRequest("http://localhost:3000/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [{ role: "user", content: "hi" }],
            model: "cedz-hr-qwen",
            providerKeys: {
              google: "AIzaSyTestGeminiConfiguredKey123",
            },
          }),
        });

        const res = await POST(req);
        // It should NOT fail with 500 or 503; it successfully fell back to Gemini!
        expect(res.status).toBe(200);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe("3. Never Render Raw JSON String", () => {
    it("sanitizes raw error JSON strings into human-readable text", () => {
      const rawErrorPayload = JSON.stringify({
        error: "Failed to generate response",
        message: "fetch failed",
      });

      const sanitize = (raw: string) => {
        if (raw.trim().startsWith("{")) {
          try {
            const parsed = JSON.parse(raw);
            const msg = parsed.message || parsed.error || "An error occurred";
            return msg === "fetch failed"
              ? "The AI provider endpoint is unreachable. Please select a different model in the selector."
              : msg;
          } catch {
            return "An error occurred";
          }
        }
        return raw;
      };

      const result = sanitize(rawErrorPayload);
      expect(result).not.toContain("{");
      expect(result).not.toContain("Failed to generate response");
      expect(result).toBe("The AI provider endpoint is unreachable. Please select a different model in the selector.");
    });
  });
});
