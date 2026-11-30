import { describe, it, expect } from "vitest";
import { AVAILABLE_MODELS, resolveProvider } from "@/lib/chat-models";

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

    const cedzModel = AVAILABLE_MODELS.find((m) => m.value === "cedz-hr-qwen");
    expect(cedzModel).toBeDefined();
    expect(cedzModel?.provider).toBe("CedzLabs Hosted");
  });

  it("handles case-insensitive and legacy aliases gracefully without crashing", () => {
    expect(resolveProvider("CedzLabs-Hosted")).toBe("cedzlabs-hosted");
    expect(resolveProvider("fcukoff")).toBe("cedzlabs-hosted");
  });
});
