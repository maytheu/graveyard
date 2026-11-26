import { z } from "zod";
import type { PlanStep, ResurrectionPlan } from "../types";
import { PlanError } from "../types";

const EvidenceRefSchema = z.object({
  kind: z.enum(["cve", "advisory", "deprecation", "test", "registry", "field"]),
  id: z.string().optional(),
  url: z.string().optional(),
  note: z.string(),
});

export const PlanStepSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(["dep-upgrade", "vuln-fix", "metadata", "test-gen", "types", "modernize"]),
  risk: z.enum(["low", "medium", "high"]),
  evidence: z.array(EvidenceRefSchema).min(1, "Every step must have at least one evidence ref"),
  rationale: z.string().min(1),
  advisory: z.boolean(),
  status: z.enum(["pending", "applied", "blocked", "advisory", "skipped"]),
  targetPackage: z.string().optional(),
  targetVersion: z.string().optional(),
  patch: z.string().optional(),
});

export const ResurrectionPlanSchema = z.object({
  jobId: z.string(),
  steps: z.array(PlanStepSchema),
  allowHighRisk: z.boolean(),
});

const RISK_ORDER: Record<string, number> = { low: 0, medium: 1, high: 2 };
const TYPE_ORDER: Record<string, number> = {
  "vuln-fix": 0,
  "dep-upgrade": 1,
  metadata: 2,
  "test-gen": 3,
  types: 4,
  modernize: 5,
};

/**
 * Deterministic total ordering: ascending risk, then step type, then id.
 */
export function orderSteps(steps: PlanStep[]): PlanStep[] {
  return [...steps].sort((a, b) => {
    const riskDiff = (RISK_ORDER[a.risk] ?? 99) - (RISK_ORDER[b.risk] ?? 99);
    if (riskDiff !== 0) return riskDiff;
    const typeDiff = (TYPE_ORDER[a.type] ?? 99) - (TYPE_ORDER[b.type] ?? 99);
    if (typeDiff !== 0) return typeDiff;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Validate and reject malformed plans. Never persists without passing.
 */
export function validatePlan(raw: unknown): ResurrectionPlan {
  const result = ResurrectionPlanSchema.safeParse(raw);
  if (!result.success) {
    throw new PlanError(
      "PLAN_INVALID",
      "Plan failed schema validation",
      result.error.flatten(),
    );
  }
  return result.data;
}

/**
 * Build and validate a complete resurrection plan.
 * High-risk steps excluded from execution unless allowHighRisk is set.
 */
export function buildPlan(
  jobId: string,
  steps: PlanStep[],
  allowHighRisk = false,
): ResurrectionPlan {
  const ordered = orderSteps(steps);

  // Mark high-risk steps as advisory if not allowed
  const resolved = ordered.map((step) => ({
    ...step,
    advisory: step.advisory || (step.risk === "high" && !allowHighRisk),
  }));

  const plan: ResurrectionPlan = { jobId, steps: resolved, allowHighRisk };
  return validatePlan(plan);
}
