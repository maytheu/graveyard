import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { computeDecayScore, type ScoreInput } from "@/lib/autopsy/score";
import type { PackageMetadata, Advisory } from "@/lib/types";

// Frozen reference time — all tests use this, never Date.now()
const NOW_MS = new Date("2026-11-25T00:00:00.000Z").getTime();

const baselineMeta: PackageMetadata = {
  name: "test-pkg",
  version: "1.0.0",
  publishDate: new Date(NOW_MS - 365 * 24 * 60 * 60 * 1000).toISOString(),
  weeklyDownloads: 1000,
  license: "MIT",
  deprecated: false,
  unpackedSize: 100_000,
};

function makeInput(overrides: Partial<ScoreInput> = {}): ScoreInput {
  return {
    meta: baselineMeta,
    nowMs: NOW_MS,
    advisories: [],
    deprecatedDepCount: 0,
    totalDepCount: 5,
    hasTestScript: true,
    hasTestFiles: true,
    archived: false,
    ...overrides,
  };
}

// P1: Decay Score is always an integer in [0, 100]
describe("P1 — Decay Score range", () => {
  it("score is always an integer in [0, 100]", () => {
    fc.assert(
      fc.property(
        fc.record({
          daysOld: fc.integer({ min: 0, max: 5000 }),
          advisoryCount: fc.integer({ min: 0, max: 10 }),
          deprecatedDeps: fc.integer({ min: 0, max: 20 }),
          totalDeps: fc.integer({ min: 0, max: 20 }),
          hasTestScript: fc.boolean(),
          hasTestFiles: fc.boolean(),
          archived: fc.boolean(),
        }),
        (params) => {
          const meta: PackageMetadata = {
            ...baselineMeta,
            publishDate: new Date(NOW_MS - params.daysOld * 24 * 60 * 60 * 1000).toISOString(),
          };
          const advisories: Advisory[] = Array.from({ length: params.advisoryCount }, (_, i) => ({
            id: `OSV-${i}`,
            severity: "high" as const,
            summary: "test advisory",
          }));
          const input = makeInput({
            meta,
            advisories,
            deprecatedDepCount: Math.min(params.deprecatedDeps, params.totalDeps),
            totalDepCount: params.totalDeps,
            hasTestScript: params.hasTestScript,
            hasTestFiles: params.hasTestFiles,
            archived: params.archived,
          });
          const { total } = computeDecayScore(input);
          expect(total).toBeGreaterThanOrEqual(0);
          expect(total).toBeLessThanOrEqual(100);
          expect(Number.isInteger(total)).toBe(true);
        },
      ),
    );
  });
});

// P2: Decay Score is non-decreasing in days since publish, all else equal
describe("P2 — Decay Score is non-decreasing with age", () => {
  it("older package has score >= younger package", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1460 }),
        fc.integer({ min: 0, max: 1460 }),
        (days1, days2) => {
          const younger = makeInput({
            meta: {
              ...baselineMeta,
              publishDate: new Date(NOW_MS - Math.min(days1, days2) * 86400000).toISOString(),
            },
          });
          const older = makeInput({
            meta: {
              ...baselineMeta,
              publishDate: new Date(NOW_MS - Math.max(days1, days2) * 86400000).toISOString(),
            },
          });
          const scoreYounger = computeDecayScore(younger).total;
          const scoreOlder = computeDecayScore(older).total;
          expect(scoreOlder).toBeGreaterThanOrEqual(scoreYounger);
        },
      ),
    );
  });
});

// P3: Decay Score is deterministic — same nowMs + same snapshot → same score
describe("P3 — Decay Score is deterministic", () => {
  it("same nowMs and input produce same output", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 3000 }),
        (daysOld) => {
          const input = makeInput({
            meta: {
              ...baselineMeta,
              publishDate: new Date(NOW_MS - daysOld * 86400000).toISOString(),
            },
          });
          const score1 = computeDecayScore(input);
          const score2 = computeDecayScore(input);
          expect(score1.total).toBe(score2.total);
          expect(JSON.stringify(score1.breakdown)).toBe(JSON.stringify(score2.breakdown));
        },
      ),
    );
  });

  it("different nowMs with same snapshot produces different age scores", () => {
    // publishDate is 730 days before NOW_MS
    const publishDate = new Date(NOW_MS - 730 * 86400000).toISOString();
    const inputNow = makeInput({ meta: { ...baselineMeta, publishDate }, nowMs: NOW_MS });
    // 365 days earlier means only 365 days old → lower score
    const inputEarlier = makeInput({ meta: { ...baselineMeta, publishDate }, nowMs: NOW_MS - 365 * 86400000 });
    expect(computeDecayScore(inputNow).total).toBeGreaterThan(computeDecayScore(inputEarlier).total);
  });
});
