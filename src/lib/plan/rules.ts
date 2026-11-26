import { randomUUID } from "crypto";
import type { PlanStep, AutopsyResult, PackageMetadata, EvidenceRef } from "../types";

export interface RulesInput {
  meta: PackageMetadata;
  autopsy: AutopsyResult;
}

/**
 * Emit candidate plan steps from deterministic rules.
 * LLM may only rewrite rationale text; decisions come from here.
 */
export function generateSteps(input: RulesInput): PlanStep[] {
  const { meta, autopsy } = input;
  const steps: PlanStep[] = [];

  // Rule: Direct dep has advisory → vuln-fix (high if major change needed, else low)
  for (const advisory of autopsy.advisories) {
    steps.push({
      id: randomUUID(),
      type: "vuln-fix",
      risk: advisory.severity === "critical" || advisory.severity === "high" ? "high" : "low",
      evidence: [
        {
          kind: "advisory",
          id: advisory.id,
          url: advisory.url,
          note: advisory.summary,
        },
      ],
      rationale: `Advisory ${advisory.id} (${advisory.severity}): ${advisory.summary}. Upgrade or patch the affected dependency.`,
      advisory: false,
      status: "pending",
    });
  }

  // Rule: Deprecated deps → dep-upgrade (medium)
  // We need dep names from autopsy - stored in advisory notes
  const deprecatedFromDeps = autopsy.deps.deprecated > 0;
  if (deprecatedFromDeps) {
    steps.push({
      id: randomUUID(),
      type: "dep-upgrade",
      risk: "medium",
      evidence: [
        {
          kind: "deprecation",
          note: `${autopsy.deps.deprecated} of ${autopsy.deps.total} direct dependencies are deprecated`,
        },
      ],
      rationale: `${autopsy.deps.deprecated} direct dependencies are deprecated. Upgrading reduces maintenance burden and may fix advisory exposure.`,
      advisory: false,
      status: "pending",
    });
  }

  // Rule: Missing license field or LICENSE file → metadata (low)
  if (!meta.license || meta.license === "UNKNOWN") {
    steps.push({
      id: randomUUID(),
      type: "metadata",
      risk: "low",
      evidence: [
        {
          kind: "field",
          note: "Missing SPDX license identifier in package.json",
        },
      ],
      rationale: "No license field found. Adding MIT license metadata makes the package usable in more contexts.",
      advisory: false,
      status: "pending",
    });
  }

  // Rule: No engines or repository → metadata (low)
  if (!meta.repositoryUrl) {
    steps.push({
      id: randomUUID(),
      type: "metadata",
      risk: "low",
      evidence: [
        {
          kind: "field",
          note: "Missing repository field in package.json",
        },
      ],
      rationale: "No repository URL specified. Adding it improves discoverability and trust.",
      advisory: false,
      status: "pending",
    });
  }

  // Rule: Tests absent → test-gen (medium)
  if (autopsy.cause === "untested" || (autopsy.score.breakdown.tests > 0)) {
    steps.push({
      id: randomUUID(),
      type: "test-gen",
      risk: "medium",
      evidence: [
        {
          kind: "field",
          note: "No test script or test files detected",
        },
      ],
      rationale: "No tests exist for this package. Generating tests increases confidence in the revived fork.",
      advisory: false,
      status: "pending",
    });
  }

  // Rule: Untyped public API (no .d.ts) → types (medium)
  const hasTypes = autopsy.apiSymbols.some((s) => s.kind.includes("Interface") || s.kind.includes("Type"));
  const isJsOnly = autopsy.apiSymbols.length > 0 && !hasTypes;
  if (isJsOnly) {
    steps.push({
      id: randomUUID(),
      type: "types",
      risk: "medium",
      evidence: [
        {
          kind: "field",
          note: "No TypeScript type declarations found in public API",
        },
      ],
      rationale: "Public API has no TypeScript types. Adding type declarations improves developer experience.",
      advisory: true, // Cannot safely auto-generate in all cases
      status: "pending",
    });
  }

  // Rule: Callback-style code with small surface → modernize (high, advisory)
  if (autopsy.apiSymbols.length > 0 && autopsy.apiSymbols.length <= 10) {
    // Heuristic: check for callback patterns in symbol signatures
    const hasCallbacks = autopsy.apiSymbols.some(
      (s) => s.signature.includes("callback") || s.signature.includes("cb,") || s.signature.includes(", cb)"),
    );
    if (hasCallbacks) {
      steps.push({
        id: randomUUID(),
        type: "modernize",
        risk: "high",
        evidence: [
          {
            kind: "field",
            note: "Callback-style API detected with small surface",
          },
        ],
        rationale: "Package uses callback-style API. Promisifying improves compatibility with modern async/await code.",
        advisory: true,
        status: "pending",
      });
    }
  }

  return steps;
}
