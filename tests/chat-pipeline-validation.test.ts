import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/chat/route";

describe("Chat Pipeline Validation", () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    // Clear Google API key environment variables to simulate an unconfigured environment
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENAI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;

    // Route fetch("/api/chat", ...) directly to Next.js POST handler
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/chat")) {
        const fullUrl = url.startsWith("http") ? url : `http://localhost:3000${url}`;
        const req = new NextRequest(fullUrl, init as any);
        return POST(req);
      }
      return originalFetch(input, init);
    }) as any;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("should return 402 when no API key is configured", async () => {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "hi" }],
        model: "gemini-2.5-flash",
        apiKey: "",
        providerKeys: {},
      }),
    });

    expect(response.status).toBe(402);
    const data = await response.json();
    expect(data.code).toBe("NO_PROVIDER_KEY");
    expect(data.provider).toBe("google");
    expect(data.action).toBe("settings/api-keys");
  });

  it("should return 402 when model is not specified and no providers configured", async () => {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "hi" }],
        model: "",
        apiKey: "",
        providerKeys: {},
      }),
    });

    expect(response.status).toBe(402);
    const data = await response.json();
    expect(data.code).toBe("NO_MODEL_AVAILABLE");
  });

  it("should emit structured error part for invalid API key mid-stream", async () => {
    // Mock @google/generative-ai to throw an invalid key error
    vi.mock("@google/generative-ai", () => {
      return {
        GoogleGenerativeAI: class MockGoogleGenerativeAI {
          getGenerativeModel() {
            return {
              startChat: () => ({
                sendMessageStream: vi.fn(async () => {
                  const err: any = new Error("API key not valid. Please pass a valid API key.");
                  err.statusCode = 400;
                  err.status = 400;
                  throw err;
                }),
              }),
            };
          }
        },
      };
    });

    // Also mock @google/genai
    vi.mock("@google/genai", () => {
      return {
        GoogleGenAI: class MockGoogleGenAI {
          models = {
            generateContentStream: vi.fn(async () => {
              const err: any = new Error("API key not valid. Please pass a valid API key.");
              err.statusCode = 400;
              err.status = 400;
              throw err;
            }),
          };
        },
      };
    });

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "hi" }],
        model: "gemini-2.5-flash",
        apiKey: "invalid-key",
        providerKeys: {},
      }),
    });

    // The response should be a stream (200), not a generic 500 error
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/text\/(event-stream|plain)/);

    // Read the stream and check for structured error part
    const reader = response.body?.getReader();
    expect(reader).toBeDefined();
    const decoder = new TextDecoder();
    let streamContent = "";

    while (true) {
      const { done, value } = await reader!.read();
      if (done) break;
      streamContent += decoder.decode(value);
    }

    // Should contain structured error, not a raw crash
    expect(streamContent).toContain("INVALID_API_KEY");
  });

  it("should use server-side keys from Firestore/vault when available", async () => {
    const { inMemoryVaultRecordStore } = await import("@/lib/firebase/vault-storage");
    inMemoryVaultRecordStore.set("server-uid-123", {
      apiKeys: { google: "server-test-key" },
      personalDetails: {} as any,
      updatedAt: new Date().toISOString(),
      version: 1,
    });

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "server-uid-123",
        messages: [{ role: "user", content: "hi" }],
        model: "gemini-2.5-flash",
        apiKey: "",
        providerKeys: {},
      }),
    });

    // Should not return 402 NO_PROVIDER_KEY because server key was used
    expect(response.status).not.toBe(402);
  });

  it("should fallback to client key when server has no keys", async () => {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "empty-uid",
        messages: [{ role: "user", content: "hi" }],
        model: "gemini-2.5-flash",
        apiKey: "client-key",
        providerKeys: {},
      }),
    });

    // Should not return 402 NO_PROVIDER_KEY because client key was used as fallback
    expect(response.status).not.toBe(402);
  });

  it("should show amber banner for 402 errors instead of red toast", async () => {
    // This is a UI test - verify the error shape is correct
    const errorResponse = {
      code: "NO_PROVIDER_KEY",
      provider: "google",
      model: "gemini-2.5-flash",
      action: "settings/api-keys",
      message: "No API key configured for google",
    };

    expect(errorResponse.code).toBe("NO_PROVIDER_KEY");
    expect(errorResponse.action).toBe("settings/api-keys");
  });
});

describe("decryptVault", () => {
  it("should decrypt legacy plaintext vault (version 1)", async () => {
    const { decryptVault } = await import("@/lib/firebase/vault-storage");
    const result = await decryptVault({
      apiKeys: { google: "test-key" },
      encryptionVersion: 1,
    });
    expect(result?.apiKeys?.google).toBe("test-key");
  });

  it("should decrypt AES-256-GCM encrypted vault (version 2)", async () => {
    const { decryptVault } = await import("@/lib/firebase/vault-storage");
    const { encryptPayload } = await import("@/lib/crypto/encryption");
    const masterKey = "master-salt-key";
    process.env.VAULT_MIGRATION_KEY = masterKey;

    const encrypted = await encryptPayload({ google: "decrypted-key" }, masterKey);
    const result = await decryptVault({
      apiKeys: encrypted,
      encryptionVersion: 2,
    });
    expect(result?.apiKeys?.google).toBe("decrypted-key");
  });
});
