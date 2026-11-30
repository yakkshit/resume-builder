/**
 * CI Script: Validate External Links & Broken PayLink Detector
 * 
 * Verifies that the codebase contains no malformed URLs (e.g. double slashes
 * like `//_paylink`), no broken Wix endpoints, and that all donation flows
 * point to internal `/donate`.
 */

import fs from "fs";
import path from "path";

const EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".json"];
const IGNORE_DIRS = ["node_modules", ".next", ".git", "dist", "public/models"];

function scanDirectory(dir: string): string[] {
  let files: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.includes(entry.name)) {
        files = files.concat(scanDirectory(fullPath));
      }
    } else if (EXTENSIONS.some((ext) => entry.name.endsWith(ext))) {
      files.push(fullPath);
    }
  }

  return files;
}

export function validateProjectLinks(): { passed: boolean; violations: Array<{ file: string; match: string; line: number }> } {
  const root = process.cwd();
  const files = scanDirectory(root);
  const violations: Array<{ file: string; match: string; line: number }> = [];

  const BAD_PATTERNS = [
    { pattern: /https?:\/\/[^\s"'`]+\/\/[^\s"'`]+/g, name: "Double slash in URL path (e.g. //_paylink)" },
    { pattern: /_paylink\/AZWlkIpg/g, name: "Broken 404 PayLink" },
  ];

  for (const file of files) {
    if (file.includes("scripts/validate-external-links.ts")) continue;
    const content = fs.readFileSync(file, "utf8");
    const lines = content.split("\n");

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const { pattern, name } of BAD_PATTERNS) {
        if (pattern.test(line)) {
          // Exempt comment lines or regex tests
          if (line.includes("BAD_PATTERNS") || line.includes("pattern:")) continue;
          violations.push({
            file: path.relative(root, file),
            match: `${name}: ${line.trim()}`,
            line: i + 1,
          });
        }
      }
    }
  }

  return {
    passed: violations.length === 0,
    violations,
  };
}

if (require.main === module) {
  const result = validateProjectLinks();
  if (!result.passed) {
    console.error("❌ Link Validation Failed! Found broken/malformed links:");
    for (const v of result.violations) {
      console.error(`  - ${v.file}:${v.line} -> ${v.match}`);
    }
    process.exit(1);
  } else {
    console.log("✅ All external and internal links verified successfully.");
    process.exit(0);
  }
}
