import { z } from "zod";
import type { Advisory, AdvisorySeverity } from "../types";

const OSV_API = "https://api.osv.dev/v1/querybatch";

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
    })
    .optional(),
  affected: z
    .array(
      z.object({
        package: z.object({ name: z.string(), ecosystem: z.string() }).optional(),
        ecosystem_specific: z
          .object({ severity: z.string().optional() })
          .optional(),
      }),
    )
    .optional(),
});

const BatchResponseSchema = z.object({
  results: z.array(
    z.object({
      vulns: z.array(VulnSchema).optional(),
    }),
  ),
});

function parseSeverity(vuln: z.infer<typeof VulnSchema>): AdvisorySeverity {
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
    res = await fetch(OSV_API, {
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

  const result = new Map<string, Advisory[]>();
  for (let i = 0; i < packages.length; i++) {
    const pkg = packages[i];
    const vulns = parsed.data.results[i]?.vulns ?? [];
    result.set(
      pkg.name,
      vulns.map((v) => ({
        id: v.id,
        severity: parseSeverity(v),
        summary: v.summary ?? v.details ?? v.id,
        url: v.references?.[0]?.url,
        type: undefined,
      })),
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
