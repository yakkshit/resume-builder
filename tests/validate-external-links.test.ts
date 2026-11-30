import { describe, it, expect } from "vitest";
import { validateProjectLinks } from "@/scripts/validate-external-links";

describe("Validate External Links & Broken PayLink CI Guard (P2)", () => {
  it("verifies zero broken PayLinks or malformed double-slash URLs exist in the codebase", () => {
    const result = validateProjectLinks();
    if (!result.passed) {
      console.error("Violations:", result.violations);
    }
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });
});
