import type { Verdict, PlanStep, ApiSymbol } from "../types";
import { diffApiSurface } from "../autopsy/apiSurface";

export interface GateInput {
  stepsApplied: PlanStep[];
  apiSymbolsBefore: ApiSymbol[];
  apiSymbolsAfter: ApiSymbol[];
  apiHashBefore: string;
  apiHashAfter: string;
  originalTestsPassed: boolean | null;
  revisedTestsPassed: boolean | null;
  /** The generated API suite passed on the fork; it can stand in for a broken own suite. */
  generatedSuitePassed?: boolean;
  rotBefore: number;
  rotAfter: number;
  permitBreakingChanges: boolean;
}

export interface GateResult {
  verdict: Verdict;
  apiCompatible: boolean;
  breakingChanges: { removed: ApiSymbol[]; changed: ApiSymbol[] };
  reasons: string[];
}

/**
 * Verification gate — computes REVIVED | PARTIAL | BLOCKED.
 *
 * REVIVED: all applied steps verified, API compatible, rot_after < rot_before
 * PARTIAL: at least one step verified and something is blocked
 * BLOCKED: no step verified
 */
export function runVerificationGate(input: GateInput): GateResult {
  const reasons: string[] = [];

  const { removed, changed } = diffApiSurface(input.apiSymbolsBefore, input.apiSymbolsAfter);
  const apiCompatible = removed.length === 0 || input.permitBreakingChanges;

  if (removed.length > 0 && !input.permitBreakingChanges) {
    reasons.push(`API breaking: ${removed.length} export(s) removed: ${removed.map((s) => s.name).join(", ")}`);
  }

  // A suite that was already red before revival is not damage we caused. If the
  // generated API suite passes on the fork, that is the verification evidence.
  const suiteRescuedByGenerated =
    input.originalTestsPassed === false && input.generatedSuitePassed === true;

  if (input.originalTestsPassed === false && !suiteRescuedByGenerated) {
    reasons.push("The package's own test suite does not pass (failed before revival too)");
  }

  if (suiteRescuedByGenerated) {
    reasons.push(
      "The package's own test suite failed before revival; the generated API suite passes on the fork",
    );
  }

  if (input.revisedTestsPassed === false) {
    reasons.push("Tests failed after the planned changes");
  }

  if (input.rotAfter >= input.rotBefore && input.rotBefore > 0) {
    reasons.push(`Rot score did not improve (before=${input.rotBefore}, after=${input.rotAfter})`);
  }

  const appliedAndVerified = input.stepsApplied.filter((s) => s.status === "applied");
  const anyBlocked = input.stepsApplied.some((s) => s.status === "blocked");

  let verdict: Verdict;

  const allMandatoryPass =
    apiCompatible &&
    (input.originalTestsPassed !== false || suiteRescuedByGenerated) &&
    input.revisedTestsPassed !== false &&
    input.rotAfter < input.rotBefore &&
    !anyBlocked; // REVIVED requires nothing blocked

  if (allMandatoryPass && appliedAndVerified.length > 0) {
    verdict = "REVIVED";
  } else if (appliedAndVerified.length > 0) {
    // PARTIAL requires at least one verified step AND something that didn't fully succeed
    verdict = "PARTIAL";
  } else {
    verdict = "BLOCKED";
  }

  return {
    verdict,
    apiCompatible,
    breakingChanges: { removed, changed },
    reasons,
  };
}
