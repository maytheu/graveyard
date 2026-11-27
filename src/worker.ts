/**
 * Worker — polling loop. No HTTP.
 * Claims queued jobs from SQLite and runs them through the pipeline.
 */

import path from "path";
import { claimJob } from "./lib/db/repository";
import { runPipeline, DEMO_MODE } from "./pipeline";

const POLL_INTERVAL_MS = 2000;

async function main() {
  try {
    const { migrate } = await import("drizzle-orm/libsql/migrator");
    const { db } = await import("./lib/db/client");
    const migrationsFolder = path.join(process.cwd(), "src/lib/db/migrations");
    await migrate(db, { migrationsFolder });
    console.log("[worker] DB migrations applied");
  } catch (err) {
    console.error("[worker] Migration error:", err);
  }

  console.log("[worker] Starting. DEMO_MODE=" + DEMO_MODE);

  while (true) {
    try {
      const job = await claimJob();
      if (job) {
        console.log(`[worker] Claimed job ${job.id} for ${job.pkg}@${job.version}`);
        await runPipeline(job);
      }
    } catch (err) {
      console.error("[worker] Loop error:", err);
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }
}

main().catch((err) => {
  console.error("[worker] Fatal:", err);
  process.exit(1);
});
