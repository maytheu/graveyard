import { eq, desc, and, isNull, lt, gte, sql } from "drizzle-orm";
import { db } from "./client";
import { jobs, snapshots, autopsies, plans, runs, artifacts, events } from "./schema";
import type { Job, JobStatus, JobStage, Verdict, PackageManager } from "../types";
import { randomUUID } from "crypto";

// ── Jobs ──────────────────────────────────────────────────────────────────────

export async function createJob(
  pkg: string,
  version: string,
  packageManager: PackageManager = "npm",
): Promise<Job> {
  const id = randomUUID();
  const now = Math.floor(Date.now() / 1000);
  await db.insert(jobs).values({
    id,
    pkg,
    version,
    packageManager,
    status: "queued",
    stage: "queued",
    createdAt: now,
    updatedAt: now,
  });
  const job = await getJob(id);
  if (!job) throw new Error("Failed to create job");
  return job;
}

export async function getJob(id: string): Promise<Job | null> {
  const rows = await db.select().from(jobs).where(eq(jobs.id, id));
  const row = rows[0];
  if (!row) return null;
  return rowToJob(row);
}

export async function findJobByPackageVersion(
  pkg: string,
  version: string,
  packageManager: PackageManager = "npm",
): Promise<Job | null> {
  const rows = await db
    .select()
    .from(jobs)
    .where(
      and(
        eq(jobs.pkg, pkg),
        eq(jobs.version, version),
        eq(jobs.packageManager, packageManager),
      ),
    );
  return rows[0] ? rowToJob(rows[0]) : null;
}

