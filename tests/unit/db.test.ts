import { describe, it, expect, beforeAll } from "vitest";
import { createJob, getJob, listCemeteryJobs } from "@/lib/db/repository";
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
    expect(job.packageManager).toBe("npm");
    expect(job.status).toBe("queued");

    const fetched = await getJob(job.id);
    expect(fetched).not.toBeNull();
    expect(fetched?.id).toBe(job.id);
  });

  it("stores a non-default package manager", async () => {
    const job = await createJob("isarray", "0.0.1", "yarn");
    expect(job.packageManager).toBe("yarn");
    expect((await getJob(job.id))?.packageManager).toBe("yarn");
  });

  it("lists one grave per package version, keeping the latest run", async () => {
    const first = await createJob("dup-pkg", "1.0.0");
    const retry = await createJob("dup-pkg", "1.0.0");
    const otherVersion = await createJob("dup-pkg", "1.1.0");
    const otherPackage = await createJob("solo-pkg", "2.0.0");

    const ids = (await listCemeteryJobs(50)).map((j) => j.id);

    expect(ids).toContain(retry.id);
    expect(ids).not.toContain(first.id);
    expect(ids).toContain(otherVersion.id);
    expect(ids).toContain(otherPackage.id);

    // every run still exists by id, only the listing collapses
    expect(await getJob(first.id)).not.toBeNull();
  });
});
