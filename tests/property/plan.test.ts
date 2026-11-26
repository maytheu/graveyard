import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { orderSteps, buildPlan, validatePlan } from "@/lib/plan/order";
import type { PlanStep } from "@/lib/types";
import { randomUUID } from "crypto";

function makePlanStep(overrides: Partial<PlanStep> = {}): PlanStep {
  return {
    id: randomUUID(),
    type: "metadata",
    risk: "low",
    evidence: [{ kind: "field", note: "test evidence" }],
    rationale: "test rationale",
    advisory: false,
    status: "pending",
    ...overrides,
  };
}

const riskArb = fc.constantFrom<"low" | "medium" | "high">("low", "medium", "high");
const typeArb = fc.constantFrom<PlanStep["type"]>(
  "dep-upgrade",
  "vuln-fix",
  "metadata",
  "test-gen",
  "types",
  "modernize",
);

// P4: Plan ordering is total and stable for the same input set
describe("P4 — Plan ordering is total and stable", () => {
  it("ordering is deterministic and total", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ risk: riskArb, type: typeArb }), { minLength: 1, maxLength: 20 }),
        (inputs) => {
          const steps = inputs.map((inp) =>
            makePlanStep({ risk: inp.risk, type: inp.type }),
          );
          const sorted1 = orderSteps(steps);
          const sorted2 = orderSteps([...steps].reverse());
          // Same length
          expect(sorted1.length).toBe(sorted2.length);
          // Same ids in same order
          const ids1 = sorted1.map((s) => s.id);
          const ids2 = sorted2.map((s) => s.id);
          expect(ids1).toEqual(ids2);
        },
      ),
    );
  });

  it("low risk steps come before medium, medium before high", () => {
    fc.assert(
      fc.property(
        fc.array(riskArb, { minLength: 2, maxLength: 15 }),
        (risks) => {
          const steps = risks.map((r) => makePlanStep({ risk: r }));
          const sorted = orderSteps(steps);
          const riskOrder = { low: 0, medium: 1, high: 2 };
          for (let i = 1; i < sorted.length; i++) {
            expect(riskOrder[sorted[i].risk]).toBeGreaterThanOrEqual(riskOrder[sorted[i - 1].risk]);
          }
        },
      ),
    );
  });
});

// Changelog evidence check (P7 coverage)
describe("P7 — Every changelog entry has evidence", () => {
  it("buildPlan steps each have at least one evidence ref", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ risk: riskArb, type: typeArb }), { minLength: 1, maxLength: 10 }),
        (inputs) => {
          const steps = inputs.map((inp) =>
            makePlanStep({ risk: inp.risk, type: inp.type }),
          );
          const plan = buildPlan("job-123", steps);
          for (const step of plan.steps) {
            expect(step.evidence.length).toBeGreaterThan(0);
          }
        },
      ),
    );
  });
});
