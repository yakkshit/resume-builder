import { describe, it, expect, vi } from "vitest";
import { sanitizeForPublicProfile, redactSensitiveData } from "@/lib/profile-sanitizer";
import { executeMcpToolCall } from "@/lib/mcp/mcp-tools-catalog";
import { GET } from "@/app/api/user/profile/route";
import { NextRequest } from "next/server";

// Mock DatabaseService
vi.mock("@/lib/db/plsql-storage", () => ({
  DatabaseService: {
    getUserProfile: vi.fn().mockImplementation(async (clerkId: string) => {
      return {
        id: "usr_mock_123",
        clerkId,
        name: "Alex Vance",
        email: "alex.vance@example.com",
        phone: "+1 555-0199",
        bio: "Senior Infrastructure Engineer specializing in Kubernetes and distributed systems.",
        avatarUrl: "https://example.com/avatar.png",
        isOnboarded: true,
        isIncognito: false,
        apiKeys: {
          gemini: "AIzaSySecretGeminiKey123",
          openai: "sk-proj-SecretOpenAiKey456",
        },
        preferences: {
          handle: "alexvance",
          targetRoles: ["Staff Platform Engineer", "Lead SRE"],
          links: ["https://github.com/alexvance", "https://linkedin.com/in/alexvance"],
          personalInstructions: "if you cant find any thing related search on my github repos...",
          rawVaultNotes: "# My Secret Career Plan\nLooking to exit current job in Q3.",
        },
        githubToken: "ghp_superSecretPersonalAccessToken789",
      };
    }),
  },
}));

describe("Public Profile Privacy Hardening & Leak Prevention (P0)", () => {
  const sensitiveUserDoc = {
    name: "Alex Vance",
    email: "alex.vance@example.com",
    phone: "+1 555-0199",
    bio: "Senior Infrastructure Engineer specializing in Kubernetes and distributed systems.",
    avatarUrl: "https://example.com/avatar.png",
    handle: "alexvance",
    targetRoles: ["Staff Platform Engineer", "Lead SRE"],
    links: ["https://github.com/alexvance", "https://linkedin.com/in/alexvance"],
    careerNotes: "Notes on internal projects that must remain private",
    personalInstructions: "if you cant find any thing related search on my github repos...",
    vaultMarkdown: "# Raw Memory Vault\nConfidential career notes and compensation expectations.",
    apiKeys: {
      gemini: "AIzaSySecretGeminiKey123",
      openai: "sk-proj-SecretOpenAiKey456",
    },
    githubToken: "ghp_superSecretPersonalAccessToken789",
    encryptionPassphrase: "my-ultra-secret-vault-passphrase",
    keyFingerprint: "sha256-fingerprint-abc",
  };

  it("sanitizeForPublicProfile strips all sensitive fields and exposes only public whitelist", () => {
    const publicProfile = sanitizeForPublicProfile(sensitiveUserDoc);

    // Whitelisted fields are present and intact
    expect(publicProfile.name).toBe("Alex Vance");
    expect(publicProfile.avatarUrl).toBe("https://example.com/avatar.png");
    expect(publicProfile.handle).toBe("alexvance");
    expect(publicProfile.targetRoles).toEqual(["Staff Platform Engineer", "Lead SRE"]);
    expect(publicProfile.links).toEqual([
      "https://github.com/alexvance",
      "https://linkedin.com/in/alexvance",
    ]);
    expect(publicProfile.publicBio).toBe(sensitiveUserDoc.bio);

    // Assert ZERO sensitive fields exist on the returned payload
    const serialized = JSON.stringify(publicProfile);
    expect((publicProfile as any).apiKeys).toBeUndefined();
    expect((publicProfile as any).phone).toBeUndefined();
    expect((publicProfile as any).email).toBeUndefined();
    expect((publicProfile as any).careerNotes).toBeUndefined();
    expect((publicProfile as any).personalInstructions).toBeUndefined();
    expect((publicProfile as any).vaultMarkdown).toBeUndefined();
    expect((publicProfile as any).githubToken).toBeUndefined();
    expect((publicProfile as any).encryptionPassphrase).toBeUndefined();
    expect((publicProfile as any).keyFingerprint).toBeUndefined();

    // Verify raw secret substrings are nowhere in the output string
    expect(serialized).not.toContain("AIzaSySecretGeminiKey123");
    expect(serialized).not.toContain("sk-proj-SecretOpenAiKey456");
    expect(serialized).not.toContain("ghp_superSecretPersonalAccessToken789");
    expect(serialized).not.toContain("my-ultra-secret-vault-passphrase");
    expect(serialized).not.toContain("if you cant find any thing related");
    expect(serialized).not.toContain("555-0199");
  });

  it("redactSensitiveData recursively deletes any keys matching secret/key/token/vault patterns", () => {
    const rawObj = {
      user: {
        name: "Alex",
        apiKey: "secret_123",
        vaultNotes: "secret notes",
      },
      status: "active",
      userSecretToken: "tok_456",
    };

    const redacted = redactSensitiveData(rawObj);
    expect(redacted).toEqual({
      user: {
        name: "Alex",
      },
      status: "active",
    });
  });

  it("GET /api/user/profile with public=true returns sanitized whitelist payload without apiKeys or vaultMarkdown", async () => {
    const req = new NextRequest("http://localhost:3000/api/user/profile?clerkId=usr_mock_123&public=true");
    const response = await GET(req);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.exists).toBe(true);
    expect(body.user).toBeDefined();

    // Whitelist check
    expect(body.user.name).toBe("Alex Vance");
    expect(body.user.publicBio).toContain("Senior Infrastructure Engineer");

    // Leak prevention assertions
    const stringified = JSON.stringify(body);
    expect(body.user.apiKeys).toBeUndefined();
    expect(body.user.githubToken).toBeUndefined();
    expect(body.user.phone).toBeUndefined();
    expect(stringified).not.toContain("AIzaSySecretGeminiKey123");
    expect(stringified).not.toContain("sk-proj-SecretOpenAiKey456");
    expect(stringified).not.toContain("if you cant find any thing related");
  });

  it("get_memory_vault tool rejects unauthenticated execution with 401 Unauthorized", async () => {
    const unauthCall = await executeMcpToolCall(
      "get_memory_vault",
      { userId: "usr_mock_123" },
      { userId: "usr_mock_123", isAuthenticated: false }
    );

    expect(unauthCall.isError).toBe(true);
    expect(unauthCall.content[0].text).toContain("Unauthorized");
    expect(unauthCall.content[0].text).toContain("401");
    expect(unauthCall.content[0].text).not.toContain("vaultMarkdown");
  });
});
