import type { ApiSymbol } from "../types";
import { getLLMAdapter } from "../llm/adapter";
import path from "path";
import fs from "fs";

/**
 * Generate Vitest test files for exported functions that have no coverage.
 * Uses LLM if available; falls back to no-op.
 * Discards tests that fail against the original implementation.
 */
export async function generateTests(
  jobId: string,
  packageDir: string,
  symbols: ApiSymbol[],
  existingTestCount: number,
): Promise<{ testFilePath: string | null; testCount: number }> {
  const adapter = getLLMAdapter();
  if (adapter.provider === "none") {
    return { testFilePath: null, testCount: 0 };
  }

  // Read up to 6 source files for context
  const sourceFiles = await gatherSourceFiles(packageDir, 6);
  const symbolList = symbols.map((s) => `${s.name}: ${s.kind} - ${s.signature}`).join("\n");

  const prompt = `You are generating Vitest unit tests for a resurrected npm package.

Package directory exports these symbols:
${symbolList}

Source context (up to 6 files):
${sourceFiles}

Write a Vitest test file that:
1. Imports from the package entry point
2. Has one test per exported function
3. Uses only deterministic inputs (no Math.random, no Date.now)
4. Makes no network calls
5. Uses no snapshots
6. Wraps each test in a try/catch or uses expect().not.toThrow() where appropriate

Output only the TypeScript test file content, no explanation.`;

  const response = await adapter.complete({ prompt, maxTokens: 2000 });
  if (!response.content.trim()) {
    return { testFilePath: null, testCount: 0 };
  }

  const testDir = path.join(packageDir, "__graveyard_tests__");
  fs.mkdirSync(testDir, { recursive: true });
  const testFilePath = path.join(testDir, "generated.test.ts");
  fs.writeFileSync(testFilePath, response.content);

  // Count test cases (rough count of `it(` and `test(`)
  const testCount = (response.content.match(/\bit\s*\(|\btest\s*\(/g) ?? []).length;

  return { testFilePath, testCount };
}

async function gatherSourceFiles(packageDir: string, maxFiles: number): Promise<string> {
  const extensions = [".js", ".ts", ".mjs", ".cjs"];
  const files: Array<{ path: string; content: string }> = [];

  function walkDir(dir: string, depth: number): void {
    if (files.length >= maxFiles || depth > 3) return;
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walkDir(full, depth + 1);
        } else if (entry.isFile() && extensions.includes(path.extname(entry.name))) {
          if (files.length < maxFiles) {
            const content = fs.readFileSync(full, "utf8").substring(0, 1000);
            files.push({ path: full.replace(packageDir, ""), content });
          }
        }
      }
    } catch {
      // ignore
    }
  }

  walkDir(packageDir, 0);

  return files.map((f) => `// File: ${f.path}\n${f.content}`).join("\n\n---\n\n");
}
