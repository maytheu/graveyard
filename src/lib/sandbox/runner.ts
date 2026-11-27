import { spawn } from "child_process";
import path from "path";
import fs from "fs";
import { SandboxError } from "../types";
import type { PackageManager } from "../types";
import { redactSecrets } from "./redact";
import { buildPolicy } from "./policy";
import { saveRun } from "../db/repository";

export interface RunOptions {
  cwd: string;
  env?: Record<string, string>;
  timeoutMs?: number;
  networkDisabled?: boolean;
}

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  ok: boolean;
}

/**
 * Execute a command inside the job workspace sandbox.
 * Logs every command for audit (R8.6).
 * Redacts secrets from logs.
 */
export async function runInSandbox(
  jobId: string,
  stepId: string,
  attempt: number,
  command: string,
  args: string[],
  options: RunOptions,
): Promise<RunResult> {
  const policy = buildPolicy(jobId);

  // Verify cwd is within job workspace
  const resolvedCwd = path.resolve(options.cwd);
  if (!resolvedCwd.startsWith(policy.jobWorkspace)) {
    throw new SandboxError(
      "SANDBOX_ESCAPE",
      `Command cwd ${resolvedCwd} is outside job workspace ${policy.jobWorkspace}`,
    );
  }

  const timeoutMs = options.timeoutMs ?? policy.maxWallClockMs;
  const logDir = path.join(policy.jobWorkspace, "logs");
  fs.mkdirSync(logDir, { recursive: true });
  const logPath = path.join(logDir, `${stepId}-${attempt}.log`);

  // Build env — strip secrets, disable npm scripts.
  // NODE_ENV must not leak in: the production image sets `production`, which
  // makes npm skip devDependencies — the fork's test runner would vanish.
  // CI keeps interactive test scripts from hanging: `jest --watchAll` refuses
  // to watch under CI, where it would otherwise never exit.
  const safeEnv: NodeJS.ProcessEnv = {
    ...process.env,
    CI: "1",
    NODE_ENV: "development",
    npm_config_ignore_scripts: "1",
    npm_config_audit: "false",
    npm_config_fund: "false",
    // Blank out secret env vars
    OPENAI_API_KEY: undefined,
    BEDROCK_SECRET_KEY: undefined,
    AWS_SECRET_ACCESS_KEY: undefined,
    AWS_ACCESS_KEY_ID: undefined,
    NPM_TOKEN: undefined,
    ...(options.env ?? {}),
  };

  const fullCommand = [command, ...args].join(" ");
  const redactedCommand = redactSecrets(fullCommand);

  // Log the command
  console.log(`[sandbox] job=${jobId} step=${stepId} attempt=${attempt} cmd=${redactedCommand}`);

  return new Promise((resolve, reject) => {
    // Only .cmd/.bat shims need a shell on Windows; node and npm's JS entry
    // run directly, which avoids cmd.exe DLL-init failures.
    const needsShell = process.platform === "win32" && /\.(cmd|bat)$/i.test(command);
    // A POSIX process group lets a timed-out command take its children with it:
    // killing `npm` alone would leave a watch-mode test runner alive.
    const detached = process.platform !== "win32";
    const proc = spawn(command, args, {
      cwd: resolvedCwd,
      env: safeEnv,
      shell: needsShell,
      detached,
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    proc.stdout?.on("data", (d: Buffer) => { stdout += d.toString(); });
    proc.stderr?.on("data", (d: Buffer) => { stderr += d.toString(); });

    const finish = async (exitCode: number, stderrText: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const redactedOutput = redactSecrets(`STDOUT:\n${stdout}\nSTDERR:\n${stderrText}`);
      fs.writeFileSync(logPath, `CMD: ${redactedCommand}\n\n${redactedOutput}`);
      await saveRun(jobId, stepId, attempt, redactedCommand, exitCode, logPath, exitCode === 0).catch(() => {});
      resolve({
        exitCode,
        stdout: redactSecrets(stdout),
        stderr: redactSecrets(stderrText),
        ok: exitCode === 0,
      });
    };

    const timer = setTimeout(() => {
      // A hung command is a failed run, not a crash: the caller decides what a
      // failure means (rollback, blocked step, PARTIAL verdict).
      try {
        if (detached && proc.pid) process.kill(-proc.pid, "SIGKILL");
        else proc.kill("SIGKILL");
      } catch {
        proc.kill("SIGKILL");
      }
      void finish(124, `Command timed out after ${timeoutMs}ms`);
    }, timeoutMs);

    proc.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new SandboxError("SANDBOX_SPAWN", `Failed to spawn command: ${err.message}`));
    });

    proc.on("close", (code) => {
      void finish(code ?? -1, stderr);
    });
  });
}

/**
 * Resolve npm's CLI JS so it can be run with the current node binary.
 * Falls back to the .cmd shim when the layout is unexpected.
 */
