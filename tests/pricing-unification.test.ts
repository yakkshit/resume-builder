import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Pricing Table Unification (P1)", () => {
  const landingFile = fs.readFileSync(path.join(process.cwd(), "app/page.tsx"), "utf8");
  const priceFile = fs.readFileSync(path.join(process.cwd(), "app/price/page.tsx"), "utf8");
  const walletFile = fs.readFileSync(path.join(process.cwd(), "components/profile/wallet-and-plans-tab.tsx"), "utf8");

  it("ensures all pricing surfaces reflect Pro Builder ($19) and Power Agent ($49)", () => {
    // Landing
    expect(landingFile).toContain("Pro Builder");
    expect(landingFile).toContain("$19");
    expect(landingFile).toContain("Power Agent");
    expect(landingFile).toContain("$49");

    // Price Page
    expect(priceFile).toContain("Pro Builder");
    expect(priceFile).toContain("19");
    expect(priceFile).toContain("Power Agent");
    expect(priceFile).toContain("$49");

    // Wallet and Plans tab
    expect(walletFile).toContain("Pro Builder");
    expect(walletFile).toContain("$19");
    expect(walletFile).toContain("Power Agent");
    expect(walletFile).toContain("$49");
  });

  it("verifies contradictory $12 Pro Engineer plan has been completely removed", () => {
    expect(walletFile).not.toContain("Pro Engineer");
    expect(walletFile).not.toContain("$12");
    expect(landingFile).not.toContain("Pro Engineer");
    expect(priceFile).not.toContain("Pro Engineer");
  });
});
