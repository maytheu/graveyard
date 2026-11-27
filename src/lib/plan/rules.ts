import { createHash } from "crypto";
import semver from "semver";
import type {
  PlanStep,
  AutopsyResult,
  PackageMetadata,
  Advisory,
  EvidenceRef,
  StepRisk,
} from "../types";

export interface RulesInput {
  meta: PackageMetadata;
  autopsy: AutopsyResult;
}

const SEVERITY_ORDER: Record<string, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  unknown: 0,
};

/**
 * Deterministic UUIDv5-shaped id. The same package, version and rule always
 * produce the same step id, which keeps plans reproducible run to run.
 */
function stableStepId(pkg: string, version: string, key: string): string {
  const bytes = createHash("sha256").update(`${pkg}@${version}|${key}`).digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Emit candidate plan steps from deterministic rules.
 * LLM may only rewrite rationale text; decisions come from here.
 *
 * A step is executable only when it names a target package and a target
 * version. Everything else is marked advisory and shown to the user rather
 * than applied, so nothing in the plan claims work the system cannot do.
 */
export function generateSteps(input: RulesInput): PlanStep[] {
  const { meta, autopsy } = input;
  const steps: PlanStep[] = [];
  const id = (key: string) => stableStepId(meta.name, meta.version, key);

  // Rule: advisory on a direct dependency → vuln-fix, grouped per package.
  // Advisories against the package itself cannot be fixed by a dep bump.
  for (const [packageName, advisories] of groupByPackage(autopsy.advisories)) {
    const isSelf = packageName === meta.name;
    const fixedVersion = highestFixedVersion(advisories);
    const worstSeverity = advisories
      .map((a) => a.severity)
      .sort((a, b) => SEVERITY_ORDER[b] - SEVERITY_ORDER[a])[0];
    const fixable = !isSelf && Boolean(packageName && fixedVersion);

    const evidence: EvidenceRef[] = advisories.map((a) => ({
      kind: "advisory",
      id: a.id,
      url: a.url,
      note: a.summary,
    }));

    let rationale: string;
    if (isSelf) {
      rationale = `This published release carries ${advisories.length} advisory(ies). A dependency bump cannot fix them; a maintainer patch is required.`;
    } else if (fixable) {
      rationale = `Upgrade ${packageName} to ${fixedVersion}, the first version that clears these ${advisories.length} advisory(ies).`;
    } else {
      rationale = `${packageName || "A dependency"} has ${advisories.length} advisory(ies) with no published fix. Not applied automatically.`;
    }

    steps.push({
      id: id(`vuln:${packageName}`),
      type: "vuln-fix",
      risk: fixable ? riskForSeverity(worstSeverity) : "high",
      evidence,
      rationale,
      advisory: !fixable,
      status: "pending",
      targetPackage: packageName || undefined,
      targetVersion: fixable ? fixedVersion : undefined,
    });
  }

  // Rule: deprecated direct deps → advisory only; the replacement package is
  // a judgement call that a dependency bump cannot make.
  if (autopsy.deps.deprecated > 0) {
    steps.push({
      id: id("dep-upgrade"),
      type: "dep-upgrade",
      risk: "medium",
      evidence: [
        {
          kind: "deprecation",
          note: `${autopsy.deps.deprecated} of ${autopsy.deps.total} direct dependencies are deprecated`,
        },
      ],
      rationale:
        "Deprecated dependencies need a replacement decision, which is not safe to automate. Review before forking.",
      advisory: true,
      status: "pending",
    });
  }

  // Rule: missing license → advisory. Never invent a license for someone
  // else's package.
  if (!meta.license || meta.license === "UNKNOWN") {
    steps.push({
      id: id("metadata"),
      type: "metadata",
      risk: "low",
      evidence: [
        {
          kind: "field",
          note: "Missing SPDX license identifier in package.json",
        },
      ],
      rationale:
        "No license is declared. Confirm terms with the original author before redistributing a fork.",
      advisory: true,
      status: "pending",
    });
  }

  // Rule: tests absent → test-gen, applied by the verify stage
  if (autopsy.score.breakdown.tests > 0) {
    steps.push({
      id: id("test-gen"),
      type: "test-gen",
      risk: "medium",
      evidence: [
        {
          kind: "field",
          note:
            autopsy.score.breakdown.tests >= 1
              ? "The published tarball ships no test files"
              : "The published tarball ships test files but no runnable test script",
        },
      ],
      rationale:
        "The package has no working test baseline. Generating a suite gives the fork a verification baseline.",
      advisory: false,
      status: "pending",
    });
  }

  // Rule: untyped public API → advisory
  const hasTypes = autopsy.apiSymbols.some(
    (s) => s.kind.includes("Interface") || s.kind.includes("Type"),
  );
  const isJsOnly = autopsy.apiSymbols.length > 0 && !hasTypes;
  if (isJsOnly) {
    steps.push({
      id: id("types"),
      type: "types",
      risk: "medium",
      evidence: [
        {
          kind: "field",
          note: "No TypeScript declarations found alongside the public API",
        },
      ],
      rationale:
        "Public API has no type declarations. Generating accurate types needs a human review pass.",
      advisory: true,
      status: "pending",
    });
  }

  // Rule: callback-style API with a small surface → advisory
  if (autopsy.apiSymbols.length > 0 && autopsy.apiSymbols.length <= 10) {
    const hasCallbacks = autopsy.apiSymbols.some(
      (s) => s.signature.includes("callback") || s.signature.includes("cb,") || s.signature.includes(", cb)"),
    );
    if (hasCallbacks) {
      steps.push({
        id: id("modernize"),
        type: "modernize",
        risk: "high",
        evidence: [{ kind: "field", note: "Callback-style API detected with small surface" }],
        rationale:
          "Callback-style API. Promisifying changes behaviour for callers, so it is left to a maintainer.",
        advisory: true,
        status: "pending",
      });
    }
  }

  return steps;
}

function groupByPackage(advisories: Advisory[]): Map<string, Advisory[]> {
  const groups = new Map<string, Advisory[]>();
  for (const advisory of advisories) {
    const key = advisory.package ?? "";
    const bucket = groups.get(key);
    if (bucket) bucket.push(advisory);
    else groups.set(key, [advisory]);
  }
  // Evidence order must not depend on the order OSV happened to return ids.
  for (const bucket of groups.values()) {
    bucket.sort((a, b) => a.id.localeCompare(b.id));
  }
  return groups;
}

function highestFixedVersion(advisories: Advisory[]): string | undefined {
  const fixed = advisories
    .map((a) => a.fixedVersion)
    .filter((v): v is string => Boolean(v && semver.valid(v)));
  if (fixed.length === 0) return undefined;
  return fixed.sort(semver.compare).at(-1);
}

function riskForSeverity(severity: string): StepRisk {
  return severity === "critical" || severity === "high" ? "medium" : "low";
}