import type { DecayScore, Advisory, PackageMetadata } from "../types";

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function cvssToScore(severity: string): number {
  switch (severity) {
    case "critical": return 10;
    case "high": return 8;
    case "medium": return 5;
    case "low": return 2;
    default: return 3;
  }
}

export interface ScoreInput {
  meta: PackageMetadata;
  advisories: Advisory[];
  deprecatedDepCount: number;
  totalDepCount: number;
  hasTestScript: boolean;
  hasTestFiles: boolean;
  archived: boolean;
  /** Injected reference time (ms since epoch). Defaults to Date.now() for production callers. */
  nowMs?: number;
}

/**
 * Compute Decay Score deterministically.
 *
 * S_age   = clamp01(daysSincePublish / 1460)
 * S_vuln  = clamp01( Σ_v max(0.2, cvss_v / 10) / 3 )
 * S_deps  = clamp01( deprecatedDeps / max(1, totalDeps) * 3 )
 * S_tests = 1.0  no test files
 *           0.4  test files, but no runnable test script
 *           0.0  test files and a test script
 *
 * Files are checked before the script so that adding a suite to a package
 * with no npm test script still improves the score.
 * S_repo  = 1.0 archived | 0.7 no repository field | 0.0 otherwise
 *
 * rot = round( 40*S_age + 25*S_vuln + 15*S_deps + 10*S_tests + 10*S_repo )
 */
export function computeDecayScore(input: ScoreInput): DecayScore {
  const now = input.nowMs ?? Date.now();
  const publishMs = new Date(input.meta.publishDate).getTime();
  const daysSincePublish = (now - publishMs) / (1000 * 60 * 60 * 24);

  const S_age = clamp01(daysSincePublish / 1460);

  const vulnSum = input.advisories.reduce((acc, a) => {
    const cvss = cvssToScore(a.severity);
    return acc + Math.max(0.2, cvss / 10);
  }, 0);
  const S_vuln = clamp01(vulnSum / 3);

  const S_deps = clamp01(
    (input.deprecatedDepCount / Math.max(1, input.totalDepCount)) * 3,
  );

  const S_tests = !input.hasTestFiles
    ? 1.0
    : !input.hasTestScript
      ? 0.4
      : 0.0;

  const S_repo = input.archived
    ? 1.0
    : !input.meta.repositoryUrl
      ? 0.7
      : 0.0;

  const raw = 40 * S_age + 25 * S_vuln + 15 * S_deps + 10 * S_tests + 10 * S_repo;
  const total = Math.round(Math.min(100, Math.max(0, raw)));

  return {
    total,
    breakdown: {
      age: Math.round(S_age * 100) / 100,
      vuln: Math.round(S_vuln * 100) / 100,
      deps: Math.round(S_deps * 100) / 100,
      tests: Math.round(S_tests * 100) / 100,
      repo: Math.round(S_repo * 100) / 100,
    },
  };
}