export async function countJobsCreatedSince(sinceEpochSeconds: number): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)` })
    .from(jobs)
    .where(gte(jobs.createdAt, sinceEpochSeconds));
  return Number(rows[0]?.n ?? 0);
}

export async function listJobs(limit = 50): Promise<Job[]> {
  const rows = await db
    .select()
    .from(jobs)
    .orderBy(desc(jobs.createdAt))
    .limit(limit);
  return rows.map(rowToJob);
}

/**
 * Cemetery listing: one grave per package version. Retries keep their own rows
 * (permalink, API, artifacts) but must not stack duplicate cards, and the most
 * recent run is the one the list speaks for. Same-second runs are ordered by
 * insertion so a retry always supersedes the attempt before it.
 */
export async function listCemeteryJobs(limit = 50): Promise<Job[]> {
  const rows = await db
    .select()
    .from(jobs)
    .where(
      sql`${jobs.id} IN (
        SELECT id FROM (
          SELECT id, ROW_NUMBER() OVER (
            PARTITION BY ${jobs.pkg}, ${jobs.version} ORDER BY ${jobs.createdAt} DESC, rowid DESC
          ) AS rn
          FROM ${jobs}
        ) WHERE rn = 1
      )`,
    )
    .orderBy(desc(jobs.createdAt), sql`rowid DESC`)
    .limit(limit);
  return rows.map(rowToJob);
}

export async function updateJobStatus(
  id: string,
  status: JobStatus,
  stage?: JobStage,
  extra?: Partial<typeof jobs.$inferInsert>,
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await db
    .update(jobs)
    .set({ status, stage: stage ?? undefined, updatedAt: now, ...extra })
    .where(eq(jobs.id, id));
}

export async function updateJobVerdict(
  id: string,
  verdict: Verdict,
  rotBefore: number,
  rotAfter: number,
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await db
    .update(jobs)
    .set({ verdict, rotBefore, rotAfter, status: "done", stage: "done", updatedAt: now })
    .where(eq(jobs.id, id));
}

export async function claimJob(): Promise<Job | null> {
  // Expire claims older than 10 minutes
  const expiry = Math.floor(Date.now() / 1000) - 600;
  await db
    .update(jobs)
    .set({ status: "queued", claimedAt: null })
    .where(and(eq(jobs.status, "running"), lt(jobs.claimedAt!, expiry)));

  const rows = await db
    .select()
    .from(jobs)
    .where(eq(jobs.status, "queued"))
    .orderBy(jobs.createdAt)
    .limit(1);

  if (!rows[0]) return null;
  const id = rows[0].id;
  const now = Math.floor(Date.now() / 1000);
  await db
    .update(jobs)
    .set({ status: "running", claimedAt: now, updatedAt: now })
    .where(and(eq(jobs.id, id), eq(jobs.status, "queued")));

  return getJob(id);
}

/** Claim one specific queued job (batch runners that created it themselves). */
export async function claimJobById(id: string): Promise<Job | null> {
  const now = Math.floor(Date.now() / 1000);
  await db
    .update(jobs)
    .set({ status: "running", claimedAt: now, updatedAt: now })
    .where(and(eq(jobs.id, id), eq(jobs.status, "queued")));
  const job = await getJob(id);
  return job && job.status === "running" ? job : null;
}

function rowToJob(row: typeof jobs.$inferSelect): Job {
  return {
    id: row.id,
    pkg: row.pkg,
    version: row.version,
    packageManager: (row.packageManager as PackageManager | null) ?? "npm",
    status: row.status as Job["status"],
    stage: (row.stage ?? "queued") as Job["stage"],
    verdict: (row.verdict as Verdict | null) ?? null,
    rotBefore: row.rotBefore ?? null,
    rotAfter: row.rotAfter ?? null,
    error: row.error ?? null,
    createdAt: row.createdAt ?? 0,
    updatedAt: row.updatedAt ?? 0,
    claimedAt: row.claimedAt ?? null,
  };
}

// ── Snapshots ─────────────────────────────────────────────────────────────────

export async function saveSnapshot(
  jobId: string,
  registryJson: string,
  unpackedBytes: number,
  license: string,
): Promise<void> {
  await db
    .insert(snapshots)
    .values({ jobId, registryJson, unpackedBytes, license })
    .onConflictDoUpdate({
      target: snapshots.jobId,
      set: { registryJson, unpackedBytes, license },
    });
}

export async function getSnapshot(jobId: string) {
  const rows = await db.select().from(snapshots).where(eq(snapshots.jobId, jobId));
  return rows[0] ?? null;
}

// ── Autopsies ─────────────────────────────────────────────────────────────────

export async function saveAutopsy(
  jobId: string,
  json: string,
  apiHash: string,
  apiJson: string,
): Promise<void> {
  await db
    .insert(autopsies)
    .values({ jobId, json, apiHash, apiJson })
    .onConflictDoUpdate({
      target: autopsies.jobId,
      set: { json, apiHash, apiJson },
    });
}

export async function getAutopsy(jobId: string) {
  const rows = await db.select().from(autopsies).where(eq(autopsies.jobId, jobId));
  return rows[0] ?? null;
}

// ── Plans ─────────────────────────────────────────────────────────────────────

export async function savePlan(
  jobId: string,
  json: string,
  allowHighRisk: boolean,
): Promise<void> {
  await db
    .insert(plans)
    .values({ jobId, json, allowHighRisk: allowHighRisk ? 1 : 0 })
    .onConflictDoUpdate({
      target: plans.jobId,
      set: { json, allowHighRisk: allowHighRisk ? 1 : 0 },
    });
}

export async function getPlan(jobId: string) {
  const rows = await db.select().from(plans).where(eq(plans.jobId, jobId));
  return rows[0] ?? null;
}

// ── Runs ──────────────────────────────────────────────────────────────────────

export async function saveRun(
  jobId: string,
  stepId: string,
  attempt: number,
  command: string,
  exitCode: number,
  logPath: string,
  ok: boolean,
): Promise<void> {
  await db.insert(runs).values({ jobId, stepId, attempt, command, exitCode, logPath, ok: ok ? 1 : 0 });
}

export async function getRunsForJob(jobId: string) {
  return db.select().from(runs).where(eq(runs.jobId, jobId));
}

// ── Artifacts ─────────────────────────────────────────────────────────────────

export async function saveArtifact(jobId: string, kind: string, path: string): Promise<void> {
  await db
    .insert(artifacts)
    .values({ jobId, kind, path })
    .onConflictDoUpdate({ target: [artifacts.jobId, artifacts.kind], set: { path } });
}

export async function getArtifacts(jobId: string) {
  return db.select().from(artifacts).where(eq(artifacts.jobId, jobId));
}

// ── Events ────────────────────────────────────────────────────────────────────

export async function appendEvent(
  jobId: string,
  type: string,
  payload: unknown,
): Promise<void> {
  // Get next seq
  const rows = await db
    .select({ seq: events.seq })
    .from(events)
    .where(eq(events.jobId, jobId))
    .orderBy(desc(events.seq))
    .limit(1);
  const seq = rows[0] ? rows[0].seq + 1 : 0;
  await db.insert(events).values({ jobId, seq, type, payload: JSON.stringify(payload) });
}

export async function getEvents(jobId: string, afterSeq = -1) {
  const rows = await db
    .select()
    .from(events)
    .where(and(eq(events.jobId, jobId)))
    .orderBy(events.seq);
  return rows
    .filter((r) => r.seq > afterSeq)
    .map((r) => ({
      jobId: r.jobId,
      seq: r.seq,
      type: r.type,
      payload: JSON.parse(r.payload) as unknown,
    }));
}
