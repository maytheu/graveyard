// Domain types — one export per concept, no I-prefixes

export type JobStatus = "queued" | "running" | "done" | "failed" | "refused";
export type JobStage =
  | "queued"
  | "ingesting"
  | "autopsying"
  | "planning"
  | "reviving"
  | "verifying"
  | "reporting"
  | "done";

export type Verdict = "REVIVED" | "PARTIAL" | "BLOCKED";

export type PackageManager = "npm" | "yarn" | "pnpm";

export type CauseOfDeath =
  | "abandoned"
  | "deprecated"
  | "vulnerable"
  | "untested"
  | "archived"
  | "healthy";

export type StepType =
  | "dep-upgrade"
  | "vuln-fix"
  | "metadata"
  | "test-gen"
  | "types"
  | "modernize";

export type StepRisk = "low" | "medium" | "high";
export type StepStatus = "pending" | "applied" | "blocked" | "advisory" | "skipped";

export type AdvisorySeverity = "critical" | "high" | "medium" | "low" | "unknown";

// Evidence reference
export interface EvidenceRef {
  kind: "cve" | "advisory" | "deprecation" | "test" | "registry" | "field";
  id?: string;
  url?: string;
  note: string;
}

// Decay score breakdown
export interface DecayBreakdown {
  age: number;
  vuln: number;
  deps: number;
  tests: number;
  repo: number;
}

export interface DecayScore {
  total: number; // 0–100 integer
  breakdown: DecayBreakdown;
}

// Autopsy result
export interface Advisory {
  id: string;
  severity: AdvisorySeverity;
  summary: string;
  url?: string;
  type?: string;
  /** Dependency the advisory applies to; set when found via dependency scan. */
  package?: string;
  /** Lowest version that resolves the advisory, when OSV reports one. */
  fixedVersion?: string;
}

export interface DependencyInventory {
  total: number;
  deprecated: number;
  advisoryCount: number;
  highestSeverity: AdvisorySeverity | null;
}

export interface ApiSymbol {
  name: string;
  kind: string;
  signature: string;
}

export interface AutopsyResult {
  score: DecayScore;
  cause: CauseOfDeath;
  evidence: EvidenceRef[];
  apiHash: string;
  apiSymbols: ApiSymbol[];
  deps: DependencyInventory;
  advisories: Advisory[];
}

// Registry metadata
export interface PackageMetadata {
  name: string;
  version: string;
  publishDate: string; // ISO
  weeklyDownloads: number;
  license: string;
  deprecated: boolean;
  deprecatedMessage?: string;
  repositoryUrl?: string;
  unpackedSize: number;
  description?: string;
  homepage?: string;
  archived?: boolean;
}

// Plan step
export interface PlanStep {
  id: string;
  type: StepType;
  risk: StepRisk;
  evidence: EvidenceRef[];
  rationale: string;
  advisory: boolean;
  status: StepStatus;
  targetPackage?: string;
  targetVersion?: string;
  patch?: string; // JSON patch string
}

export interface ResurrectionPlan {
  jobId: string;
  steps: PlanStep[];
  allowHighRisk: boolean;
}

// Run record
export interface RunRecord {
  id: number;
  jobId: string;
  stepId: string;
  attempt: number;
  command: string;
  exitCode: number;
  logPath: string;
  ok: boolean;
}

// Changelog entry
export interface ChangelogEntry {
  stepId: string;
  change: string;
  reason: string;
  evidence: EvidenceRef[];
}

// Machine-readable report
export interface ResurrectionReport {
  jobId: string;
  pkg: string;
  version: string;
  verdict: Verdict;
  rotBefore: number;
  rotAfter: number;
  advisoryCountBefore: number;
  advisoryCountAfter: number;
  testCountBefore: number;
  testCountAfter: number;
  changelog: ChangelogEntry[];
  apiCompatible: boolean;
}

// Job record
export interface Job {
  id: string;
  pkg: string;
  version: string;
  packageManager: PackageManager;
  status: JobStatus;
  stage: JobStage;
  verdict: Verdict | null;
  rotBefore: number | null;
  rotAfter: number | null;
  error: string | null;
  createdAt: number;
  updatedAt: number;
  claimedAt: number | null;
}

// SSE event
export interface JobEvent {
  jobId: string;
  seq: number;
  type: string;
  payload: unknown;
}

// Typed errors
export class GraveyardError extends Error {
  constructor(
    public code: string,
    message: string,
    public detail?: unknown,
  ) {
    super(message);
    this.name = "GraveyardError";
  }
}

export class RegistryError extends GraveyardError {}
export class IngestError extends GraveyardError {}
export class SandboxError extends GraveyardError {}
export class PlanError extends GraveyardError {}
export class BudgetError extends GraveyardError {}
