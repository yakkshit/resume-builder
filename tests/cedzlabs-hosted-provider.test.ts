import { describe, it, expect } from "vitest";
import { AVAILABLE_MODELS, ALL_SUPPORTED_MODELS, resolveProvider, HOSTED_PROVIDER_ENABLED } from "@/lib/chat-models";

describe("CedzLabs Hosted Provider Rename & Preservation (P1)", () => {
  it("resolves cedz-hr-qwen to cedzlabs-hosted provider", () => {
    const provider = resolveProvider("cedz-hr-qwen");
    expect(provider).toBe("cedzlabs-hosted");
  });

  it("ensures no model in AVAILABLE_MODELS uses FcukOff AI as provider", () => {
    const fcukoffModels = AVAILABLE_MODELS.filter(
      (m) => m.provider.toLowerCase().includes("fcukoff")
    );
    expect(fcukoffModels).toHaveLength(0);

    // Gated behind HOSTED_PROVIDER_ENABLED (false by default)
    expect(HOSTED_PROVIDER_ENABLED).toBe(false);
    const cedzModelInUI = AVAILABLE_MODELS.find((m) => m.value === "cedz-hr-qwen");
    expect(cedzModelInUI).toBeUndefined();

    // Preserved in backend catalog
    const cedzModelInCatalog = ALL_SUPPORTED_MODELS.find((m) => m.value === "cedz-hr-qwen");
    expect(cedzModelInCatalog).toBeDefined();
    expect(cedzModelInCatalog?.provider).toBe("CedzLabs Hosted");
  });

  it("handles case-insensitive and legacy aliases gracefully without crashing", () => {
    expect(resolveProvider("CedzLabs-Hosted")).toBe("cedzlabs-hosted");
    expect(resolveProvider("fcukoff")).toBe("cedzlabs-hosted");
  });
});
