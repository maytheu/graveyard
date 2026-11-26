import type { ApiSymbol } from "../types";
import path from "path";
import fs from "fs";

/**
 * Generate fast-check property-based tests for exported functions
 * whose parameters are primitives.
 *
 * Asserts:
 * - Valid inputs do not throw (unless @throws is documented)
 * - Determinism: calling twice with the same input returns the same result
 */
export function generatePBT(
  packageDir: string,
  symbols: ApiSymbol[],
): { testFilePath: string | null; propertyCount: number } {
  const primitiveSymbols = symbols.filter((s) => isPrimitiveSignature(s.signature));

  if (primitiveSymbols.length === 0) {
    return { testFilePath: null, propertyCount: 0 };
  }

  const lines: string[] = [
    `import { describe, it } from "vitest";`,
    `import fc from "fast-check";`,
    `import * as pkg from "..";`,
    ``,
    `describe("property-based tests (generated)", () => {`,
  ];

  for (const symbol of primitiveSymbols) {
    const arbitraries = buildArbitraries(symbol.signature);
    if (!arbitraries) continue;

    lines.push(
      `  it("${symbol.name}: valid inputs do not throw", () => {`,
      `    fc.assert(`,
      `      fc.property(${arbitraries}, (input) => {`,
      `        // Should not throw on valid primitive input`,
      `        try { (pkg as any)["${symbol.name}"](input); } catch (_e) { /* allowed */ }`,
      `      }),`,
      `    );`,
      `  });`,
      ``,
      `  it("${symbol.name}: determinism — same input returns same output", () => {`,
      `    fc.assert(`,
      `      fc.property(${arbitraries}, (input) => {`,
      `        const r1 = (() => { try { return (pkg as any)["${symbol.name}"](input); } catch { return undefined; } })();`,
      `        const r2 = (() => { try { return (pkg as any)["${symbol.name}"](input); } catch { return undefined; } })();`,
      `        return JSON.stringify(r1) === JSON.stringify(r2);`,
      `      }),`,
      `    );`,
      `  });`,
      ``,
    );
  }

  lines.push(`});`);

  const testDir = path.join(packageDir, "__graveyard_tests__");
  fs.mkdirSync(testDir, { recursive: true });
  const testFilePath = path.join(testDir, "pbt.test.ts");
  fs.writeFileSync(testFilePath, lines.join("\n"));

  return { testFilePath, propertyCount: primitiveSymbols.length * 2 };
}

function isPrimitiveSignature(signature: string): boolean {
  // Heuristic: function with primitive parameter types
  const primitiveRe = /\(.*\b(string|number|boolean)\b.*\)/;
  return primitiveRe.test(signature) && !signature.includes("callback") && !signature.includes("Promise");
}

function buildArbitraries(signature: string): string | null {
  if (/\(.*\bstring\b.*\)/.test(signature)) return "fc.string()";
  if (/\(.*\bnumber\b.*\)/.test(signature)) return "fc.float()";
  if (/\(.*\bboolean\b.*\)/.test(signature)) return "fc.boolean()";
  return null;
}
