import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { checkAndConsumeQuota } from "@/lib/firebase/mcp-storage";

describe("Product Simplification & Unlimited MCP Requests", () => {
  it("removes Token Wallet, promo codes, and in-product donations from WalletAndPlansTab", () => {
    const content = fs.readFileSync(
      path.join(process.cwd(), "components/profile/wallet-and-plans-tab.tsx"),
      "utf8"
    );
    expect(content).not.toContain("Personal Token Wallet");
    expect(content).not.toContain("Redeem Code");
    expect(content).not.toContain("Load Tokens via Promo Code");
    expect(content).not.toContain("Donate €");
    expect(content).toContain("Unlimited MCP requests");
  });

  it("redirects /payandwallet to /profile?tab=usage", () => {
    const content = fs.readFileSync(
      path.join(process.cwd(), "app/payandwallet/page.tsx"),
      "utf8"
    );
    expect(content).toContain('redirect("/profile?tab=usage")');
  });

  it("removes unfinished sidebar items and 100/day limit badge", () => {
    const content = fs.readFileSync(
      path.join(process.cwd(), "components/chat/sidebar.tsx"),
      "utf8"
    );
    expect(content).not.toContain("In-App Web Browser");
    expect(content).not.toContain("New Project");
    expect(content).not.toContain("100/day");
    expect(content).toContain("Unlimited");
  });

  it("allows unlimited MCP requests in checkAndConsumeQuota", async () => {
    const userId = `unlimited-mcp-test-${Date.now()}`;
    const res1 = await checkAndConsumeQuota(userId, 500);
    expect(res1.allowed).toBe(true);
    const res2 = await checkAndConsumeQuota(userId, 5000);
    expect(res2.allowed).toBe(true);
    expect(res2.used).toBe(5500);
  });

  it("disables Next.js devIndicators overlay in next.config.mjs", () => {
    const content = fs.readFileSync(
      path.join(process.cwd(), "next.config.mjs"),
      "utf8"
    );
    expect(content).toContain("devIndicators: false");
  });
});
