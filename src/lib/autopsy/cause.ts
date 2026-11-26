import type { CauseOfDeath, EvidenceRef, Advisory, PackageMetadata } from "../types";

export interface CauseInput {
  meta: PackageMetadata;
  advisories: Advisory[];
  archived: boolean;
  hasTests: boolean;
  daysSincePublish: number;
}

export interface CauseResult {
  cause: CauseOfDeath;
  evidence: EvidenceRef[];
}

/**
 * Ordered rules, first match wins:
 * malware advisory → deprecated flag → archived repo → advisory count > 0
 * → no tests → age > 4y → healthy
 */
export function determineCause(input: CauseInput): CauseResult {
  // 1. Malware advisory
  const malwareAdvisory = input.advisories.find((a) => a.type === "malware");
  if (malwareAdvisory) {
    return {
      cause: "vulnerable",
      evidence: [
        {
          kind: "advisory",
          id: malwareAdvisory.id,
          url: malwareAdvisory.url,
          note: `Malware advisory: ${malwareAdvisory.summary}`,
        },
      ],
    };
  }

  // 2. Deprecated flag
  if (input.meta.deprecated) {
    return {
      cause: "deprecated",
      evidence: [
        {
          kind: "registry",
          note: `Package marked deprecated: ${input.meta.deprecatedMessage ?? "no message"}`,
        },
      ],
    };
  }

  // 3. Archived repo
  if (input.archived) {
    return {
      cause: "archived",
      evidence: [
        {
          kind: "registry",
          url: input.meta.repositoryUrl,
          note: "Repository is archived",
        },
      ],
    };
  }

  // 4. Advisory count > 0
  if (input.advisories.length > 0) {
    return {
      cause: "vulnerable",
      evidence: input.advisories.slice(0, 3).map((a) => ({
        kind: "advisory" as const,
        id: a.id,
        url: a.url,
        note: a.summary,
      })),
    };
  }

  // 5. No tests
  if (!input.hasTests) {
    return {
      cause: "untested",
      evidence: [
        {
          kind: "registry",
          note: "No test script or test files found in package",
        },
      ],
    };
  }

  // 6. Age > 4 years (1460 days)
  if (input.daysSincePublish > 1460) {
    return {
      cause: "abandoned",
      evidence: [
        {
          kind: "field",
          note: `Last published ${Math.floor(input.daysSincePublish)} days ago (${input.meta.publishDate})`,
        },
      ],
    };
  }

  // 7. Healthy
  return {
    cause: "healthy",
    evidence: [
      {
        kind: "registry",
        note: "Package appears active with no known issues",
      },
    ],
  };
}
