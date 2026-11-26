import fs from "fs";
import path from "path";

export type SandboxMode = "subprocess" | "container";

export interface SandboxPolicy {
  mode: SandboxMode;
  jobWorkspace: string;
  disallowedPatterns: RegExp[];
  maxWallClockMs: number;
  maxSandboxExecutions: number;
}

const DANGEROUS_PATTERNS = [
  /child_process/,
  /process\.binding/,
  /binding\.gyp/,
];

export function getSandboxMode(): SandboxMode {
  return (process.env.SANDBOX_MODE as SandboxMode) ?? "subprocess";
}

export function buildPolicy(jobId: string): SandboxPolicy {
  return {
    mode: getSandboxMode(),
    jobWorkspace: path.join(process.cwd(), "work", jobId),
    disallowedPatterns: DANGEROUS_PATTERNS,
    maxWallClockMs: parseInt(process.env.WALL_CLOCK_MS ?? "480000", 10),
    maxSandboxExecutions: 25,
  };
}

/**
 * Scan extracted package for dangerous patterns in install hooks.
 * Returns list of violations found.
 */
export function preScanPackage(packageDir: string): string[] {
  const violations: string[] = [];
  const checkFiles = ["package.json"];

  for (const file of checkFiles) {
    const filePath = path.join(packageDir, file);
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, "utf8");
    for (const pattern of DANGEROUS_PATTERNS) {
      if (pattern.test(content)) {
        violations.push(`${file}: ${pattern.source}`);
      }
    }
  }

  // Check for binding.gyp
  if (fs.existsSync(path.join(packageDir, "binding.gyp"))) {
    violations.push("binding.gyp: native build required");
  }

  return violations;
}
