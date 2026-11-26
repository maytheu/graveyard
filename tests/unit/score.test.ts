import { describe, it, expect } from "vitest";
import { computeDecayScore } from "@/lib/autopsy/score";
import type { PackageMetadata } from "@/lib/types";

const baseMeta: PackageMetadata = {
  name: "test-pkg",
  version: "1.0.0",
  publishDate: new Date().toISOString(),
  weeklyDownloads: 1000,
  license: "MIT",
  deprecated: false,
  unpackedSize: 100_000,
  repositoryUrl: "https://github.com/test/test",
};

describe("computeDecayScore", () => {
  it("fresh active package scores low (0)", () => {
    const { total } = computeDecayScore({
      meta: baseMeta,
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
      publishDate: new Date(Date.now() - 5 * 365 * 86400000).toISOString(),
      repositoryUrl: undefined,
    };
    const { total } = computeDecayScore({
      meta: oldMeta,
      advisories: [{ id: "OSV-1", severity: "critical", summary: "critical vuln" }],
      deprecatedDepCount: 3,
      totalDepCount: 5,
      hasTestScript: false,
      hasTestFiles: false,
      archived: true,
    });
    expect(total).toBeGreaterThan(80);
  });

  it("score breakdown includes all five factors", () => {
    const { breakdown } = computeDecayScore({
      meta: baseMeta,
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
