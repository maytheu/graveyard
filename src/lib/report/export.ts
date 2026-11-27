import path from "path";
import fs from "fs/promises";
import type { ResurrectionReport, ChangelogEntry } from "../types";
import { saveArtifact } from "../db/repository";
import { workPath } from "../paths";

/**
 * Emit all report artifacts:
 * - report.json
 * - report.md
 * - changes.patch (unified diff)
 * - bundle.tar.gz
 */
export async function exportArtifacts(
  jobId: string,
  report: ResurrectionReport,
  patchContent: string,
): Promise<void> {
  const artifactDir = workPath(jobId, "artifacts");
  await fs.mkdir(artifactDir, { recursive: true });

  // report.json
  const jsonPath = path.join(artifactDir, "report.json");
  await fs.writeFile(jsonPath, JSON.stringify(report, null, 2));
  await saveArtifact(jobId, "report.json", jsonPath);

  // report.md
  const mdPath = path.join(artifactDir, "report.md");
  await fs.writeFile(mdPath, buildMarkdownReport(report));
  await saveArtifact(jobId, "report.md", mdPath);

  // changes.patch
  if (patchContent) {
    const patchPath = path.join(artifactDir, "changes.patch");
    await fs.writeFile(patchPath, patchContent);
    await saveArtifact(jobId, "changes.patch", patchPath);
  }

  // bundle.tar.gz — real gzip archive of the report artifacts
  const bundlePath = path.join(artifactDir, "bundle.tar.gz");
  await createBundle(artifactDir, bundlePath);
  await saveArtifact(jobId, "bundle.tar.gz", bundlePath);
}

function buildMarkdownReport(report: ResurrectionReport): string {
  const lines = [
    `# Graveyard Report — ${report.pkg}@${report.version}`,
    ``,
    `**Verdict:** ${report.verdict}`,
    `**Rot score:** ${report.rotBefore} → ${report.rotAfter}`,
    `**API compatible:** ${report.apiCompatible ? "Yes" : "No"}`,
    `**Advisories:** ${report.advisoryCountBefore} → ${report.advisoryCountAfter}`,
    `**Test files:** ${report.testCountBefore} → ${report.testCountAfter}`,
    ``,
    `## Changelog`,
    ``,
  ];

  for (const entry of report.changelog) {
    lines.push(`### ${entry.change}`);
    lines.push(`**Reason:** ${entry.reason}`);
    lines.push(`**Evidence:**`);
    for (const ref of entry.evidence) {
      lines.push(`- ${ref.kind}${ref.id ? ` (${ref.id})` : ""}: ${ref.note}${ref.url ? ` — [link](${ref.url})` : ""}`);
    }
    lines.push(``);
  }

  return lines.join("\n");
}

async function createBundle(dir: string, outPath: string): Promise<void> {
  const { create } = await import("tar");
  const entries: string[] = [];
  for (const name of ["report.json", "report.md", "changes.patch"]) {
    try {
      await fs.access(path.join(dir, name));
      entries.push(name);
    } catch {
      // absent for this job
    }
  }
  if (entries.length === 0) return;
  await create({ gzip: true, file: outPath, cwd: dir, portable: true }, entries);
}
