/**
 * Pipeline — job execution, independent of the polling loop.
 * The worker loop and the demo seeder both drive jobs through this.
 */

import path from "path";
import fs from "fs";
import { workPath } from "./lib/paths";
import { spawnSync } from "child_process";
import {
  updateJobStatus,
  updateJobVerdict,
  saveSnapshot,
  saveAutopsy,
  savePlan,
  appendEvent,
} from "./lib/db/repository";
import { resolveVersion, extractMetadata } from "./lib/registry/npm";
import { extractPackage } from "./lib/ingest/extract";
import { queryAdvisories } from "./lib/registry/osv";
import { computeDecayScore } from "./lib/autopsy/score";
import { determineCause } from "./lib/autopsy/cause";
import { extractApiSurface } from "./lib/autopsy/apiSurface";
import { scanDependencies, checkHasTests, countTestFiles } from "./lib/autopsy/deps";
import { generateSteps } from "./lib/plan/rules";
import { settleFixTarget } from "./lib/plan/target";
import { buildPlan } from "./lib/plan/order";
import { generateRationale } from "./lib/llm/adapter";
import { runVerificationGate } from "./lib/verify/gate";
import { buildChangelog, buildReport } from "./lib/report/changelog";
import { exportArtifacts } from "./lib/report/export";
import { installDeps, runTests } from "./lib/sandbox/runner";
import { applyStep, hasRunnableTestScript } from "./lib/revive/execute";
import { applyTestGen, resolveMainRelative } from "./lib/revive/tests";
import type { AutopsyResult, Job, PlanStep } from "./lib/types";
import { GraveyardError } from "./lib/types";

export const DEMO_MODE = process.env.DEMO_MODE === "1";
const POLL_INTERVAL_MS = 2000;
const JOB_BUDGET_MS = Number(process.env.WALL_CLOCK_MS ?? 8 * 60 * 1000);

