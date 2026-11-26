import { describe, it, expect } from "vitest";
import { determineCause } from "@/lib/autopsy/cause";
import type { PackageMetadata } from "@/lib/types";

const baseMeta: PackageMetadata = {
  name: "test-pkg",
  version: "1.0.0",
  publishDate: new Date().toISOString(),
  weeklyDownloads: 1000,
  license: "MIT",
  deprecated: false,
  unpackedSize: 100_000,
};

describe("determineCause", () => {
  it("deprecated package → cause: deprecated", () => {
    const { cause } = determineCause({
      meta: { ...baseMeta, deprecated: true, deprecatedMessage: "Use new-pkg instead" },
      advisories: [],
      archived: false,
      hasTests: true,
      daysSincePublish: 100,
    });
    expect(cause).toBe("deprecated");
  });

  it("archived repo → cause: archived", () => {
    const { cause } = determineCause({
      meta: { ...baseMeta, repositoryUrl: "https://github.com/test/archived" },
      advisories: [],
      archived: true,
      hasTests: true,
      daysSincePublish: 200,
    });
    expect(cause).toBe("archived");
  });

  it("advisory present → cause: vulnerable", () => {
    const { cause } = determineCause({
      meta: baseMeta,
      advisories: [{ id: "OSV-1", severity: "high", summary: "RCE vuln" }],
      archived: false,
      hasTests: true,
      daysSincePublish: 200,
    });
    expect(cause).toBe("vulnerable");
  });

  it("no tests → cause: untested", () => {
    const { cause } = determineCause({
      meta: baseMeta,
      advisories: [],
      archived: false,
      hasTests: false,
      daysSincePublish: 200,
    });
    expect(cause).toBe("untested");
  });

  it("old package → cause: abandoned", () => {
    const { cause } = determineCause({
      meta: baseMeta,
      advisories: [],
      archived: false,
      hasTests: true,
      daysSincePublish: 2000,
    });
    expect(cause).toBe("abandoned");
  });

  it("active package → cause: healthy", () => {
    const { cause } = determineCause({
      meta: baseMeta,
      advisories: [],
      archived: false,
      hasTests: true,
      daysSincePublish: 100,
    });
    expect(cause).toBe("healthy");
  });
});
