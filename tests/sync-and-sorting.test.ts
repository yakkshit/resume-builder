import { describe, it, expect, beforeEach } from "vitest";
import {
  sortChats,
  groupChatsByDate,
  sortWalletActivity,
  sortVaultSections,
  sortTemplates,
  sortTools,
  sortModels,
  CANONICAL_VAULT_ORDER,
  TEMPLATE_REGISTRY,
  PROVIDER_ORDER,
} from "@/lib/sorting";
import {
  saveToFirebaseVault,
  loadFromFirebaseVault,
  VersionConflictError,
  inMemoryVaultRecordStore,
} from "@/lib/firebase/vault-storage";
import { SyncManager } from "@/lib/sync/sync-manager";

describe("Phase C: Sync & Deterministic Sorting Integrity", () => {
  beforeEach(() => {
    SyncManager.clear();
  });

  describe("1. sortChats & groupChatsByDate", () => {
    it("sorts chats descending by updatedAt", () => {
      const now = Date.now();
      const chats = [
        { id: "1", updatedAt: new Date(now - 10000).toISOString() },
        { id: "2", updatedAt: new Date(now).toISOString() },
        { id: "3", updatedAt: new Date(now - 50000).toISOString() },
      ];
      const sorted = sortChats(chats);
      expect(sorted.map((c) => c.id)).toEqual(["2", "1", "3"]);
    });

    it("groups chats into today, previous 30 days, and older", () => {
      const now = new Date();
      const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
      const yesterdayDate = new Date(todayDate.getTime() - 24 * 3600 * 1000);
      const ancientDate = new Date(todayDate.getTime() - 40 * 24 * 3600 * 1000);

      const chats = [
        { id: "c-old", updatedAt: ancientDate.toISOString() },
        { id: "c-today", updatedAt: todayDate.toISOString() },
        { id: "c-prev", updatedAt: yesterdayDate.toISOString() },
      ];

      const { todayChats, previousChats, olderChats, sorted } = groupChatsByDate(chats);
      expect(sorted[0].id).toBe("c-today");
      expect(todayChats.map((c) => c.id)).toContain("c-today");
      expect(previousChats.map((c) => c.id)).toContain("c-prev");
      expect(olderChats.map((c) => c.id)).toContain("c-old");
    });
  });

  describe("2. sortWalletActivity", () => {
    it("sorts wallet activities descending by redeemedAt", () => {
      const activities = [
        { id: "a1", redeemedAt: "2026-01-01T10:00:00Z" },
        { id: "a2", redeemedAt: "2026-03-01T10:00:00Z" },
        { id: "a3", redeemedAt: "2026-02-01T10:00:00Z" },
      ];
      const sorted = sortWalletActivity(activities);
      expect(sorted.map((a) => a.id)).toEqual(["a2", "a3", "a1"]);
    });
  });

  describe("3. sortVaultSections", () => {
    it("sorts sections according to CANONICAL_VAULT_ORDER and alphabetizes unknowns", () => {
      const sections = [
        { title: "Custom Achievements" },
        { title: "Notable Projects" },
        { title: "Professional Summary" },
        { title: "Alpha Unknown Section" },
        { title: "Core Skills & Competencies" },
      ];

      const sorted = sortVaultSections(sections);
      expect(sorted[0].title).toBe("Professional Summary");
      expect(sorted[1].title).toBe("Core Skills & Competencies");
      expect(sorted[2].title).toBe("Notable Projects");
      // Unknown titles alphabetized at end
      expect(sorted[3].title).toBe("Alpha Unknown Section");
      expect(sorted[4].title).toBe("Custom Achievements");
    });
  });

  describe("4. sortTemplates", () => {
    it("sorts templates by TEMPLATE_REGISTRY order", () => {
      const templates = [
        { id: "cyberpunk-hud" },
        { id: "classic" },
        { id: "modern" },
        { id: "unknown-custom-tpl" },
      ];

      const sorted = sortTemplates(templates);
      expect(sorted[0].id).toBe("modern");
      expect(sorted[1].id).toBe("classic");
      expect(sorted[2].id).toBe("cyberpunk-hud");
      expect(sorted[3].id).toBe("unknown-custom-tpl");
    });
  });

  describe("5. sortTools", () => {
    it("sorts tools alphabetically within category", () => {
      const tools = [
        { name: "search_memory_vault", category: "vault" },
        { name: "generate_resume_pdf", category: "resume" },
        { name: "get_memory_vault", category: "vault" },
        { name: "analyze_ats_score", category: "resume" },
      ];

      const sorted = sortTools(tools);
      // resume category comes before vault category alphabetically
      expect(sorted.map((t) => t.name)).toEqual([
        "analyze_ats_score",
        "generate_resume_pdf",
        "get_memory_vault",
        "search_memory_vault",
      ]);
    });
  });

  describe("6. sortModels", () => {
    it("sorts models by PROVIDER_ORDER and newest-first within provider", () => {
      const models = [
        { value: "gpt-4o", label: "GPT-4o", provider: "OpenAI" },
        { value: "gemini-2.0", label: "Gemini 2.0", provider: "Google" },
        { value: "gemini-3.0", label: "Gemini 3.0", provider: "Google" },
        { value: "claude-3-5", label: "Claude 3.5 Sonnet", provider: "Anthropic" },
      ];

      const sorted = sortModels(models);
      // Google -> OpenAI -> Anthropic
      expect(sorted[0].provider).toBe("Google");
      expect(sorted[0].value).toBe("gemini-3.0"); // 3.0 before 2.0 DESC
      expect(sorted[1].provider).toBe("Google");
      expect(sorted[1].value).toBe("gemini-2.0");
      expect(sorted[2].provider).toBe("OpenAI");
      expect(sorted[3].provider).toBe("Anthropic");
    });
  });

  describe("7. Optimistic Concurrency in saveToFirebaseVault", () => {
    const testUid = "test-concurrency-user-1";

    it("saves initial version and increments on sequential writes", async () => {
      const firstSave = await saveToFirebaseVault({
        uid: testUid,
        personalDetails: { name: "Version 1" },
      });
      expect(firstSave.ok).toBe(true);
      expect(firstSave.version).toBeGreaterThan(0);

      const secondSave = await saveToFirebaseVault({
        uid: testUid,
        personalDetails: { name: "Version 2" },
        expectedVersion: firstSave.version,
      });
      expect(secondSave.ok).toBe(true);
      expect(secondSave.version).toBe(firstSave.version + 1);
    });

    it("throws VersionConflictError on version mismatch", async () => {
      const initialSave = await saveToFirebaseVault({
        uid: "test-concurrency-mismatch",
        personalDetails: { name: "Tab A" },
      });

      // Tab B tries to save with stale expectedVersion
      await expect(
        saveToFirebaseVault({
          uid: "test-concurrency-mismatch",
          personalDetails: { name: "Tab B stale write" },
          expectedVersion: initialSave.version - 1,
        })
      ).rejects.toThrow(VersionConflictError);
    });

    it("bypasses conflict check when forceOverwrite is true", async () => {
      const initialSave = await saveToFirebaseVault({
        uid: "test-concurrency-force",
        personalDetails: { name: "Tab A" },
      });

      const forceSave = await saveToFirebaseVault({
        uid: "test-concurrency-force",
        personalDetails: { name: "Tab B forced overwrite" },
        expectedVersion: 999999,
        forceOverwrite: true,
      });
      expect(forceSave.ok).toBe(true);
      expect(forceSave.version).toBeGreaterThan(initialSave.version);
    });
  });

  describe("8. SyncManager In-Memory TTL Cache", () => {
    it("stores and retrieves cached values within TTL", async () => {
      SyncManager.setCache("test-key", { hello: "world" });
      const cached = await SyncManager.getFromCache<{ hello: string }>("test-key");
      expect(cached).toEqual({ hello: "world" });
    });

    it("invalidates cache explicitly", async () => {
      SyncManager.setCache("test-key-2", { status: "active" });
      SyncManager.invalidateCache("test-key-2");
      const cached = await SyncManager.getFromCache("test-key-2");
      expect(cached).toBeNull();
    });
  });
});
