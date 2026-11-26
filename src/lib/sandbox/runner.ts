import { spawn } from "child_process";
import path from "path";
import fs from "fs";
import { SandboxError } from "../types";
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

  // Build env — strip secrets, disable npm scripts
  const safeEnv: NodeJS.ProcessEnv = {
    ...process.env,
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
    const proc = spawn(command, args, {
      cwd: resolvedCwd,
      env: safeEnv,
      shell: false,
    });

    let stdout = "";
    let stderr = "";

    proc.stdout?.on("data", (d: Buffer) => { stdout += d.toString(); });
    proc.stderr?.on("data", (d: Buffer) => { stderr += d.toString(); });

    const timer = setTimeout(() => {
      proc.kill("SIGTERM");
      reject(new SandboxError("SANDBOX_TIMEOUT", `Command timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(new SandboxError("SANDBOX_SPAWN", `Failed to spawn command: ${err.message}`));
    });

    proc.on("close", async (code) => {
      clearTimeout(timer);
      const exitCode = code ?? -1;
      const redactedOutput = redactSecrets(`STDOUT:\n${stdout}\nSTDERR:\n${stderr}`);
      fs.writeFileSync(logPath, `CMD: ${redactedCommand}\n\n${redactedOutput}`);

      await saveRun(jobId, stepId, attempt, redactedCommand, exitCode, logPath, exitCode === 0).catch(() => {});

      resolve({
        exitCode,
        stdout: redactSecrets(stdout),
        stderr: redactSecrets(stderr),
        ok: exitCode === 0,
      });
    });
  });
}

/**
 * Run npm install with scripts and audit disabled.
 */
export async function installDeps(jobId: string, stepId: string, cwd: string): Promise<RunResult> {
  const isWindows = process.platform === "win32";
  const npmCmd = isWindows ? "npm.cmd" : "npm";
  return runInSandbox(jobId, stepId, 0, npmCmd, ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--legacy-peer-deps"], {
    cwd,
    timeoutMs: 120_000,
  });
}

/**
 * Run the test suite with the given command.
 */
export async function runTests(jobId: string, stepId: string, cwd: string, testCmd?: string): Promise<RunResult> {
  const isWindows = process.platform === "win32";
  const npmCmd = isWindows ? "npm.cmd" : "npm";
  const args = testCmd ? ["run", testCmd] : ["test"];
  return runInSandbox(jobId, stepId, 1, npmCmd, ["test", "--", "--passWithNoTests"], {
    cwd,
    timeoutMs: 120_000,
  });
}
