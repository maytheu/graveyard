import { createHash } from "crypto";
import path from "path";
import fs from "fs";
import type { ApiSymbol } from "../types";

/**
 * Extract exported API surface from a package directory.
 * Uses ts-morph for TypeScript/JavaScript files.
 * Returns sorted symbols and their SHA-256 hash.
 */
export async function extractApiSurface(packageDir: string): Promise<{
  symbols: ApiSymbol[];
  hash: string;
}> {
  // Find entry point from package.json
  const pkgJsonPath = path.join(packageDir, "package.json");
  let entryPoints: string[] = [];

  if (fs.existsSync(pkgJsonPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as Record<string, unknown>;
      const main = typeof pkg.main === "string" ? pkg.main : "index.js";
      const types = typeof pkg.types === "string" ? pkg.types : typeof pkg.typings === "string" ? pkg.typings : undefined;
      const exportsField = pkg.exports;

      if (types) entryPoints.push(path.resolve(packageDir, types));
      if (typeof exportsField === "string") {
        entryPoints.push(path.resolve(packageDir, exportsField));
      } else if (exportsField && typeof exportsField === "object") {
        // Flatten exports map
        const flattenExports = (obj: unknown): void => {
          if (typeof obj === "string") {
            entryPoints.push(path.resolve(packageDir, obj));
          } else if (obj && typeof obj === "object") {
            for (const val of Object.values(obj)) {
              flattenExports(val);
            }
          }
        };
        flattenExports(exportsField);
      }
      entryPoints.push(path.resolve(packageDir, main));
    } catch {
      // Fall through to default
    }
  }

  // Fallback to index.js / index.ts
  if (entryPoints.length === 0) {
    for (const name of ["index.ts", "index.d.ts", "index.js"]) {
      const p = path.join(packageDir, name);
      if (fs.existsSync(p)) {
        entryPoints.push(p);
        break;
      }
    }
  }

  // Filter to existing files
  entryPoints = [...new Set(entryPoints)].filter((p) => fs.existsSync(p));

  const symbols: ApiSymbol[] = [];

  for (const entryPoint of entryPoints) {
    const ext = path.extname(entryPoint);
    if ([".ts", ".d.ts", ".mts", ".cts"].includes(ext)) {
      const tsSymbols = await extractTsSymbols(entryPoint, packageDir);
      symbols.push(...tsSymbols);
    } else if ([".js", ".mjs", ".cjs"].includes(ext)) {
      const jsSymbols = extractJsSymbols(entryPoint);
      symbols.push(...jsSymbols);
    }
  }

  // Deduplicate and sort
  const seen = new Set<string>();
  const unique = symbols
    .filter((s) => {
      const key = `${s.name}|${s.kind}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => {
      const aKey = `${a.name}|${a.kind}|${a.signature}`;
      const bKey = `${b.name}|${b.kind}|${b.signature}`;
      return aKey.localeCompare(bKey);
    });

  const hashInput = unique.map((s) => `${s.name}|${s.kind}|${s.signature}`).join("\n");
  const hash = createHash("sha256").update(hashInput).digest("hex");

  return { symbols: unique, hash };
}

async function extractTsSymbols(
  filePath: string,
  packageDir: string,
): Promise<ApiSymbol[]> {
  try {
    const { Project } = await import("ts-morph");
    const project = new Project({
      skipAddingFilesFromTsConfig: true,
      compilerOptions: {
        allowJs: true,
        declaration: true,
      },
    });
    project.addSourceFileAtPath(filePath);
    const sourceFile = project.getSourceFileOrThrow(filePath);
    const symbols: ApiSymbol[] = [];

    for (const [name, declarations] of sourceFile.getExportedDeclarations()) {
      for (const decl of declarations) {
        const kindName = decl.getKindName();
        const signature = decl.getText().split("\n")[0].substring(0, 200);
        symbols.push({ name, kind: kindName, signature });
      }
    }
    return symbols;
  } catch {
    return [];
  }
}

function extractJsSymbols(filePath: string): ApiSymbol[] {
  try {
    const content = fs.readFileSync(filePath, "utf8");
    const symbols: ApiSymbol[] = [];

    // module.exports.X = or exports.X =
    const moduleExportsRe = /(?:module\.exports|exports)\.(\w+)\s*=/g;
    let m: RegExpExecArray | null;
    while ((m = moduleExportsRe.exec(content)) !== null) {
      symbols.push({ name: m[1], kind: "export", signature: m[0].substring(0, 100) });
    }

    // module.exports = { X, Y }
    const destructureRe = /module\.exports\s*=\s*\{([^}]+)\}/;
    const dm = destructureRe.exec(content);
    if (dm) {
      const names = dm[1].split(",").map((s) => s.trim().split(":")[0].trim());
      for (const n of names) {
        if (n && /^\w+$/.test(n)) {
          symbols.push({ name: n, kind: "export", signature: n });
        }
      }
    }

    return symbols;
  } catch {
    return [];
  }
}

export function diffApiSurface(
  before: ApiSymbol[],
  after: ApiSymbol[],
): { removed: ApiSymbol[]; added: ApiSymbol[]; changed: ApiSymbol[] } {
  const beforeMap = new Map(before.map((s) => [`${s.name}|${s.kind}`, s]));
  const afterMap = new Map(after.map((s) => [`${s.name}|${s.kind}`, s]));

  const removed = before.filter((s) => !afterMap.has(`${s.name}|${s.kind}`));
  const added = after.filter((s) => !beforeMap.has(`${s.name}|${s.kind}`));
  const changed = after.filter((s) => {
    const key = `${s.name}|${s.kind}`;
    const prev = beforeMap.get(key);
    return prev && prev.signature !== s.signature;
  });

  return { removed, added, changed };
}
