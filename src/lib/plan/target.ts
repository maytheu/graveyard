import semver from "semver";
import type { Advisory } from "../types";
import { queryAdvisories } from "../registry/osv";

export type AdvisoryQuery = (
  packages: Array<{ name: string; version: string }>,
) => Promise<Map<string, Advisory[]>>;

export interface SettledTarget {
  targetVersion: string;
  rationale: string;
  /** Advisories OSV still flags for the package at `targetVersion`. */
  remaining: Advisory[];
}

// New advisories can appear at every hop; stop before a pathological chain.
const MAX_HOPS = 6;

/**
 * The smallest fixed version per advisory is only correct against the version
 * it was computed for. Bumping to it can surface advisories published after the
 * original scan, so the candidate is re-checked and advanced within the same
 * major line until it is actually clean. A fix that exists only in a newer
 * major is reported, never applied: the plan does not smuggle in breaking
 * upgrades.
 */
export async function settleFixTarget(
  packageName: string,
  initialVersion: string,
  targetedCount: number,
  query: AdvisoryQuery = queryAdvisories,
): Promise<SettledTarget> {
  let current = initialVersion;
  let remaining = await advisoriesAt(packageName, current, query);
  const firstRemaining = remaining.length;
  let hops = 0;

  while (remaining.length > 0 && hops < MAX_HOPS) {
    const next = highestSameMajorFix(remaining, current);
    if (!next) break;
    current = next;
    remaining = await advisoriesAt(packageName, current, query);
    hops += 1;
  }

  return {
    targetVersion: current,
    rationale: buildRationale({
      packageName,
      initialVersion,
      current,
      targetedCount,
      firstRemaining,
      remaining,
    }),
    remaining,
  };
}

async function advisoriesAt(
  packageName: string,
  version: string,
  query: AdvisoryQuery,
): Promise<Advisory[]> {
  const found = await query([{ name: packageName, version }]);
  return found.get(packageName) ?? [];
}

/** Highest fixed version within the current major line: the largest step that
 * stays a routine upgrade. Only advisories with such a fix drive a bump. */
function highestSameMajorFix(advisories: Advisory[], current: string): string | undefined {
  const sameMajor = advisories
    .map((a) => a.fixedVersion)
    .filter((v): v is string => Boolean(v && semver.valid(v)))
    .filter((v) => semver.major(v) === semver.major(current));
  return sameMajor.sort(semver.compare).at(-1);
}

/** Highest fixed version across the remaining advisories: the one bump that
 * clears them all. Undefined when any of them has no published fix. */
function clearingVersion(advisories: Advisory[]): string | undefined {
  const fixed = advisories
    .map((a) => a.fixedVersion)
    .filter((v): v is string => Boolean(v && semver.valid(v)));
  if (fixed.length !== advisories.length) return undefined;
  return fixed.sort(semver.compare).at(-1);
}

function advisoryList(count: number): string {
  return count === 1 ? "1 advisory" : `${count} advisories`;
}

function buildRationale(input: {
  packageName: string;
  initialVersion: string;
  current: string;
  targetedCount: number;
  firstRemaining: number;
  remaining: Advisory[];
}): string {
  const { packageName, initialVersion, current, targetedCount, firstRemaining, remaining } = input;
  const count = advisoryList(targetedCount);
  const pkg = packageName;

  if (remaining.length === 0) {
    if (current === initialVersion) {
      return `Upgrade ${pkg} to ${current}, the first version that clears all ${count}.`;
    }
    return `Upgrade ${pkg} to ${current}, the first version that clears all ${count} without leaving newer ones flagged (${initialVersion} still flags ${advisoryList(firstRemaining)}).`;
  }

  const rest = advisoryList(remaining.length);
  const one = remaining.length === 1;
  const headline = `${rest} ${one ? "remains" : "remain"} flagged at that version.`;
  const next = clearingVersion(remaining);
  if (next && semver.major(next) !== semver.major(current)) {
    return `Upgrade ${pkg} to ${current}; ${headline} Clearing ${one ? "it" : "them"} requires ${pkg} ${next}, a breaking major upgrade, so ${one ? "it is" : "they are"} left for review.`;
  }
  if (next) {
    return `Upgrade ${pkg} to ${current}; ${headline} The first version without ${one ? "it" : "them"} is ${pkg} ${next}.`;
  }
  return `Upgrade ${pkg} to ${current}; ${headline} No published release clears ${one ? "it" : "them"}.`;
}
