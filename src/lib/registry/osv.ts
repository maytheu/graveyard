import { z } from "zod";
import semver from "semver";
import type { Advisory, AdvisorySeverity } from "../types";

const OSV_BATCH_API = "https://api.osv.dev/v1/querybatch";
const OSV_VULN_API = "https://api.osv.dev/v1/vulns";

/** querybatch only returns `{id, modified}`; full records live here. */
const detailCache = new Map<string, z.infer<typeof VulnSchema> | null>();

const SeveritySchema = z.object({
  type: z.string(),
  score: z.string().optional(),
});

const VulnSchema = z.object({
  id: z.string(),
  summary: z.string().optional(),
  details: z.string().optional(),
  references: z
    .array(z.object({ url: z.string().optional() }))
    .optional(),
  severity: z.array(SeveritySchema).optional(),
  database_specific: z
    .object({
      cwes: z.array(z.unknown()).optional(),
      severity: z.string().optional(),
    })
    .optional(),
  affected: z
    .array(
      z.object({
        package: z.object({ name: z.string(), ecosystem: z.string() }).optional(),
        events: z
          .array(z.object({ fixed: z.string().optional() }))
          .optional(),
        ranges: z
          .array(
            z.object({
              events: z
                .array(z.object({ fixed: z.string().optional() }))
                .optional(),
            }),
          )
          .optional(),
        ecosystem_specific: z
          .object({ severity: z.string().optional() })
          .optional(),
      }),
    )
    .optional(),
});

export type VulnRecord = z.infer<typeof VulnSchema>;

const BatchResponseSchema = z.object({
  results: z.array(
    z.object({
      vulns: z.array(VulnSchema).optional(),
    }),
  ),
});

export function parseSeverity(vuln: VulnRecord): AdvisorySeverity {
  // GHSA records carry a plain label here
  const dbSeverity = vuln.database_specific?.severity?.toLowerCase();
  if (dbSeverity === "critical") return "critical";
  if (dbSeverity === "high") return "high";
  if (dbSeverity === "moderate" || dbSeverity === "medium") return "medium";
  if (dbSeverity === "low") return "low";

  // Try CVSS score from severity array
  for (const s of vuln.severity ?? []) {
    if (s.type === "CVSS_V3" && s.score) {
      const score = parseFloat(s.score);
      if (!isNaN(score)) {
        if (score >= 9.0) return "critical";
        if (score >= 7.0) return "high";
        if (score >= 4.0) return "medium";
        return "low";
      }
    }
  }
  // Try ecosystem_specific
  for (const a of vuln.affected ?? []) {
    const sev = a.ecosystem_specific?.severity?.toLowerCase();
    if (sev === "critical") return "critical";
    if (sev === "high") return "high";
    if (sev === "medium" || sev === "moderate") return "medium";
    if (sev === "low") return "low";
  }
  return "unknown";
}

export function parseFixedVersion(
  vuln: VulnRecord,
  packageName: string,
  installedVersion: string,
): string | undefined {
  const candidates: string[] = [];
  const collect = (events?: Array<{ fixed?: string }>) => {
    for (const event of events ?? []) {
      if (event.fixed && semver.valid(event.fixed)) candidates.push(event.fixed);
    }
  };
  for (const affected of vuln.affected ?? []) {
    // A record can cover several packages; only the queried one applies.
    if (
      affected.package &&
      (affected.package.ecosystem !== "npm" || affected.package.name !== packageName)
    ) {
      continue;
    }
    collect(affected.events);
    for (const range of affected.ranges ?? []) collect(range.events);
  }

  // Prefer the smallest upgrade that clears the advisory, not the newest branch.
  // A "fix" that is not above the installed version is not a fix (P8): never
  // hand the plan a downgrade.
  const installed = semver.valid(installedVersion);
  if (installed) {
    const upgrades = candidates.filter((fix) => semver.gt(fix, installed));
    if (upgrades.length === 0) return undefined;
    return upgrades.sort(semver.compare)[0];
  }
  // Unresolvable spec (e.g. `latest`): use the lowest published fix, which the
  // plan stage still validates against the dependency's declared range.
  if (candidates.length === 0) return undefined;
  return candidates.sort(semver.compare)[0];
}

async function fetchVulnDetail(id: string): Promise<z.infer<typeof VulnSchema> | null> {
  if (detailCache.has(id)) return detailCache.get(id) ?? null;
  try {
    const res = await fetch(`${OSV_VULN_API}/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      detailCache.set(id, null);
      return null;
    }
    const parsed = VulnSchema.safeParse(await res.json());
    const value = parsed.success ? parsed.data : null;
    detailCache.set(id, value);
    return value;
  } catch {
    // transient network failure: retry on a later call
    return null;
  }
}

export async function queryAdvisories(
  packages: Array<{ name: string; version: string }>,
): Promise<Map<string, Advisory[]>> {
  if (packages.length === 0) return new Map();

  const queries = packages.map((p) => ({
    package: { name: p.name, ecosystem: "npm" },
    version: p.version,
  }));

  let res: Response;
  try {
    res = await fetch(OSV_BATCH_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ queries }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // OSV unavailable — return empty rather than fail the pipeline
    return new Map(packages.map((p) => [p.name, []]));
  }

  if (!res.ok) {
    return new Map(packages.map((p) => [p.name, []]));
  }

  const raw = await res.json();
  const parsed = BatchResponseSchema.safeParse(raw);
  if (!parsed.success) {
    return new Map(packages.map((p) => [p.name, []]));
  }

  // Batch response is id-only, so resolve the unique ids once, in parallel.
  const idsByPackage = packages.map(
    (_, i) => parsed.data.results[i]?.vulns?.map((v) => v.id) ?? [],
  );
  const uniqueIds = [...new Set(idsByPackage.flat())];
  const details = new Map(
    await Promise.all(
      uniqueIds.map(async (id) => [id, await fetchVulnDetail(id)] as const),
    ),
  );

  const result = new Map<string, Advisory[]>();
  for (let i = 0; i < packages.length; i++) {
    const pkg = packages[i];
    result.set(
      pkg.name,
      idsByPackage[i].map((id) => {
        const v = details.get(id);
        return {
          id,
          severity: v ? parseSeverity(v) : "unknown",
          summary: v?.summary ?? v?.details ?? id,
          url: v?.references?.[0]?.url,
          type: id.startsWith("MAL-") ? "malware" : undefined,
          package: pkg.name,
          fixedVersion: v ? parseFixedVersion(v, pkg.name, pkg.version) : undefined,
        };
      }),
    );
  }
  return result;
}

export function highestSeverity(advisories: Advisory[]): AdvisorySeverity | null {
  const order: AdvisorySeverity[] = ["critical", "high", "medium", "low", "unknown"];
  for (const sev of order) {
    if (advisories.some((a) => a.severity === sev)) return sev;
  }
  return null;
}
