import type { ChangelogEntry, PlanStep, ResurrectionReport } from "../types";
import { GraveyardError } from "../types";

/**
 * Build changelog entries from applied plan steps.
 * Self-checks: any entry without evidence is a defect (R6.5).
 */
export function buildChangelog(steps: PlanStep[]): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];

  for (const step of steps) {
    if (step.status !== "applied") continue;

    const entry: ChangelogEntry = {
      stepId: step.id,
      change: describeChange(step),
      reason: step.rationale,
      evidence: step.evidence,
    };

    // Self-check: every entry must have evidence
    if (!entry.evidence || entry.evidence.length === 0) {
      throw new GraveyardError(
        "CHANGELOG_NO_EVIDENCE",
        `Changelog entry for step ${step.id} (${step.type}) has no evidence ref — this is a defect`,
      );
    }

    entries.push(entry);
  }

  return entries;
}

function describeChange(step: PlanStep): string {
  switch (step.type) {
    case "dep-upgrade":
      return step.targetPackage
        ? `Upgraded ${step.targetPackage}${step.targetVersion ? ` to ${step.targetVersion}` : ""}`
        : "Upgraded deprecated dependencies";
    case "vuln-fix":
      return `Fixed vulnerability${step.evidence[0]?.id ? ` (${step.evidence[0].id})` : ""}`;
    case "metadata":
      return "Updated package metadata";
    case "test-gen":
      return "Added generated test suite";
    case "types":
      return "Added TypeScript type declarations";
    case "modernize":
      return "Modernized API (callback → promise)";
    default:
      return `Applied ${step.type} step`;
  }
}

export function buildReport(
  jobId: string,
  pkg: string,
  version: string,
  verdict: ResurrectionReport["verdict"],
  rotBefore: number,
  rotAfter: number,
  advisoryCountBefore: number,
  advisoryCountAfter: number,
  testCountBefore: number,
  testCountAfter: number,
  changelog: ChangelogEntry[],
  apiCompatible: boolean,
): ResurrectionReport {
  return {
    jobId,
    pkg,
    version,
    verdict,
    rotBefore,
    rotAfter,
    advisoryCountBefore,
    advisoryCountAfter,
    testCountBefore,
    testCountAfter,
    changelog,
    apiCompatible,
  };
}
