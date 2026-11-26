import path from "path";
import fs from "fs/promises";
import type { ResurrectionReport, ChangelogEntry } from "../types";
import { saveArtifact } from "../db/repository";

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
  const artifactDir = path.join(process.cwd(), "work", jobId, "artifacts");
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

  // bundle.tar.gz — simple tar
  const bundlePath = path.join(artifactDir, "bundle.tar.gz");
  await createBundle(artifactDir, bundlePath, patchContent);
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
    `**Tests:** ${report.testCountBefore} → ${report.testCountAfter}`,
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

async function createBundle(dir: string, outPath: string, patchContent: string): Promise<void> {
  // For now write a simple JSON bundle since tar is complex on Windows
  const files: Record<string, string> = {};

  try {
    const entries = await fs.readdir(dir);
    for (const entry of entries) {
      if (entry === "bundle.tar.gz") continue;
      const content = await fs.readFile(path.join(dir, entry), "utf8").catch(() => "[binary]");
      files[entry] = content;
    }
    if (patchContent) files["changes.patch"] = patchContent;
  } catch {
    // ignore
  }

  // Write as tar-like JSON (real tar would need a native module)
  await fs.writeFile(outPath, JSON.stringify(files, null, 2));
}
