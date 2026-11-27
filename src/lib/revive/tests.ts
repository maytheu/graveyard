import fs from "fs";
import path from "path";
import type { ApiSymbol, PackageManager } from "../types";
import { installDevDependency, runNodeEntry } from "../sandbox/runner";
import { generateTests, type GeneratedSuite } from "../verify/testgen";
import type { ApplyResult } from "./execute";
import { readPackageJson } from "./execute";

const VITEST_SPEC = "vitest@^3";
const VITEST_ENTRY = path.join("node_modules", "vitest", "vitest.mjs");
const VITEST_CONFIG = path.join("__graveyard_tests__", "vitest.config.mjs");
const GENERATED_DIR = "__graveyard_tests__";

// Vitest only looks at tests/** and src/** by default, so the generated suite
// needs its own config to be collected.
const VITEST_CONFIG_SOURCE = `import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export default {
  root: path.resolve(here, ".."),
  test: {
    include: ["${GENERATED_DIR}/**/*.test.ts"],
    environment: "node",
  },
};
`;

export interface TestGenResult extends ApplyResult {
  suite: GeneratedSuite;
}

/**
 * Add a generated test suite to the fork and prove it runs.
 *
 * This is what lets a package with no usable test setup earn a verdict: the
 * suite is executed, and a failing suite is rolled back rather than reported
 * as work done.
 */
export async function applyTestGen(
  jobId: string,
  packageDir: string,
  stepId: string,
  symbols: ApiSymbol[],
  mainRel: string,
  packageManager: PackageManager = "npm",
): Promise<TestGenResult> {
  const pkg = readPackageJson(packageDir);
  if (!pkg) {
    return {
      changedFiles: [],
      testRan: false,
      testPassed: null,
      note: "no package.json",
      suite: { testFilePath: null, testCount: 0, source: "none" },
    };
  }

  const originalPkg = fs.readFileSync(path.join(packageDir, "package.json"), "utf8");

  const suite = await generateTests(jobId, packageDir, symbols, mainRel);
  if (!suite.testFilePath || suite.testCount === 0) {
    return {
      changedFiles: [],
      testRan: false,
      testPassed: null,
      note: "test generation produced nothing",
      suite,
    };
  }

  let installOk = true;
  if (!fs.existsSync(path.join(packageDir, VITEST_ENTRY))) {
    const install = await installDevDependency(
      jobId,
      stepId,
      packageDir,
      packageManager,
      VITEST_SPEC,
    );
    installOk = install.ok;
  }
  if (!installOk) {
    fs.rmSync(path.dirname(suite.testFilePath), { recursive: true, force: true });
    fs.writeFileSync(path.join(packageDir, "package.json"), originalPkg);
    return {
      changedFiles: [],
      testRan: false,
      testPassed: null,
      note: "could not install a test runner",
      suite,
    };
  }

  // Give the fork a working test command
  const freshPkg = readPackageJson(packageDir);
  const script = freshPkg?.scripts?.test;
  const needsScript = !script || /no test specified/i.test(script);
  if (freshPkg && needsScript) {
    freshPkg.scripts = { ...(freshPkg.scripts ?? {}), test: "vitest run" };
    fs.writeFileSync(
      path.join(packageDir, "package.json"),
      JSON.stringify(freshPkg, null, 2) + "\n",
    );
  }

  fs.writeFileSync(path.join(packageDir, VITEST_CONFIG), VITEST_CONFIG_SOURCE);

  let run;
  try {
    run = await runNodeEntry(jobId, stepId, packageDir, VITEST_ENTRY, [
      "run",
      "--config",
      VITEST_CONFIG.split(path.sep).join("/"),
      "--reporter=dot",
    ]);
  } catch (err) {
    // A timed-out or unspawnable runner must not leave an unverified suite in
    // the fork: restore package.json and remove the generated files.
    fs.rmSync(path.dirname(suite.testFilePath), { recursive: true, force: true });
    fs.writeFileSync(path.join(packageDir, "package.json"), originalPkg);
    throw err;
  }

  if (!run.ok) {
    fs.rmSync(path.dirname(suite.testFilePath), { recursive: true, force: true });
    fs.writeFileSync(path.join(packageDir, "package.json"), originalPkg);
    return {
      changedFiles: [],
      testRan: true,
      testPassed: false,
      note: "generated suite failed and was discarded",
      suite,
    };
  }

  return {
    changedFiles: [
      `${GENERATED_DIR}/generated.test.ts`,
      `${GENERATED_DIR}/vitest.config.mjs`,
      ...(needsScript ? ["package.json"] : []),
    ],
    testRan: true,
    testPassed: true,
    suite,
  };
}

/**
 * Resolve the entry module relative to package.json (`main`, default index.js).
 */
export function resolveMainRelative(packageDir: string): string {
  const pkg = readPackageJson(packageDir) as { main?: string } | null;
  const main = typeof pkg?.main === "string" ? pkg.main : "index.js";
  return main.replace(/^\.\//, "");
}