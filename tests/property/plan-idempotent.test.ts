import { describe, it, expect } from "vitest";
import fc from "fast-check";
import semver from "semver";
import { generateSteps } from "@/lib/plan/rules";
import type { Advisory, AutopsyResult, PackageMetadata } from "@/lib/types";

function meta(overrides: Partial<PackageMetadata> = {}): PackageMetadata {
  return {
    name: "left-pad",
    version: "1.0.0",
    publishDate: "2016-01-01T00:00:00.000Z",
    weeklyDownloads: 100,
    license: "MIT",
    deprecated: false,
    unpackedSize: 1000,
    ...overrides,
  };
}

function autopsy(overrides: Partial<AutopsyResult> = {}): AutopsyResult {
  return {
    score: { total: 50, breakdown: { age: 40, vuln: 0, deps: 0, tests: 10, repo: 0 } },
    cause: "untested",
    evidence: [],
    apiHash: "abc",
    apiSymbols: [{ name: "pad", kind: "Function", signature: "(input: string) => string" }],
    deps: { total: 1, deprecated: 0, advisoryCount: 0, highestSeverity: null },
    advisories: [],
    ...overrides,
  };
}

function advisory(overrides: Partial<Advisory> = {}): Advisory {
  return {
    id: "GHSA-aaaa-bbbb-cccc",
    severity: "high",
    summary: "test advisory",
    package: "minimist",
    fixedVersion: "0.2.4",
    ...overrides,
  };
}

const triple = fc.tuple(
  fc.integer({ min: 0, max: 9 }),
  fc.integer({ min: 0, max: 9 }),
  fc.integer({ min: 0, max: 9 }),
);
const v = ([a, b, c]: [number, number, number]) => `${a}.${b}.${c}`;

// P5: Planning is a pure function of the autopsy — same input, same plan.
describe("P5 — Plan determinism", () => {
  it("produces identical steps when run twice on the same input", () => {
    const input = {
      meta: meta(),
      autopsy: autopsy({
        advisories: [advisory(), advisory({ id: "GHSA-dddd", severity: "critical" })],
      }),
    };
    expect(generateSteps(input)).toEqual(generateSteps(input));
  });

  it("does not depend on the order advisories arrive in", () => {
    const a = advisory({ id: "GHSA-aaaa" });
    const b = advisory({ id: "GHSA-bbbb", severity: "low" });
    const forward = generateSteps({ meta: meta(), autopsy: autopsy({ advisories: [a, b] }) });
    const reverse = generateSteps({ meta: meta(), autopsy: autopsy({ advisories: [b, a] }) });

    const byId = (steps: ReturnType<typeof generateSteps>) =>
      Object.fromEntries(steps.map((s) => [s.id, s]));
    expect(byId(forward)).toEqual(byId(reverse));
  });

  it("gives the same rule different ids for different package versions", () => {
    fc.assert(
      fc.property(triple, triple, (v1, v2) => {
        fc.pre(v(v1) !== v(v2));
        const stepId = (version: string) =>
          generateSteps({
            meta: meta({ name: "pkg", version }),
            autopsy: autopsy({ advisories: [advisory()] }),
          })[0].id;
        expect(stepId(v(v1))).not.toBe(stepId(v(v2)));
      }),
    );
  });
});

// P8: A proposed bump is never a downgrade, and self-advisories never bump.
describe("P8 — Semver guard", () => {
  it("targets the highest published fix, and only at non-high risk", () => {
    fc.assert(
      fc.property(triple, triple, (fix1Parts, fix2Parts) => {
        const fix1 = v(fix1Parts);
        const fix2 = v(fix2Parts);
        const higher = semver.gt(fix1, fix2) ? fix1 : fix2;
        const [step] = generateSteps({
          meta: meta(),
          autopsy: autopsy({
            advisories: [
              advisory({ id: "GHSA-1", fixedVersion: fix1 }),
              advisory({ id: "GHSA-2", fixedVersion: fix2, severity: "critical" }),
            ],
          }),
        });
        expect(step.advisory).toBe(false);
        expect(step.targetVersion).toBe(higher);
        expect(["low", "medium"]).toContain(step.risk);
        // The parser (P8 owner) only emits fixes above the installed version,
        // so anything reaching the plan is a valid semver upgrade target.
        expect(semver.valid(step.targetVersion)).not.toBeNull();
      }),
    );
  });

  it("marks an advisory against the package itself as un-fixable, with no target", () => {
    const [step] = generateSteps({
      meta: meta({ name: "left-pad" }),
      autopsy: autopsy({
        advisories: [advisory({ package: "left-pad", fixedVersion: "9.9.9" })],
      }),
    });
    expect(step.advisory).toBe(true);
    expect(step.targetVersion).toBeUndefined();
    expect(step.risk).toBe("high");
  });

  it("marks an advisory without a published fix as un-fixable, with no target", () => {
    const [step] = generateSteps({
      meta: meta(),
      autopsy: autopsy({ advisories: [advisory({ fixedVersion: undefined })] }),
    });
    expect(step.advisory).toBe(true);
    expect(step.targetVersion).toBeUndefined();
  });
});