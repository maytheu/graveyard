/**
 * Demo seeder — runs the real pipeline on a small curated set so a fresh
 * database has genuine jobs to look at. Needs network access (npm registry,
 * OSV, npm install); nothing here is pre-baked.
 */
import path from "path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db } from "../src/lib/db/client";
import { createJob, claimJobById, getJob } from "../src/lib/db/repository";
import { runPipeline } from "../src/pipeline";

const MIGRATIONS = path.join(process.cwd(), "src/lib/db/migrations");

const DEMO_PACKAGES: Array<[name: string, version: string]> = [
  // deprecated dependency with published fixes -> real bump, real patch
  ["mkdirp", "0.5.1"],
  // ships no tests -> generated suite is the verification
  ["isarray", "0.0.1"],
  // nothing safe to change -> BLOCKED is the honest answer
  ["left-pad", "1.3.0"],
  // no tests, no repo, no license -> generated suite is the whole revival
  ["indexof", "0.0.1"],
];

async function seed() {
  await migrate(db, { migrationsFolder: MIGRATIONS });

  for (const [name, version] of DEMO_PACKAGES) {
    const created = await createJob(name, version);
    const job = await claimJobById(created.id);
    if (!job) {
      console.log(`[seed] could not claim ${name}@${version}`);
      continue;
    }
    console.log(`[seed] ${name}@${version} (${job.id})`);
    await runPipeline(job);
    const done = await getJob(job.id);
    console.log(
      `[seed] -> ${done?.verdict ?? done?.status} ${done?.rotBefore ?? "-"} -> ${done?.rotAfter ?? "-"}`,
    );
  }

  console.log("[seed] done. Run `pnpm dev` to explore.");
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});