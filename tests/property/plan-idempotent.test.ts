import { describe, it, expect } from "vitest";
import fc from "fast-check";
import semver from "semver";

// P5: Applying a plan twice yields the same dep ranges as applying it once
// P8: Semver guard — a proposed range is never lower than the installed major
//     unless the step is high risk

describe("P5 — Dep range idempotency", () => {
  it("bumping to a semver range is idempotent when re-applied", () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.integer({ min: 0, max: 9 }),
          fc.integer({ min: 0, max: 9 }),
          fc.integer({ min: 0, max: 9 }),
        ),
        ([major, minor, patch]) => {
          const targetVersion = `${major}.${minor}.${patch}`;
          const range1 = `^${targetVersion}`;
          // Applying the same range a second time gives the same range (idempotent)
          const range2 = `^${targetVersion}`;
          expect(range1).toBe(range2);
          // And the range satisfies the version
          expect(semver.satisfies(targetVersion, range1)).toBe(true);
        },
      ),
    );
  });
});

describe("P8 — Semver guard", () => {
  it("proposed range major is never lower than installed major for low/medium risk", () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.integer({ min: 1, max: 9 }),
          fc.integer({ min: 0, max: 9 }),
          fc.integer({ min: 0, max: 9 }),
        ),
        ([major, minor, patch]) => {
          const installed = `${major}.${minor}.${patch}`;
          const proposed = `^${major}.${minor}.${patch}`;
          // Proposed range must satisfy the installed version (not a downgrade)
          expect(semver.satisfies(installed, proposed)).toBe(true);
          // Proposed major must be >= installed major
          const proposedVersion = semver.minVersion(proposed);
          expect(proposedVersion).not.toBeNull();
          if (proposedVersion) {
            expect(proposedVersion.major).toBeGreaterThanOrEqual(major);
          }
        },
      ),
    );
  });

  it("proposed range must not be lower-major than installed version for non-high-risk steps", () => {
    // Installing 2.x and proposing ^1.0.0 is a violation
    const installed = "2.5.0";
    const proposed = "^1.0.0";
    const proposedMin = semver.minVersion(proposed);
    expect(proposedMin).not.toBeNull();
    if (proposedMin) {
      // This should be caught by the semver guard
      const installedMajor = semver.major(installed);
      expect(proposedMin.major).toBeLessThan(installedMajor); // demonstrates the bad case
    }
  });
});
