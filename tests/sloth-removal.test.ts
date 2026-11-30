import { describe, it, expect } from "vitest";
import depcheck from "depcheck";
import path from "path";

describe("Sloth Removal & Dependency Audit", () => {
  it("verifies that removed bloat dependencies are no longer in package.json", async () => {
    const pkg = await import("../package.json");
    const allDeps = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
    };

    // Candidates removed in Phase 3
    const removedPackages = [
      "@radix-ui/react-toast",
      "@vercel/sandbox",
      "ai-legacy",
      "html2canvas",
      "multer",
      "@types/multer",
      "@scalar/nextjs-api-reference",
      "@lobehub/icons",
    ];

    removedPackages.forEach((pkgName) => {
      expect(allDeps).not.toHaveProperty(pkgName);
    });
  });

  it("runs depcheck and verifies that only whitelisted runtime/build tools remain unimported directly", async () => {
    const rootDir = path.resolve(__dirname, "..");
    const allowedUnused = new Set([
      // Build & styling tools
      "postcss",
      "autoprefixer",
      "depcheck",
      // Explicitly preserved by product guidelines
      "date-fns",
      "pdfjs-dist",
      // Dynamic AI model providers & schema handlers
      "@ai-sdk/anthropic",
      "@ai-sdk/huggingface",
      "@ai-sdk/openai-compatible",
      "@ai-sdk/ui-utils",
      "@hookform/resolvers",
      "rehype-highlight",
      "rehype-raw",
    ]);

    const results = await depcheck(rootDir, {
      ignoreDirs: [".next", "node_modules", "dist", "build", "public", ".git"],
    });

    const unwhitelistedUnused = [
      ...results.dependencies,
      ...results.devDependencies,
    ].filter((pkg) => !allowedUnused.has(pkg));

    expect(unwhitelistedUnused).toEqual([]);
  });
});
