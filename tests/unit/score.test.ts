import { describe, it, expect } from "vitest";
import { computeDecayScore } from "@/lib/autopsy/score";
import type { PackageMetadata } from "@/lib/types";

const NOW_MS = new Date("2026-11-25T00:00:00.000Z").getTime();

const baseMeta: PackageMetadata = {
  name: "test-pkg",
  version: "1.0.0",
  publishDate: new Date(NOW_MS).toISOString(), // published right now → age = 0
  weeklyDownloads: 1000,
  license: "MIT",
  deprecated: false,
  unpackedSize: 100_000,
  repositoryUrl: "https://github.com/test/test",
};

describe("computeDecayScore", () => {
  it("fresh active package scores 0", () => {
    const { total } = computeDecayScore({
      meta: baseMeta,
      nowMs: NOW_MS,
      advisories: [],
      deprecatedDepCount: 0,
      totalDepCount: 5,
      hasTestScript: true,
      hasTestFiles: true,
      archived: false,
    });
    expect(total).toBe(0);
  });

  it("5-year-old archived package with no tests scores high", () => {
    const oldMeta: PackageMetadata = {
      ...baseMeta,
      publishDate: new Date(NOW_MS - 5 * 365 * 86400000).toISOString(),
      repositoryUrl: undefined,
    };
    const { total } = computeDecayScore({
      meta: oldMeta,
      nowMs: NOW_MS,
      advisories: [{ id: "OSV-1", severity: "critical", summary: "critical vuln" }],
      deprecatedDepCount: 3,
      totalDepCount: 5,
      hasTestScript: false,
      hasTestFiles: false,
      archived: true,
    });
    expect(total).toBeGreaterThan(80);
  });

  it("test files present but no test script → S_tests = 0.4 (4 rot points)", () => {
    // All other factors zero (fresh, no vulns, no deprecated deps, has repo)
    const { total, breakdown } = computeDecayScore({
      meta: baseMeta,
      nowMs: NOW_MS,
      advisories: [],
      deprecatedDepCount: 0,
      totalDepCount: 5,
      hasTestScript: false,
      hasTestFiles: true,
      archived: false,
    });
    expect(breakdown.tests).toBe(0.4);
    // rot = 10 * 0.4 = 4
    expect(total).toBe(4);
  });

  it("test script present but no test files → S_tests = 1.0", () => {
    const { breakdown } = computeDecayScore({
      meta: baseMeta,
      nowMs: NOW_MS,
      advisories: [],
      deprecatedDepCount: 0,
      totalDepCount: 5,
      hasTestScript: true,
      hasTestFiles: false,
      archived: false,
    });
    expect(breakdown.tests).toBe(1.0);
  });

  it("adding a suite to a package with no test script lowers the score", () => {
    const before = computeDecayScore({
      meta: baseMeta,
      nowMs: NOW_MS,
      advisories: [],
      deprecatedDepCount: 0,
      totalDepCount: 0,
      hasTestScript: false,
      hasTestFiles: true,
      archived: false,
    });
    const after = computeDecayScore({
      meta: baseMeta,
      nowMs: NOW_MS,
      advisories: [],
      deprecatedDepCount: 0,
      totalDepCount: 0,
      hasTestScript: true,
      hasTestFiles: true,
      archived: false,
    });
    expect(after.total).toBeLessThan(before.total);
  });

  it("no test script at all → S_tests = 1.0 (10 rot points)", () => {
    const { breakdown } = computeDecayScore({
      meta: baseMeta,
      nowMs: NOW_MS,
      advisories: [],
      deprecatedDepCount: 0,
      totalDepCount: 5,
      hasTestScript: false,
      hasTestFiles: false,
      archived: false,
    });
    expect(breakdown.tests).toBe(1.0);
  });

  it("score breakdown includes all five factors", () => {
    const { breakdown } = computeDecayScore({
      meta: baseMeta,
      nowMs: NOW_MS,
      advisories: [],
      deprecatedDepCount: 0,
      totalDepCount: 0,
      hasTestScript: true,
      hasTestFiles: true,
      archived: false,
    });
    expect(breakdown).toHaveProperty("age");
    expect(breakdown).toHaveProperty("vuln");
    expect(breakdown).toHaveProperty("deps");
    expect(breakdown).toHaveProperty("tests");
    expect(breakdown).toHaveProperty("repo");
  });
});
