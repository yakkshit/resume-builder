import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

/**
 * LOCKFILE SYNCHRONIZATION TEST
 *
 * Verifies that bun.lock is always synchronized with package.json to prevent
 * frozen-lockfile errors during Vercel CI/CD builds.
 */
describe("Lockfile & Vercel Build Synchronization", () => {
  const rootDir = process.cwd();
  const pkgPath = path.join(rootDir, "package.json");
  const lockPath = path.join(rootDir, "bun.lock");

  it("should have both package.json and bun.lock present", () => {
    expect(fs.existsSync(pkgPath), "package.json must exist").toBe(true);
    expect(fs.existsSync(lockPath), "bun.lock must exist").toBe(true);

    const lockStats = fs.statSync(lockPath);
    expect(lockStats.size).toBeGreaterThan(1000);
  });

  it("should define a valid Bun packageManager in package.json for Vercel", () => {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
    expect(pkg.packageManager).toBeDefined();
    expect(pkg.packageManager).toMatch(/^bun@\d+\.\d+\.\d+/);
  });

  it("should contain all dependencies from package.json inside bun.lock", () => {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
    const lockContent = fs.readFileSync(lockPath, "utf-8");

    const missingDependencies: string[] = [];

    const allDeps = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
    };

    for (const [depName] of Object.entries(allDeps)) {
      const escaped = depName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const depRegex = new RegExp(`"${escaped}"\\s*:`, "m");
      const isPresent = depRegex.test(lockContent) || lockContent.includes(`"${depName}"`);

      if (!isPresent) {
        missingDependencies.push(depName);
      }
    }

    if (missingDependencies.length > 0) {
      throw new Error(
        `bun.lock is outdated! Missing specifiers for: ${missingDependencies.join(", ")}.\n` +
        `Fix this before pushing by running:\n  bun install`
      );
    }

    expect(missingDependencies).toHaveLength(0);
  });

  it("should specifically contain critical dependencies in bun.lock", () => {
    const lockContent = fs.readFileSync(lockPath, "utf-8");
    expect(lockContent).toContain("framer-motion");
    expect(lockContent).toContain("lucide-react");
    expect(lockContent).toContain("postgres");
  });
});
