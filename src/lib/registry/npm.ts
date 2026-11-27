import { z } from "zod";
import { RegistryError } from "../types";
import type { PackageMetadata } from "../types";

const NPM_REGISTRY = "https://registry.npmjs.org";

const DistTagsSchema = z.record(z.string());
const VersionMetaSchema = z.object({
  version: z.string(),
  license: z.string().optional(),
  deprecated: z.string().optional(),
  repository: z
    .union([z.string(), z.object({ url: z.string().optional() })])
    .optional(),
  dist: z
    .object({
      unpackedSize: z.number().optional(),
      tarball: z.string().optional(),
    })
    .optional(),
  description: z.string().optional(),
  homepage: z.string().optional(),
  dependencies: z.record(z.string()).optional(),
  devDependencies: z.record(z.string()).optional(),
});

const PackumentSchema = z.object({
  name: z.string(),
  "dist-tags": DistTagsSchema,
  versions: z.record(VersionMetaSchema),
  time: z.record(z.string()).optional(),
  repository: z
    .union([z.string(), z.object({ url: z.string().optional() })])
    .optional(),
});

type Packument = z.infer<typeof PackumentSchema>;

const DownloadsSchema = z.object({
  downloads: z.number().optional(),
});

export async function fetchPackument(name: string): Promise<Packument> {
  const url = `${NPM_REGISTRY}/${encodeURIComponent(name)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    throw new RegistryError("REGISTRY_TIMEOUT", `Timeout fetching ${name}`, e);
  }
  if (res.status === 404) {
    throw new RegistryError("REGISTRY_NOT_FOUND", `Package not found: ${name}`);
  }
  if (!res.ok) {
    throw new RegistryError("REGISTRY_ERROR", `Registry error ${res.status} for ${name}`);
  }
  const raw = await res.json();
  const parsed = PackumentSchema.safeParse(raw);
  if (!parsed.success) {
    throw new RegistryError("REGISTRY_PARSE", `Unexpected packument shape for ${name}`, parsed.error);
  }
  return parsed.data;
}

export async function resolveVersion(
  name: string,
  requestedVersion?: string,
): Promise<{ version: string; packument: Packument }> {
  const packument = await fetchPackument(name);
  const version =
    requestedVersion && requestedVersion !== "latest"
      ? requestedVersion
      : packument["dist-tags"]["latest"];
  if (!version) {
    throw new RegistryError("REGISTRY_NO_VERSION", `Could not resolve version for ${name}`);
  }
  if (!packument.versions[version]) {
    throw new RegistryError("REGISTRY_NOT_FOUND", `Version ${version} not found for ${name}`);
  }
  return { version, packument };
}

async function fetchWeeklyDownloads(name: string): Promise<number> {
  try {
    const url = `https://api.npmjs.org/downloads/point/last-week/${encodeURIComponent(name)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return 0;
    const raw = await res.json();
    const parsed = DownloadsSchema.safeParse(raw);
    return parsed.success ? (parsed.data.downloads ?? 0) : 0;
  } catch {
    return 0;
  }
}

/**
 * Best-effort deprecation map for direct dependencies.
 * Deprecation is recorded on the version range, not the package, so this
 * checks the latest published version and is documented as a heuristic.
 */
export async function fetchDeprecationMap(
  names: string[],
): Promise<Record<string, { deprecated?: string }>> {
  const out: Record<string, { deprecated?: string }> = {};
  await Promise.all(
    names.slice(0, 25).map(async (name) => {
      try {
        const res = await fetch(`${NPM_REGISTRY}/${encodeURIComponent(name)}`, {
          headers: { Accept: "application/vnd.npm.install-v1+json" },
          signal: AbortSignal.timeout(8_000),
        });
        if (!res.ok) return;
        const body = (await res.json()) as {
          "dist-tags"?: Record<string, string>;
          versions?: Record<string, { deprecated?: string }>;
        };
        const latest = body["dist-tags"]?.latest;
        if (!latest) return;
        const deprecated = body.versions?.[latest]?.deprecated;
        if (deprecated) out[name] = { deprecated };
      } catch {
        // registry hiccup is not fatal
      }
    }),
  );
  return out;
}

export async function extractMetadata(
  name: string,
  version: string,
  packument: Packument,
): Promise<PackageMetadata> {
  const vMeta = packument.versions[version];
  if (!vMeta) {
    throw new RegistryError("REGISTRY_NOT_FOUND", `Version ${version} not found`);
  }

  const publishDate = packument.time?.[version] ?? new Date().toISOString();
  const weeklyDownloads = await fetchWeeklyDownloads(name);

  const repoUrl =
    typeof vMeta.repository === "string"
      ? vMeta.repository
      : vMeta.repository?.url ?? undefined;

  return {
    name,
    version,
    publishDate,
    weeklyDownloads,
    license: vMeta.license ?? "UNKNOWN",
    deprecated: Boolean(vMeta.deprecated),
    deprecatedMessage: vMeta.deprecated,
    repositoryUrl: repoUrl,
    unpackedSize: vMeta.dist?.unpackedSize ?? 0,
    description: vMeta.description,
    homepage: vMeta.homepage,
  };
}
