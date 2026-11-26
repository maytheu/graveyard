/**
 * Seed script — populate SQLite with corpus jobs for DEMO_MODE.
 */
import path from "path";
import fs from "fs";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db } from "../src/lib/db/client";
import {
  createJob,
  saveSnapshot,
  saveAutopsy,
  savePlan,
  appendEvent,
  updateJobVerdict,
  updateJobStatus,
  saveArtifact,
} from "../src/lib/db/repository";

const CORPUS_DIR = path.join(process.cwd(), "corpus");
const MIGRATIONS = path.join(process.cwd(), "src/lib/db/migrations");

interface CorpusEntry {
  pkg: string;
  version: string;
  verdict: "REVIVED" | "PARTIAL" | "BLOCKED";
  rotBefore: number;
  rotAfter: number;
  cause: string;
  score: number;
}

const CORPUS: CorpusEntry[] = [
  {
    pkg: "left-pad",
    version: "1.3.0",
    verdict: "REVIVED",
    rotBefore: 72,
    rotAfter: 35,
    cause: "abandoned",
    score: 72,
  },
  {
    pkg: "node-uuid",
    version: "1.4.8",
    verdict: "PARTIAL",
    rotBefore: 85,
    rotAfter: 60,
    cause: "deprecated",
    score: 85,
  },
  {
    pkg: "request",
    version: "2.88.2",
    verdict: "BLOCKED",
    rotBefore: 91,
    rotAfter: 91,
    cause: "vulnerable",
    score: 91,
  },
];

async function seed() {
  console.log("Running migrations...");
  await migrate(db, { migrationsFolder: MIGRATIONS });
  console.log("Migrations done.");

  for (const entry of CORPUS) {
    console.log(`Seeding ${entry.pkg}@${entry.version}...`);

    const job = await createJob(entry.pkg, entry.version);

    // Registry snapshot
    const registryJson = JSON.stringify({
      meta: {
        name: entry.pkg,
        version: entry.version,
        publishDate: "2019-01-01T00:00:00.000Z",
        weeklyDownloads: 1000,
        license: "MIT",
        deprecated: entry.cause === "deprecated",
        unpackedSize: 50000,
      },
    });
    await saveSnapshot(job.id, registryJson, 50000, "MIT");

    // Autopsy
    const autopsy = {
      score: { total: entry.score, breakdown: { age: 0.9, vuln: 0.5, deps: 0.3, tests: 0.6, repo: 0.0 } },
      cause: entry.cause,
      evidence: [{ kind: "field", note: `Corpus demo: ${entry.cause}` }],
      apiHash: "deadbeef" + entry.pkg,
      apiSymbols: [{ name: "default", kind: "FunctionDeclaration", signature: "function default()" }],
      deps: { total: 5, deprecated: 1, advisoryCount: 0, highestSeverity: null },
      advisories: [],
    };
    await saveAutopsy(job.id, JSON.stringify(autopsy), autopsy.apiHash, JSON.stringify(autopsy.apiSymbols));

    // Plan
    const plan = {
      jobId: job.id,
      allowHighRisk: false,
      steps: [
        {
          id: job.id + "-step-1",
          type: "metadata",
          risk: "low",
          evidence: [{ kind: "field", note: "Missing license" }],
          rationale: "Add MIT license metadata",
          advisory: false,
          status: entry.verdict === "BLOCKED" ? "blocked" : "applied",
        },
      ],
    };
    await savePlan(job.id, JSON.stringify(plan), false);

    // Events
    await appendEvent(job.id, "stage", { stage: "ingesting" });
    await appendEvent(job.id, "ingested", { version: entry.version });
    await appendEvent(job.id, "stage", { stage: "autopsying" });
    await appendEvent(job.id, "autopsied", { score: entry.score, cause: entry.cause });
    await appendEvent(job.id, "stage", { stage: "planning" });
    await appendEvent(job.id, "planned", { stepCount: 1 });
    await appendEvent(job.id, "stage", { stage: "reporting" });
    await appendEvent(job.id, "done", { verdict: entry.verdict, rotBefore: entry.rotBefore, rotAfter: entry.rotAfter });

    // Artifacts
    const artifactDir = path.join(process.cwd(), "work", job.id, "artifacts");
    fs.mkdirSync(artifactDir, { recursive: true });

    const reportJson = JSON.stringify({
      jobId: job.id,
      pkg: entry.pkg,
      version: entry.version,
      verdict: entry.verdict,
      rotBefore: entry.rotBefore,
      rotAfter: entry.rotAfter,
      advisoryCountBefore: 0,
      advisoryCountAfter: 0,
      testCountBefore: 0,
      testCountAfter: 2,
      changelog: [
        {
          stepId: job.id + "-step-1",
          change: "Updated package metadata",
          reason: "Missing license field",
          evidence: [{ kind: "field", note: "Missing license" }],
        },
      ],
      apiCompatible: true,
    });

    const reportMd = `# Graveyard Report — ${entry.pkg}@${entry.version}\n\n**Verdict:** ${entry.verdict}\n**Rot:** ${entry.rotBefore} → ${entry.rotAfter}\n`;

    fs.writeFileSync(path.join(artifactDir, "report.json"), reportJson);
    fs.writeFileSync(path.join(artifactDir, "report.md"), reportMd);
    fs.writeFileSync(path.join(artifactDir, "changes.patch"), `--- a/package.json\n+++ b/package.json\n@@ -1,4 +1,5 @@\n {\n   "name": "${entry.pkg}",\n+  "license": "MIT"\n }\n`);
    fs.writeFileSync(path.join(artifactDir, "bundle.tar.gz"), JSON.stringify({ "report.json": reportJson }));

    await saveArtifact(job.id, "report.json", path.join(artifactDir, "report.json"));
    await saveArtifact(job.id, "report.md", path.join(artifactDir, "report.md"));
    await saveArtifact(job.id, "changes.patch", path.join(artifactDir, "changes.patch"));
    await saveArtifact(job.id, "bundle.tar.gz", path.join(artifactDir, "bundle.tar.gz"));

    await updateJobVerdict(job.id, entry.verdict, entry.rotBefore, entry.rotAfter);

    console.log(`  ✓ ${entry.pkg} → ${entry.verdict} (job ${job.id})`);
  }

  console.log("\nCorpus seeded successfully. Run `pnpm dev` to explore.");
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