function npmInvocation(args: string[]): { command: string; args: string[] } {
  const candidates = [
    path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js"),
    path.join(path.dirname(process.execPath), "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
  ];
  const cli = candidates.find((p) => fs.existsSync(p));
  if (cli) return { command: process.execPath, args: [cli, ...args] };
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  return { command: npmCmd, args };
}

export interface Invocation {
  command: string;
  args: string[];
}

/**
 * Command used to install the fork's dependencies. Scripts are disabled for
 * every manager; yarn/pnpm flags keep the run non-interactive and let the
 * lockfile update after a dependency bump.
 */
export function installInvocation(packageManager: PackageManager): Invocation {
  switch (packageManager) {
    case "yarn":
      return managerInvocation("yarn", [
        "install",
        "--ignore-scripts",
        "--non-interactive",
        "--no-progress",
      ]);
    case "pnpm":
      return managerInvocation("pnpm", [
        "install",
        "--ignore-workspace",
        "--ignore-scripts",
        "--no-frozen-lockfile",
      ]);
    default:
      return npmInvocation([
        "install",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--legacy-peer-deps",
      ]);
  }
}

/** Command used to run the fork's own `test` script. */
export function testInvocation(
  packageManager: PackageManager,
  extraArgs: string[] = [],
): Invocation {
  switch (packageManager) {
    case "yarn":
      return managerInvocation("yarn", ["run", "test", ...extraArgs]);
    case "pnpm":
      return managerInvocation("pnpm", ["run", "test", ...extraArgs]);
    default:
      return npmInvocation(extraArgs.length > 0 ? ["test", "--", ...extraArgs] : ["test"]);
  }
}

const WATCH_FLAG = /(?:^|\s)--watch(?:All)?(?:\s|=|$)/;

/**
 * Flags that turn a watch-mode test script into a one-shot run. A script like
 * `jest --watchAll` never exits, so the sandbox would hang until the timeout.
 * Unknown runners get no flags and fall back to the timeout.
 */
export function disableWatchArgs(script: string | undefined): string[] {
  if (!script || !WATCH_FLAG.test(script)) return [];
  if (/\bjest\b/.test(script)) return ["--watchAll=false"];
  if (/\bvitest\b/.test(script)) return ["--run"];
  return [];
}

function testScript(cwd: string): string | undefined {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(cwd, "package.json"), "utf8"));
    return typeof pkg?.scripts?.test === "string" ? pkg.scripts.test : undefined;
  } catch {
    return undefined;
  }
}

/** Command used to bring our Vitest runner into a fork. */
export function devDependencyInvocation(
  packageManager: PackageManager,
  spec: string,
): Invocation {
  switch (packageManager) {
    case "yarn":
      return managerInvocation("yarn", ["add", "--dev", "--ignore-scripts", spec]);
    case "pnpm":
      // `add` cannot ignore a parent workspace; `install <spec>` can.
      return managerInvocation("pnpm", [
        "install",
        "--ignore-workspace",
        "--save-dev",
        "--ignore-scripts",
        spec,
      ]);
    default:
      return npmInvocation([
        "install",
        "--save-dev",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--legacy-peer-deps",
        spec,
      ]);
  }
}

function managerInvocation(manager: "yarn" | "pnpm", args: string[]): Invocation {
  return {
    command: process.platform === "win32" ? `${manager}.cmd` : manager,
    args,
  };
}

/**
 * Run the package manager's install with scripts and audit disabled.
 */
export async function installDeps(
  jobId: string,
  stepId: string,
  cwd: string,
  packageManager: PackageManager = "npm",
): Promise<RunResult> {
  const inv = installInvocation(packageManager);
  return runInSandbox(jobId, stepId, 0, inv.command, inv.args, {
    cwd,
    timeoutMs: 300_000,
  });
}

/**
 * Run the package's own test suite via its `test` script.
 */
export async function runTests(
  jobId: string,
  stepId: string,
  cwd: string,
  packageManager: PackageManager = "npm",
): Promise<RunResult> {
  const inv = testInvocation(packageManager, disableWatchArgs(testScript(cwd)));
  return runInSandbox(jobId, stepId, 1, inv.command, inv.args, {
    cwd,
    timeoutMs: 180_000,
  });
}

/**
 * Install a dev dependency (used to bring our own test runner into the fork).
 */
export async function installDevDependency(
  jobId: string,
  stepId: string,
  cwd: string,
  packageManager: PackageManager,
  spec: string,
): Promise<RunResult> {
  const inv = devDependencyInvocation(packageManager, spec);
  return runInSandbox(jobId, stepId, 0, inv.command, inv.args, { cwd, timeoutMs: 300_000 });
}

/**
 * Run a local JS entry point with the current node binary (no network, no shell).
 */
export async function runNodeEntry(
  jobId: string,
  stepId: string,
  cwd: string,
  entryRelPath: string,
  args: string[],
): Promise<RunResult> {
  return runInSandbox(jobId, stepId, 1, process.execPath, [entryRelPath, ...args], {
    cwd,
    timeoutMs: 300_000,
  });
}
