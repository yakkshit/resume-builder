import { describe, it, expect } from "vitest";
import { sanitizeHandle, validateHandle, RESERVED_HANDLES } from "@/lib/handle-validation";

describe("Handle Validation and Reserved Blocklist (P1)", () => {
  it("converts spaces to underscores, strips illegal symbols, and lowercases text", () => {
    expect(sanitizeHandle(" venkata sai yakk ")).toBe("venkata_sai_yakk");
    expect(sanitizeHandle("John Doe #1!")).toBe("john_doe_1");
    expect(sanitizeHandle("UPPERCASE_HANDLE")).toBe("uppercase_handle");
  });

  it("truncates handles exceeding 20 characters", () => {
    const longInput = "a".repeat(30);
    const sanitized = sanitizeHandle(longInput);
    expect(sanitized.length).toBe(20);
    expect(sanitized).toBe("a".repeat(20));
  });

  it("rejects handles shorter than 3 characters", () => {
    const res = validateHandle("ab");
    expect(res.valid).toBe(false);
    expect(res.error).toContain("at least 3 characters");
  });

  it("accepts valid handles between 3 and 20 characters", () => {
    const res = validateHandle("venkata_sai");
    expect(res.valid).toBe(true);
    expect(res.sanitized).toBe("venkata_sai");
  });

  it("rejects all reserved blocklist handles", () => {
    for (const reserved of Array.from(RESERVED_HANDLES)) {
      const res = validateHandle(reserved);
      expect(res.valid).toBe(false);
      expect(res.error).toContain("reserved handle");
    }
  });

  it("handles empty or whitespace-only strings gracefully", () => {
    const res = validateHandle("   ");
    expect(res.valid).toBe(false);
    expect(res.error).toContain("cannot be empty");
  });
});
