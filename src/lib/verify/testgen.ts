import type { ApiSymbol } from "../types";
import { getLLMAdapter } from "../llm/adapter";
import path from "path";
import fs from "fs";

export interface GeneratedSuite {
  testFilePath: string | null;
  testCount: number;
  source: "llm" | "template" | "none";
}

/**
 * Generate a Vitest suite for the package entry point.
 *
 * The LLM is asked first when a provider is configured. Without one, a
 * deterministic template is used: it proves the entry point loads under a
 * modern toolchain and that each exported symbol is present. That is modest,
 * but it is a real test of the fork rather than a claim of coverage.
 */
export async function generateTests(
  jobId: string,
  packageDir: string,
  symbols: ApiSymbol[],
  mainRel: string,
): Promise<GeneratedSuite> {
  let content = "";
  let source: GeneratedSuite["source"] = "none";

  const adapter = getLLMAdapter();
  if (adapter.provider !== "none") {
    try {
      const llmContent = await generateWithLlm(adapter, packageDir, symbols, mainRel);
      if (llmContent.trim()) {
        content = llmContent.trim() + "\n";
        source = "llm";
      }
    } catch {
      // fall through to template
    }
  }

  if (!content) {
    content = buildTemplateTests(symbols, mainRel);
    source = "template";
  }

  if (!content) return { testFilePath: null, testCount: 0, source: "none" };

  const testDir = path.join(packageDir, "__graveyard_tests__");
  fs.mkdirSync(testDir, { recursive: true });
  const testFilePath = path.join(testDir, "generated.test.ts");
  fs.writeFileSync(testFilePath, content);

  const testCount = (content.match(/\bit\s*\(|\btest\s*\(/g) ?? []).length;
  return { testFilePath, testCount, source };
}

async function generateWithLlm(
  adapter: ReturnType<typeof getLLMAdapter>,
  packageDir: string,
  symbols: ApiSymbol[],
  mainRel: string,
): Promise<string> {
  const sourceFiles = await gatherSourceFiles(packageDir, 6);
  const symbolList = symbols.map((s) => `${s.name}: ${s.kind} - ${s.signature}`).join("\n");

  const prompt = `You are generating a Vitest suite for a resurrected npm package.

The entry module is ./${mainRel} (relative to the test file, which lives in __graveyard_tests__/).
Exports:
${symbolList || "(catalogue unavailable — test that the entry point loads)"}

Source context:
${sourceFiles}

Rules:
1. Import from "../${mainRel}".
2. One test per exported function, deterministic inputs only.
3. No network, no snapshots, no fake timers.
4. Output only TypeScript test file content.`;

  const response = await adapter.complete({ prompt, maxTokens: 2000 });
  return response.content;
}

/**
 * Deterministic fallback suite.
 */
export function buildTemplateTests(symbols: ApiSymbol[], mainRel: string): string {
  const importPath = `../${mainRel.replace(/^\.\//, "")}`;
  const lines: string[] = [
    'import { describe, expect, it } from "vitest";',
    `import entry, * as namespace from "${importPath}";`,
    "",
    'describe("resurrected entry point", () => {',
    '  it("loads under a modern module resolver", () => {',
    "    expect(entry).toBeDefined();",
    "  });",
    '  it("exposes a callable or object at the default export", () => {',
    '    expect(["function", "object"]).toContain(typeof entry);',
    "  });",
  ];

  const testable = symbols
    .filter((s) => s.name && s.name !== "default")
    .slice(0, 20);

  if (testable.length > 0) {
    lines.push('  it("keeps every documented export", () => {');
    lines.push("    const names = [");
    for (const symbol of testable) lines.push(`      ${JSON.stringify(symbol.name)},`);
    lines.push("    ];");
    lines.push("    for (const name of names) {");
    lines.push("      const value = (namespace as Record<string, unknown>)[name];");
    lines.push("      expect(value, `missing export: ${name}`).toBeDefined();");
    lines.push("    }");
    lines.push("  });");
  }

  lines.push("});", "");
  return lines.join("\n");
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