import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  primaryKey,
} from "drizzle-orm/sqlite-core";

export const jobs = sqliteTable("jobs", {
  id: text("id").primaryKey(),
  pkg: text("pkg").notNull(),
  version: text("version").notNull(),
  packageManager: text("package_manager").notNull().default("npm"),
  status: text("status").notNull().default("queued"),
  stage: text("stage").notNull().default("queued"),
  verdict: text("verdict"),
  rotBefore: integer("rot_before"),
  rotAfter: integer("rot_after"),
  error: text("error"),
  createdAt: integer("created_at")
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer("updated_at")
    .notNull()
    .default(sql`(unixepoch())`),
  claimedAt: integer("claimed_at"),
});

export const snapshots = sqliteTable("snapshots", {
  jobId: text("job_id").primaryKey(),
  registryJson: text("registry_json").notNull(),
  unpackedBytes: integer("unpacked_bytes").notNull(),
  license: text("license").notNull(),
});

export const autopsies = sqliteTable("autopsies", {
  jobId: text("job_id").primaryKey(),
  json: text("json").notNull(),
  apiHash: text("api_hash").notNull(),
  apiJson: text("api_json").notNull(),
});

export const plans = sqliteTable("plans", {
  jobId: text("job_id").primaryKey(),
  json: text("json").notNull(),
  allowHighRisk: integer("allow_high_risk").notNull().default(0),
});

export const runs = sqliteTable("runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  jobId: text("job_id").notNull(),
  stepId: text("step_id").notNull(),
  attempt: integer("attempt").notNull(),
  command: text("command").notNull(),
  exitCode: integer("exit_code").notNull(),
  logPath: text("log_path").notNull(),
  ok: integer("ok").notNull(),
});

export const artifacts = sqliteTable(
  "artifacts",
  {
    jobId: text("job_id").notNull(),
    kind: text("kind").notNull(),
    path: text("path").notNull(),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.kind] })],
);

export const events = sqliteTable(
  "events",
  {
    jobId: text("job_id").notNull(),
    seq: integer("seq").notNull(),
    type: text("type").notNull(),
    payload: text("payload").notNull(),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.seq] })],
);
