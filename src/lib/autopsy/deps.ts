import path from "path";
import fs from "fs";
import { queryAdvisories, highestSeverity } from "../registry/osv";
import { fetchDeprecationMap } from "../registry/npm";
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

  // Check deprecation — use the supplied map, else ask the registry directly
  const deprecationMap =
    packumentVersions ?? (await fetchDeprecationMap(depEntries.map(([name]) => name)));
  const deprecatedDepNames: string[] = [];
  for (const [name] of depEntries) {
    if (deprecationMap[name]?.deprecated) {
      deprecatedDepNames.push(name);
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
  return {
    hasTestScript: hasTestScript(packageDir),
    hasTestFiles: findTestFiles(packageDir).length > 0,
  };
}

/** Count test files actually shipped, ignoring node_modules. */
export function countTestFiles(packageDir: string): number {
  return findTestFiles(packageDir).length;
}

function hasTestScript(packageDir: string): boolean {
  const pkgJsonPath = path.join(packageDir, "package.json");
  if (!fs.existsSync(pkgJsonPath)) return false;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as Record<string, unknown>;
    const scripts = pkg.scripts as Record<string, string> | undefined;
    return Boolean(scripts?.test && scripts.test !== "echo \"Error: no test specified\" && exit 1");
  } catch {
    return false;
  }
}

const TEST_PATTERNS = [/\.test\.[jt]s$/, /\.spec\.[jt]s$/, /^test\.[jt]s$/];
const TEST_DIRS = ["test", "tests", "__tests__", "spec"];
const CODE_FILE = /\.(js|ts|mjs|cjs)$/i;

function findTestFiles(packageDir: string): string[] {
  const found: string[] = [];

  function walk(dir: string, depth: number, insideTestDir: boolean): void {
    if (depth > 4) return;
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name === "node_modules") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          const isTestDir = TEST_DIRS.includes(entry.name);
          if (isTestDir || insideTestDir || depth < 2) {
            walk(full, depth + 1, insideTestDir || isTestDir);
          }
        } else if (entry.isFile()) {
          // Everything code-shaped inside a test directory counts, including
          // runners like tap/nodeunit that do not use *.test naming.
          const matchesName = TEST_PATTERNS.some((p) => p.test(entry.name));
          if (matchesName || (insideTestDir && CODE_FILE.test(entry.name))) {
            found.push(full);
          }
        }
      }
    } catch {
      // ignore
    }
  }

  walk(packageDir, 0, false);
  return found;
}
