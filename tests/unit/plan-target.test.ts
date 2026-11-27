import { describe, expect, it } from "vitest";
import type { Advisory } from "@/lib/types";
import { settleFixTarget, type AdvisoryQuery } from "@/lib/plan/target";

function advisory(id: string, fixedVersion?: string): Advisory {
  return { id, severity: "high", summary: id, fixedVersion };
}

/** Fake OSV keyed by the version being queried. */
function queryByVersion(map: Record<string, Advisory[]>): AdvisoryQuery {
  return async (packages) =>
    new Map(packages.map((p) => [p.name, map[p.version] ?? []]));
}

describe("settleFixTarget", () => {
  it("keeps the rule's target when it is already clean", async () => {
    const settled = await settleFixTarget(
      "axios",
      "0.33.0",
      24,
      queryByVersion({ "0.33.0": [] }),
    );

    expect(settled.targetVersion).toBe("0.33.0");
    expect(settled.remaining).toEqual([]);
    expect(settled.rationale).toBe(
      "Upgrade axios to 0.33.0, the first version that clears all 24 advisories.",
    );
  });

  it("words a single advisory in the singular", async () => {
    const settled = await settleFixTarget("lodash", "4.17.20", 1, queryByVersion({ "4.17.20": [] }));
    expect(settled.rationale).toContain("clears all 1 advisory.");
  });

  it("advances within the same major when the target still flags newer advisories", async () => {
    const settled = await settleFixTarget(
      "axios",
      "0.33.0",
      24,
      queryByVersion({
        "0.33.0": [advisory("GHSA-a", "0.34.0"), advisory("GHSA-b", "0.34.0")],
        "0.34.0": [],
      }),
    );

    expect(settled.targetVersion).toBe("0.34.0");
    expect(settled.remaining).toEqual([]);
    expect(settled.rationale).toBe(
      "Upgrade axios to 0.34.0, the first version that clears all 24 advisories without leaving newer ones flagged (0.33.0 still flags 2 advisories).",
    );
  });

  it("follows several hops until the version is clean", async () => {
    const settled = await settleFixTarget(
      "axios",
      "0.33.0",
      5,
      queryByVersion({
        "0.33.0": [advisory("GHSA-a", "0.34.0"), advisory("GHSA-b", "0.34.0")],
        "0.34.0": [advisory("GHSA-c", "0.35.0")],
        "0.35.0": [],
      }),
    );

    expect(settled.targetVersion).toBe("0.35.0");
    expect(settled.rationale).toContain("clears all 5 advisories");
  });

  it("never crosses a major: reports where the remainder is fixed", async () => {
    const settled = await settleFixTarget(
      "axios",
      "0.33.0",
      3,
      queryByVersion({
        "0.33.0": [advisory("GHSA-a", "1.20.0")],
      }),
    );

    expect(settled.targetVersion).toBe("0.33.0");
    expect(settled.remaining).toHaveLength(1);
    expect(settled.rationale).toBe(
      "Upgrade axios to 0.33.0; 1 advisory remains flagged at that version. Clearing it requires axios 1.20.0, a breaking major upgrade, so it is left for review.",
    );
  });

  it("takes the in-line fix while a breaking-only one stays behind", async () => {
    const settled = await settleFixTarget(
      "axios",
      "0.33.0",
      4,
      queryByVersion({
        "0.33.0": [advisory("GHSA-a", "0.35.0"), advisory("GHSA-b", "1.20.0")],
        "0.35.0": [advisory("GHSA-b", "1.20.0")],
      }),
    );

    expect(settled.targetVersion).toBe("0.35.0");
    expect(settled.remaining.map((a) => a.id)).toEqual(["GHSA-b"]);
    expect(settled.rationale).toContain("requires axios 1.20.0");
  });

  it("says so when no published release clears the remainder", async () => {
    const settled = await settleFixTarget(
      "axios",
      "0.33.0",
      2,
      queryByVersion({
        "0.33.0": [advisory("GHSA-a"), advisory("GHSA-b", "0.34.0")],
        "0.34.0": [advisory("GHSA-a")],
      }),
    );

    expect(settled.targetVersion).toBe("0.34.0");
    expect(settled.rationale).toBe(
      "Upgrade axios to 0.34.0; 1 advisory remains flagged at that version. No published release clears it.",
    );
  });

  it("stops after a bounded number of hops", async () => {
    const versions = ["0.33.0", "0.34.0", "0.35.0", "0.36.0", "0.37.0", "0.38.0", "0.39.0"];
    const map: Record<string, Advisory[]> = {};
    for (let i = 0; i < versions.length; i++) {
      const next = versions[i + 1];
      map[versions[i]] = [advisory(`GHSA-${i}`, next)];
    }
    map["0.39.0"] = [advisory("GHSA-tail", "0.40.0")];

    const settled = await settleFixTarget("axios", "0.33.0", 1, queryByVersion(map));

    expect(settled.targetVersion).toBe("0.39.0");
    expect(settled.rationale).toContain("without it is axios 0.40.0");
  });

  it("propagates lookup failures to the caller", async () => {
    const failing: AdvisoryQuery = async () => {
      throw new Error("osv down");
    };
    await expect(settleFixTarget("axios", "0.33.0", 1, failing)).rejects.toThrow("osv down");
  });
});
