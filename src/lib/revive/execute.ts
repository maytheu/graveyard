import fs from "fs";
import path from "path";
import semver from "semver";
import type { PackageManager, PlanStep } from "../types";
import { installDeps, runTests } from "../sandbox/runner";

const DEP_SECTIONS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
] as const;

const LOCK_FILES = ["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml"];

export interface ApplyResult {
  changedFiles: string[];
  testRan: boolean;
  testPassed: boolean | null;
  note?: string;
}

export interface ApplyOptions {
  /**
   * Gate a bump on the package's own suite. Only meaningful when that suite
   * passed before any change; otherwise its failure is pre-existing and the
   * generated suite carries verification instead.
   */
  verifyWithTests?: boolean;
  /** Manager used for install/test inside the fork; npm is the default. */
  packageManager?: PackageManager;
}

type PackageJson = {
  scripts?: Record<string, string>;
  engines?: Record<string, string>;
  [section: string]: unknown;
};

export function readPackageJson(dir: string): PackageJson | null {
  const file = path.join(dir, "package.json");
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as PackageJson;
  } catch {
    return null;
  }
}

export function hasRunnableTestScript(dir: string): boolean {
  const pkg = readPackageJson(dir);
  const script = pkg?.scripts?.test;
  if (!script) return false;
  return !/no test specified/i.test(script);
}

/**
 * Apply one plan step to the extracted package.
 *
 * Every mutation is backed up before it is written and restored if the
 * install or the test suite fails, so a blocked step leaves no residue.
 */
export async function applyStep(
  jobId: string,
  packageDir: string,
  step: PlanStep,
  options: ApplyOptions = {},
): Promise<ApplyResult> {
  if (step.advisory || step.risk === "high") {
    return { changedFiles: [], testRan: false, testPassed: null, note: "advisory only" };
  }

  if (step.type === "metadata") {
    return applyMetadata(packageDir);
  }

  if (step.type === "dep-upgrade" || step.type === "vuln-fix") {
    return applyDependencyBump(jobId, packageDir, step, options);
  }

  return { changedFiles: [], testRan: false, testPassed: null, note: "not executable" };
}

function applyMetadata(packageDir: string): ApplyResult {
  const pkg = readPackageJson(packageDir);
  if (!pkg) {
    return { changedFiles: [], testRan: false, testPassed: null, note: "no package.json" };
  }

  let changed = false;
  if (!pkg.engines) {
    pkg.engines = { node: ">=18" };
    changed = true;
  }
  if (!changed) {
    return { changedFiles: [], testRan: false, testPassed: null, note: "already present" };
  }

  fs.writeFileSync(path.join(packageDir, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  return { changedFiles: ["package.json"], testRan: false, testPassed: null };
}

async function applyDependencyBump(
  jobId: string,
  packageDir: string,
  step: PlanStep,
  options: ApplyOptions,
): Promise<ApplyResult> {
  const packageManager = options.packageManager ?? "npm";
  const verifyWithTests = options.verifyWithTests !== false;
  const { targetPackage, targetVersion } = step;
  if (!targetPackage || !targetVersion || !semver.valid(targetVersion)) {
    return { changedFiles: [], testRan: false, testPassed: null, note: "no fixed version published" };
  }

  const pkg = readPackageJson(packageDir);
  if (!pkg) {
    return { changedFiles: [], testRan: false, testPassed: null, note: "no package.json" };
  }

  const section = DEP_SECTIONS.find((s) => {
    const deps = pkg[s] as Record<string, string> | undefined;
    return Boolean(deps && typeof deps === "object" && targetPackage in deps);
  });
  if (!section) {
    return {
      changedFiles: [],
      testRan: false,
      testPassed: null,
      note: `${targetPackage} is not a direct dependency`,
    };
  }

  const deps = pkg[section] as Record<string, string>;
  const currentRange = deps[targetPackage];
  const currentMin = semver.minVersion(currentRange);
  if (currentMin && semver.lt(targetVersion, currentMin)) {
    return {
      changedFiles: [],
      testRan: false,
      testPassed: null,
      note: `fixed version ${targetVersion} is older than the declared range ${currentRange}`,
    };
  }

  // Back up before writing
  const backups = backupFiles(packageDir, ["package.json", ...LOCK_FILES]);

  deps[targetPackage] = `^${targetVersion}`;
  fs.writeFileSync(path.join(packageDir, "package.json"), JSON.stringify(pkg, null, 2) + "\n");

  const install = await installDeps(jobId, step.id, packageDir, packageManager);
  if (!install.ok) {
    restoreFiles(packageDir, backups);
    await installDeps(jobId, `${step.id}-rollback`, packageDir, packageManager).catch(() => undefined);
    return {
      changedFiles: [],
      testRan: true,
      testPassed: false,
      note: `install failed: ${firstLine(install.stderr) || `exit ${install.exitCode}`}`,
    };
  }

  if (!hasRunnableTestScript(packageDir)) {
    return { changedFiles: ["package.json"], testRan: false, testPassed: null };
  }

  if (!verifyWithTests) {
    return {
      changedFiles: ["package.json"],
      testRan: false,
      testPassed: null,
      note: "suite did not pass before revival; bump not gated on it",
    };
  }

  const test = await runTests(jobId, step.id, packageDir, packageManager);
  if (!test.ok) {
    restoreFiles(packageDir, backups);
    await installDeps(jobId, `${step.id}-rollback`, packageDir, packageManager).catch(() => undefined);
    return {
      changedFiles: [],
      testRan: true,
      testPassed: false,
      note: `test suite failed: ${firstLine(test.stderr) || `exit ${test.exitCode}`}`,
    };
  }

  return { changedFiles: ["package.json"], testRan: true, testPassed: true };
}

function backupFiles(dir: string, names: string[]): Map<string, string | null> {
  const backups = new Map<string, string | null>();
  for (const name of names) {
    const file = path.join(dir, name);
    backups.set(name, fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);
  }
  return backups;
}

function restoreFiles(dir: string, backups: Map<string, string | null>): void {
  for (const [name, content] of backups) {
    const file = path.join(dir, name);
    if (content === null) {
      fs.rmSync(file, { force: true });
    } else {
      fs.writeFileSync(file, content);
    }
  }
}

function firstLine(text: string): string {
  return text.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
}