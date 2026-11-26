import { describe, it, expect, beforeAll } from "vitest";
import { createJob, getJob } from "@/lib/db/repository";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db } from "@/lib/db/client";
import path from "path";

beforeAll(async () => {
  // Run migrations in-memory for tests
  process.env.DATABASE_URL = "file::memory:?cache=shared";
  const migrationsFolder = path.join(process.cwd(), "src/lib/db/migrations");
  await migrate(db, { migrationsFolder });
});

describe("DB repository", () => {
  it("creates and reads back a job", async () => {
    const job = await createJob("left-pad", "1.3.0");
    expect(job.id).toBeTruthy();
    expect(job.pkg).toBe("left-pad");
    expect(job.version).toBe("1.3.0");
    expect(job.status).toBe("queued");

    const fetched = await getJob(job.id);
    expect(fetched).not.toBeNull();
    expect(fetched?.id).toBe(job.id);
  });
});
