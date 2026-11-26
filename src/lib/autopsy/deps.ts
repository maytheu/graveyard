import path from "path";
import fs from "fs";
import { queryAdvisories, highestSeverity } from "../registry/osv";
import type { DependencyInventory, Advisory } from "../types";

export interface DepScanResult {
  inventory: DependencyInventory;
  advisories: Advisory[];
  deprecatedDepNames: string[];
}

/**
 * Scan direct dependencies for advisories and deprecated status.
 * Uses OSV batch query. Packument provided for deprecation checks.
 */
export async function scanDependencies(
  packageDir: string,
  packumentVersions?: Record<string, { deprecated?: string }>,
): Promise<DepScanResult> {
  const pkgJsonPath = path.join(packageDir, "package.json");
  if (!fs.existsSync(pkgJsonPath)) {
    return {
      inventory: { total: 0, deprecated: 0, advisoryCount: 0, highestSeverity: null },
      advisories: [],
      deprecatedDepNames: [],
    };
  }

  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as Record<string, unknown>;
  const deps = {
    ...(typeof pkg.dependencies === "object" && pkg.dependencies ? pkg.dependencies as Record<string, string> : {}),
  };

  const depEntries = Object.entries(deps);
  const total = depEntries.length;

  if (total === 0) {
    return {
      inventory: { total: 0, deprecated: 0, advisoryCount: 0, highestSeverity: null },
      advisories: [],
      deprecatedDepNames: [],
    };
  }

  // Query OSV for all deps
  const queries = depEntries.map(([name, version]) => ({
    name,
    version: version.replace(/^[\^~>=<]/, ""),
  }));

  const advisoryMap = await queryAdvisories(queries);

  // Check deprecation
  const deprecatedDepNames: string[] = [];
  if (packumentVersions) {
    for (const [name] of depEntries) {
      if (packumentVersions[name]?.deprecated) {
        deprecatedDepNames.push(name);
      }
    }
  }

  const allAdvisories: Advisory[] = [];
  for (const [, advisories] of advisoryMap) {
    allAdvisories.push(...advisories);
  }

  return {
    inventory: {
      total,
      deprecated: deprecatedDepNames.length,
      advisoryCount: allAdvisories.length,
      highestSeverity: highestSeverity(allAdvisories),
    },
    advisories: allAdvisories,
    deprecatedDepNames,
  };
}

export function checkHasTests(packageDir: string): {
  hasTestScript: boolean;
  hasTestFiles: boolean;
} {
  const pkgJsonPath = path.join(packageDir, "package.json");
  let hasTestScript = false;
  let hasTestFiles = false;

  if (fs.existsSync(pkgJsonPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as Record<string, unknown>;
      const scripts = pkg.scripts as Record<string, string> | undefined;
      if (scripts?.test && scripts.test !== "echo \"Error: no test specified\" && exit 1") {
        hasTestScript = true;
      }
    } catch {
      // ignore
    }
  }

  // Look for test files
  const testPatterns = [/\.test\.[jt]s$/, /\.spec\.[jt]s$/, /^test\.[jt]s$/];
  const testDirs = ["test", "tests", "__tests__", "spec"];

  function walkForTests(dir: string, depth = 0): void {
    if (hasTestFiles || depth > 4) return;
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name === "node_modules") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (testDirs.includes(entry.name) || depth < 2) {
            walkForTests(full, depth + 1);
          }
        } else if (entry.isFile()) {
          if (testPatterns.some((p) => p.test(entry.name))) {
            hasTestFiles = true;
            return;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  walkForTests(packageDir);

  return { hasTestScript, hasTestFiles };
}
