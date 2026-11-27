import path from "path";
import fs from "fs/promises";
import { IngestError } from "../types";
import { workPath } from "../paths";

const MAX_UNPACKED_BYTES = 25 * 1024 * 1024; // 25 MB

export interface ExtractResult {
  dir: string;
  unpackedBytes: number;
}

/**
 * Extract the tarball for name@version into work/<jobId>/src
 * using pacote with scripts disabled.
 * Throws IngestError if size exceeds 25 MB.
 */
export async function extractPackage(
  jobId: string,
  name: string,
  version: string,
  demoMode = false,
): Promise<ExtractResult> {
  const workDir = workPath(jobId, "src");
  await fs.mkdir(workDir, { recursive: true });

  if (demoMode) {
    // In demo mode copy the cached package instead of hitting the registry
    const corpusDir = path.join(process.cwd(), "corpus", `${name}@${version}`);
    try {
      await fs.access(path.join(corpusDir, "package.json"));
      await fs.cp(corpusDir, workDir, { recursive: true });
      const unpackedBytes = await countBytes(workDir);
      return { dir: workDir, unpackedBytes };
    } catch {
      // No cached copy — fall through to the registry
    }
  }

  // Dynamic import pacote to avoid issues with bundlers
  const pacote = await import("pacote");

  // We need to measure size; extract first then check
  await (pacote.default as unknown as { extract: (spec: string, dir: string, opts: Record<string, unknown>) => Promise<void> }).extract(`${name}@${version}`, workDir, {
    ignoreScripts: true,
  });

  const unpackedBytes = await countBytes(workDir);

  if (unpackedBytes > MAX_UNPACKED_BYTES) {
    // Clean up
    await fs.rm(workDir, { recursive: true, force: true });
    throw new IngestError(
      "INGEST_TOO_LARGE",
      `Package ${name}@${version} unpacked size (${unpackedBytes} bytes) exceeds 25 MB limit`,
    );
  }

  return { dir: workDir, unpackedBytes };
}

async function countBytes(dir: string): Promise<number> {
  let total = 0;
  async function walk(d: string) {
    const entries = await fs.readdir(d, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        const stat = await fs.stat(full);
        total += stat.size;
      }
    }
  }
  await walk(dir);
  return total;
}
