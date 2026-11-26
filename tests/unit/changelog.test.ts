import { describe, it, expect } from "vitest";
import { buildChangelog } from "@/lib/report/changelog";
import type { PlanStep } from "@/lib/types";
import { GraveyardError } from "@/lib/types";
import { randomUUID } from "crypto";

function makeStep(overrides: Partial<PlanStep> = {}): PlanStep {
  return {
    id: randomUUID(),
    type: "metadata",
    risk: "low",
    evidence: [{ kind: "field", note: "missing license" }],
    rationale: "Adding MIT license",
    advisory: false,
    status: "applied",
    ...overrides,
  };
}

describe("buildChangelog", () => {
  it("produces one entry per applied step", () => {
    const steps = [
      makeStep({ status: "applied" }),
      makeStep({ status: "applied", type: "dep-upgrade" }),
      makeStep({ status: "blocked" }), // should not be included
    ];
    const entries = buildChangelog(steps);
    expect(entries).toHaveLength(2);
  });

  it("throws when an applied step has no evidence", () => {
    const steps = [makeStep({ status: "applied", evidence: [] })];
    expect(() => buildChangelog(steps)).toThrow(GraveyardError);
  });

  it("each entry has stepId, change, reason, and evidence", () => {
    const step = makeStep({ status: "applied" });
    const [entry] = buildChangelog([step]);
    expect(entry.stepId).toBe(step.id);
    expect(typeof entry.change).toBe("string");
    expect(typeof entry.reason).toBe("string");
    expect(entry.evidence.length).toBeGreaterThan(0);
  });
});