export async function runPipeline(job: Job): Promise<void> {
  const { id: jobId, pkg, version } = job;
  const startedAt = Date.now();

  async function emit(type: string, payload: unknown) {
    await appendEvent(jobId, type, payload);
  }

  try {
    // ── 1. INGEST ──────────────────────────────────────────────────────────────
    await updateJobStatus(jobId, "running", "ingesting");
    await emit("stage", { stage: "ingesting" });

    const { version: resolvedVersion, packument } = await resolveVersion(pkg, version);
    const meta = await extractMetadata(pkg, resolvedVersion, packument);

    const selfAdvisories = await queryAdvisories([{ name: pkg, version: resolvedVersion }]);
    const ownAdvisories = selfAdvisories.get(pkg) ?? [];
    const malwareAdvisory = ownAdvisories.find((a) => a.type === "malware");
    if (malwareAdvisory) {
      await updateJobStatus(jobId, "refused", "ingesting", {
        error: `Refused: malware advisory ${malwareAdvisory.id}: ${malwareAdvisory.summary}`,
      });
      await emit("refused", { reason: "malware", advisory: malwareAdvisory });
      return;
    }

    const extract = await extractPackage(jobId, pkg, resolvedVersion, DEMO_MODE);
    const registryJson = JSON.stringify({
      meta,
      packument: { name: packument.name, "dist-tags": packument["dist-tags"] },
    });

    await saveSnapshot(jobId, registryJson, extract.unpackedBytes, meta.license);
    await emit("ingested", { version: resolvedVersion, unpackedBytes: extract.unpackedBytes });

    // ── 2. AUTOPSY ─────────────────────────────────────────────────────────────
    await updateJobStatus(jobId, "running", "autopsying");
    await emit("stage", { stage: "autopsying" });

    const packageDir = extract.dir;
    const { symbols: apiSymbols, hash: apiHash } = await extractApiSurface(packageDir);
    const depScan = await scanDependencies(packageDir);
    const { hasTestScript, hasTestFiles } = checkHasTests(packageDir);
    const testFilesBefore = countTestFiles(packageDir);

    // Advisories against the released package itself count toward rot and
    // evidence even though a dependency bump cannot resolve them.
    const allAdvisories = [...depScan.advisories, ...ownAdvisories];

    const publishMs = new Date(meta.publishDate).getTime();
    const daysSincePublish = (Date.now() - publishMs) / (1000 * 60 * 60 * 24);

    const scoreInput = {
      meta,
      nowMs: Date.now(),
      advisories: allAdvisories,
      deprecatedDepCount: depScan.inventory.deprecated,
      totalDepCount: depScan.inventory.total,
      hasTestScript,
      hasTestFiles,
      archived: Boolean(meta.archived),
    };

    const score = computeDecayScore(scoreInput);

    const causeResult = determineCause({
      meta,
      advisories: allAdvisories,
      archived: Boolean(meta.archived),
      hasTests: hasTestScript && hasTestFiles,
      daysSincePublish,
    });

    const autopsy: AutopsyResult = {
      score,
      cause: causeResult.cause,
      evidence: causeResult.evidence,
      apiHash,
      apiSymbols,
      deps: depScan.inventory,
      advisories: allAdvisories,
    };

    if (causeResult.cause === "healthy" && depScan.inventory.total < 10 && allAdvisories.length === 0) {
      if (daysSincePublish < 548) {
        await updateJobStatus(jobId, "refused", "autopsying", {
          error: "Package is healthy — no resurrection needed",
        });
        await saveAutopsy(jobId, JSON.stringify(autopsy), apiHash, JSON.stringify(apiSymbols));
        await emit("refused", { reason: "healthy" });
        return;
      }
    }

    await saveAutopsy(jobId, JSON.stringify(autopsy), apiHash, JSON.stringify(apiSymbols));
    await emit("autopsied", { score: score.total, cause: causeResult.cause });

    // ── 3. PLAN ────────────────────────────────────────────────────────────────
    await updateJobStatus(jobId, "running", "planning");
    await emit("stage", { stage: "planning" });

    const rawSteps = generateSteps({ meta, autopsy });

    // The rule picks the smallest fix per advisory against the *old* version;
    // advisories published since then can still be flagged at that target, so
    // re-check it and settle on a version that is actually clean before the
    // rationale claims it is.
    for (const step of rawSteps) {
      if (step.type !== "vuln-fix" || step.advisory) continue;
      if (!step.targetPackage || !step.targetVersion) continue;
      try {
        const settled = await settleFixTarget(
          step.targetPackage,
          step.targetVersion,
          step.evidence.length,
        );
        step.targetVersion = settled.targetVersion;
        step.rationale = settled.rationale;
      } catch {
        // OSV unreachable: keep the rule's target and rationale
      }
    }

    const enrichedSteps: PlanStep[] = [];
    for (const step of rawSteps) {
      try {
        const { rationale } = await generateRationale(
          step.type,
          step.evidence.map((e) => e.note).join("; "),
          step.rationale,
        );
        enrichedSteps.push({ ...step, rationale });
      } catch {
        enrichedSteps.push(step);
      }
    }

    const allowHighRisk = false;
    const plan = buildPlan(jobId, enrichedSteps, allowHighRisk);
    await savePlan(jobId, JSON.stringify(plan), allowHighRisk);
    await emit("planned", { stepCount: plan.steps.length });

    // ── 4. REVIVE ──────────────────────────────────────────────────────────────
    await updateJobStatus(jobId, "running", "reviving");
    await emit("stage", { stage: "reviving" });

    const baselineDir = ensureBaseline(jobId, packageDir);

    // Baseline: install once and run the package's own suite, unmodified.
    const baselineInstall = await installDeps(
      jobId,
      "baseline",
      packageDir,
      job.packageManager,
    );
    let baselineTestPassed: boolean | null = null;
    if (baselineInstall.ok && hasRunnableTestScript(packageDir)) {
      const baselineTest = await runTests(jobId, "baseline", packageDir, job.packageManager);
      baselineTestPassed = baselineTest.ok;
    }
    await emit("baseline", {
      installed: baselineInstall.ok,
      testPassed: baselineTestPassed,
    });

    const appliedSteps: PlanStep[] = [];
    let anySourceChange = false;

    for (const step of plan.steps) {
      if (Date.now() - startedAt > JOB_BUDGET_MS) {
        appliedSteps.push({ ...step, status: "skipped" });
        await emit("budget_stop", { stepId: step.id });
        continue;
      }

      // test-gen is applied by the verify stage, with a real runner
      if (step.type === "test-gen" && !step.advisory) continue;

      if (step.advisory || step.risk === "high") {
        appliedSteps.push({ ...step, status: "advisory" });
        continue;
      }

      await emit("step_start", { stepId: step.id, type: step.type });
      const result = await applyStep(jobId, packageDir, step, {
        verifyWithTests: baselineTestPassed === true,
        packageManager: job.packageManager,
      });

      if (result.changedFiles.length > 0) {
        anySourceChange = true;
        appliedSteps.push({ ...step, status: "applied" });
        await emit("step_done", { stepId: step.id, files: result.changedFiles });
      } else {
        appliedSteps.push({ ...step, status: "blocked" });
        await emit("step_blocked", { stepId: step.id, note: result.note });
      }
    }

    // Generated tests. A suite that fails here (live API keys, network) cannot
    // verify the fork, so the generated API suite stands in for it rather than
    // leaving the bump unverified.
    const testGenStep =
      plan.steps.find((s) => s.type === "test-gen" && !s.advisory) ??
      (baselineTestPassed === false && baselineInstall.ok ? fallbackTestGenStep() : undefined);
    let generatedCount = 0;
    let generatedPassed: boolean | null = null;

    if (testGenStep) {
      await emit("step_start", { stepId: testGenStep.id, type: "test-gen" });
      const gen = await applyTestGen(
        jobId,
        packageDir,
        testGenStep.id,
        apiSymbols,
        resolveMainRelative(packageDir),
        job.packageManager,
      );
      generatedCount = gen.suite.testCount;
      generatedPassed = gen.testPassed;
      if (gen.changedFiles.length > 0) {
        anySourceChange = true;
        appliedSteps.push({ ...testGenStep, status: "applied" });
        await emit("step_done", {
          stepId: testGenStep.id,
          tests: gen.suite.testCount,
          source: gen.suite.source,
        });
      } else {
        appliedSteps.push({ ...testGenStep, status: "blocked" });
        await emit("step_blocked", { stepId: testGenStep.id, note: gen.note });
      }
    }

    // Persist final step statuses so the UI and API show what actually ran.
    const appliedById = new Map(appliedSteps.map((step) => [step.id, step]));
    plan.steps = [
      ...plan.steps.map((step) => appliedById.get(step.id) ?? step),
      ...appliedSteps.filter((done) => !plan.steps.some((step) => step.id === done.id)),
    ];
    await savePlan(jobId, JSON.stringify(plan), allowHighRisk);

    // ── 5. VERIFY ──────────────────────────────────────────────────────────────
    await updateJobStatus(jobId, "running", "verifying");
    await emit("stage", { stage: "verifying" });

    const { symbols: apiSymbolsAfter, hash: apiHashAfter } = await extractApiSurface(packageDir);

    // Re-scan the fork so the after-score reflects the actual tree
    const rescan = await scanDependencies(packageDir);
    const advisoriesAfter = [...rescan.advisories, ...ownAdvisories];
    const after = checkHasTests(packageDir);
    const scoreAfter = computeDecayScore({
      ...scoreInput,
      advisories: advisoriesAfter,
      deprecatedDepCount: rescan.inventory.deprecated,
      totalDepCount: rescan.inventory.total,
      hasTestScript: after.hasTestScript,
      hasTestFiles: after.hasTestFiles,
    });

    // The package's own suite is only re-run when it was green before revival,
    // so a pre-existing failure is never reported as damage we caused.
    let revisedTestPassed: boolean | null =
      baselineTestPassed === true ? null : (generatedPassed ?? baselineTestPassed);
    if (baselineTestPassed === true && anySourceChange && hasRunnableTestScript(packageDir)) {
      const finalRun = await runTests(jobId, "final", packageDir, job.packageManager);
      revisedTestPassed = finalRun.ok;
    }
    if (generatedPassed === false) revisedTestPassed = false;

    const gateResult = runVerificationGate({
      stepsApplied: appliedSteps,
      apiSymbolsBefore: apiSymbols,
      apiSymbolsAfter,
      apiHashBefore: apiHash,
      apiHashAfter,
      originalTestsPassed: baselineTestPassed,
      revisedTestsPassed: revisedTestPassed,
      generatedSuitePassed: generatedPassed === true,
      rotBefore: score.total,
      rotAfter: scoreAfter.total,
      permitBreakingChanges: false,
    });

    await emit("verified", { verdict: gateResult.verdict, reasons: gateResult.reasons });

    // ── 6. REPORT ──────────────────────────────────────────────────────────────
    await updateJobStatus(jobId, "running", "reporting");
    await emit("stage", { stage: "reporting" });

    const changelog = buildChangelog(appliedSteps);
    const testFilesAfter = countTestFiles(packageDir);
    const report = buildReport(
      jobId,
      pkg,
      resolvedVersion,
      gateResult.verdict,
      score.total,
      scoreAfter.total,
      allAdvisories.length,
      advisoriesAfter.length,
      testFilesBefore,
      testFilesAfter,
      changelog,
      gateResult.apiCompatible,
    );

    const patch = buildPatch(baselineDir, packageDir);
    await exportArtifacts(jobId, report, patch);
    await updateJobVerdict(jobId, gateResult.verdict, score.total, scoreAfter.total);
    await emit("done", {
      verdict: gateResult.verdict,
      rotBefore: score.total,
      rotAfter: scoreAfter.total,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const code = err instanceof GraveyardError ? err.code : "PIPELINE_ERROR";
    await updateJobStatus(jobId, "failed", undefined, { error: `${code}: ${message}` });
    await appendEvent(jobId, "error", { code, message }).catch(() => {});
    console.error(`[worker] Job ${jobId} failed:`, err);
  }
}

/**
 * Synthesized when the package's own suite fails before revival: verification
 * then rests on the generated API suite, and the plan must say so.
 */
function fallbackTestGenStep(): PlanStep {
  return {
    id: "test-gen",
    type: "test-gen",
    risk: "low",
    evidence: [
      {
        kind: "test",
        note: "The package's own test suite does not pass in the sandbox (pre-existing failure)",
      },
    ],
    rationale:
      "The package's own suite cannot pass here; a generated API suite verifies the fork instead.",
    advisory: false,
    status: "pending",
  };
}

/**
 * Keep the pre-change package.json so the artifact patch shows real edits.
 */
function ensureBaseline(jobId: string, packageDir: string): string {
  const dir = workPath(jobId, "baseline");
  fs.mkdirSync(dir, { recursive: true });
  for (const name of ["package.json", "package-lock.json", "npm-shrinkwrap.json"]) {
    const from = path.join(packageDir, name);
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(dir, name));
  }
  fs.writeFileSync(path.join(dir, ".empty"), "");
  return dir;
}

function buildPatch(baselineDir: string, packageDir: string): string {
  const workDir = path.dirname(baselineDir);
  const pairs: Array<[string, string]> = [
    [path.join("baseline", "package.json"), path.join("src", "package.json")],
  ];

  const generated = [
    path.join("src", "__graveyard_tests__", "generated.test.ts"),
    path.join("src", "__graveyard_tests__", "vitest.config.mjs"),
  ];
  for (const rel of generated) {
    if (fs.existsSync(path.join(workDir, rel))) {
      pairs.push([path.join("baseline", ".empty"), rel]);
    }
  }

  // git wants forward slashes in pathspecs even on Windows
  const toPosix = (p: string) => p.split(path.sep).join("/");

  const chunks: string[] = [];
  for (const [before, after] of pairs) {
    if (!fs.existsSync(path.join(workDir, after))) continue;
    const res = spawnSync(
      "git",
      ["diff", "--no-index", "--no-color", "--", toPosix(before), toPosix(after)],
      { cwd: workDir, encoding: "utf8" },
    );
    if (res.stdout) chunks.push(res.stdout);
  }
  return chunks.join("\n");
}
