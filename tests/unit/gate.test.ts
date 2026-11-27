import { describe, it, expect } from "vitest";
import { runVerificationGate } from "@/lib/verify/gate";
import type { PlanStep } from "@/lib/types";
import { randomUUID } from "crypto";

function makeStep(status: PlanStep["status"]): PlanStep {
  return {
    id: randomUUID(),
    type: "metadata",
    risk: "low",
    evidence: [{ kind: "field", note: "test" }],
    rationale: "test",
    advisory: false,
    status,
  };
}

const baseInput = {
  apiSymbolsBefore: [],
  apiSymbolsAfter: [],
  apiHashBefore: "abc",
  apiHashAfter: "abc",
  originalTestsPassed: null as boolean | null,
  revisedTestsPassed: null as boolean | null,
  rotBefore: 80,
  rotAfter: 50,
  permitBreakingChanges: false,
};

describe("runVerificationGate — verdict table", () => {
  it("REVIVED: all steps applied, API compatible, rot improved", () => {
    const { verdict } = runVerificationGate({
      ...baseInput,
      stepsApplied: [makeStep("applied"), makeStep("applied")],
    });
    expect(verdict).toBe("REVIVED");
  });

  it("PARTIAL: at least one applied and at least one blocked", () => {
    const { verdict } = runVerificationGate({
      ...baseInput,
      stepsApplied: [makeStep("applied"), makeStep("blocked")],
    });
    expect(verdict).toBe("PARTIAL");
  });

  it("BLOCKED: zero applied steps (all blocked) — not PARTIAL", () => {
    // This was the bug: || anyBlocked gave PARTIAL even with zero verified steps
    const { verdict } = runVerificationGate({
      ...baseInput,
      stepsApplied: [makeStep("blocked"), makeStep("blocked")],
    });
    expect(verdict).toBe("BLOCKED");
  });

  it("BLOCKED: no steps at all", () => {
    const { verdict } = runVerificationGate({
      ...baseInput,
      stepsApplied: [],
    });
    expect(verdict).toBe("BLOCKED");
  });

  it("PARTIAL: one applied but rot did not improve", () => {
    const { verdict } = runVerificationGate({
      ...baseInput,
      stepsApplied: [makeStep("applied")],
      rotBefore: 50,
      rotAfter: 55, // rot got worse
    });
    expect(verdict).toBe("PARTIAL");
  });

  it("PARTIAL: one applied but API broke", () => {
    const { verdict } = runVerificationGate({
      ...baseInput,
      stepsApplied: [makeStep("applied")],
      apiSymbolsBefore: [{ name: "foo", kind: "FunctionDeclaration", signature: "function foo()" }],
      apiSymbolsAfter: [],
      apiHashBefore: "aaa",
      apiHashAfter: "bbb",
    });
    expect(verdict).toBe("PARTIAL");
  });

  it("PARTIAL: own suite failed before revival and no generated suite rescued it", () => {
    const { verdict, reasons } = runVerificationGate({
      ...baseInput,
      stepsApplied: [makeStep("applied")],
      originalTestsPassed: false,
      revisedTestsPassed: false,
    });
    expect(verdict).toBe("PARTIAL");
    expect(reasons).toContain("The package's own test suite does not pass (failed before revival too)");
  });

  it("REVIVED: own suite failed before revival but the generated suite passes on the fork", () => {
    const { verdict, reasons } = runVerificationGate({
      ...baseInput,
      stepsApplied: [makeStep("applied")],
      originalTestsPassed: false,
      revisedTestsPassed: true,
      generatedSuitePassed: true,
    });
    expect(verdict).toBe("REVIVED");
    expect(reasons).not.toContain(
      "The package's own test suite does not pass (failed before revival too)",
    );
  });

  it("PARTIAL: generated suite passed but revision also broke the API", () => {
    const { verdict } = runVerificationGate({
      ...baseInput,
      stepsApplied: [makeStep("applied")],
      originalTestsPassed: false,
      revisedTestsPassed: true,
      generatedSuitePassed: true,
      apiSymbolsBefore: [{ name: "foo", kind: "FunctionDeclaration", signature: "function foo()" }],
      apiSymbolsAfter: [],
      apiHashBefore: "aaa",
      apiHashAfter: "bbb",
    });
    expect(verdict).toBe("PARTIAL");
  });
});
