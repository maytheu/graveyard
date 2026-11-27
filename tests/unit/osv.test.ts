import { describe, it, expect } from "vitest";
import fc from "fast-check";
import semver from "semver";
import { parseFixedVersion, parseSeverity, type VulnRecord } from "@/lib/registry/osv";

function vuln(overrides: Partial<VulnRecord> = {}): VulnRecord {
  return { id: "GHSA-test", ...overrides };
}

const triple = fc.tuple(
  fc.integer({ min: 0, max: 9 }),
  fc.integer({ min: 0, max: 9 }),
  fc.integer({ min: 0, max: 9 }),
);
const v = ([a, b, c]: [number, number, number]) => `${a}.${b}.${c}`;

describe("OSV fixed-version selection", () => {
  it("picks the smallest fix above the installed version", () => {
    const record = vuln({
      affected: [
        {
          package: { name: "left-pad", ecosystem: "npm" },
          ranges: [
            { events: [{ fixed: "1.3.0" }, { fixed: "1.10.0" }] },
            { events: [{ fixed: "2.0.0" }] },
          ],
        },
      ],
    });
    expect(parseFixedVersion(record, "left-pad", "1.0.0")).toBe("1.3.0");
  });

  it("reads fixes from both affected.events and affected.ranges.events", () => {
    const record = vuln({
      affected: [
        {
          package: { name: "ms", ecosystem: "npm" },
          events: [{ fixed: "2.0.0" }],
          ranges: [{ events: [{ fixed: "1.0.0" }] }],
        },
      ],
    });
    expect(parseFixedVersion(record, "ms", "0.7.0")).toBe("1.0.0");
  });

  it("ignores records that belong to a different package or ecosystem", () => {
    const record = vuln({
      affected: [
        {
          package: { name: "other-package", ecosystem: "npm" },
          ranges: [{ events: [{ fixed: "9.9.9" }] }],
        },
      ],
    });
    expect(parseFixedVersion(record, "left-pad", "1.0.0")).toBeUndefined();
  });

  it("never proposes a version at or below the installed one (P8)", () => {
    fc.assert(
      fc.property(triple, triple, (installedParts, fixedParts) => {
        const installed = v(installedParts);
        const fixed = v(fixedParts);
        const record = vuln({
          affected: [
            {
              package: { name: "pkg", ecosystem: "npm" },
              ranges: [{ events: [{ fixed }] }],
            },
          ],
        });
        const result = parseFixedVersion(record, "pkg", installed);
        if (semver.gt(fixed, installed)) {
          expect(result).toBe(fixed);
        } else {
          expect(result).toBeUndefined();
        }
      }),
    );
  });

  it("returns undefined when the record lists no fixes at all", () => {
    const record = vuln({
      affected: [{ package: { name: "pkg", ecosystem: "npm" }, ranges: [{ events: [{}] }] }],
    });
    expect(parseFixedVersion(record, "pkg", "1.0.0")).toBeUndefined();
  });
});

describe("OSV severity mapping", () => {
  it("prefers the GHSA database_specific label", () => {
    expect(parseSeverity(vuln({ database_specific: { severity: "HIGH" } }))).toBe("high");
    expect(parseSeverity(vuln({ database_specific: { severity: "MODERATE" } }))).toBe("medium");
  });

  it("falls back to a CVSS v3 score", () => {
    expect(parseSeverity(vuln({ severity: [{ type: "CVSS_V3", score: "9.8" }] }))).toBe(
      "critical",
    );
    expect(parseSeverity(vuln({ severity: [{ type: "CVSS_V3", score: "5.0" }] }))).toBe(
      "medium",
    );
  });

  it("returns unknown when the record carries no severity signal", () => {
    expect(parseSeverity(vuln())).toBe("unknown");
  });
});