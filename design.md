# Design — Graveyard

## Overview

Graveyard is a single Next.js application plus a background worker. The web process owns the UI, job submission, and event streaming. The worker owns the pipeline and is the only process that touches a sandbox. A deterministic rules engine decides what to change; an LLM is consulted only for prose (rationale) and for generated tests, and the system degrades to rules-only when the LLM is unavailable.

**Goal:** a package that has been dead for years comes back with passing tests, no known advisories on its direct dependencies, an unchanged public API, and a changelog that cites a source for every change.

**Non-goals:** publishing to npm, merging upstream, full semantic modernization of large frameworks, running on Windows hosts.

## Constraints

- Ship in 9 days, single developer, one demo path that cannot fail.
- Kiroween 2026 rules: public GitHub repo, `/.kiro` committed, OSI license visible in the repo About section, live URL, under-3-minute video.
- No untrusted code execution on the host, ever.
- Everything in the demo must work with `DEMO_MODE=1` and no network.

## Architecture

```
                    ┌───────────────────────────────┐
   browser  ───────▶│  Next.js app (apps/web)       │
                    │  RSC pages · SSE route        │
                    └───────────────┬───────────────┘
                                    │ SQLite (WAL)
                    ┌───────────────▼───────────────┐
                    │  worker (packages/engine)     │
                    │  pipeline state machine       │
                    └───┬─────────┬─────────┬───────┘
                        │         │         │
              ┌─────────▼──┐ ┌────▼─────┐ ┌─▼──────────┐
              │ registry   │ │ sandbox  │ │ LLM client │
              │ + OSV client│ │ runner   │ │ (adapter)  │
              └────────────┘ └──────────┘ └────────────┘
```

The worker is a separate Node process started by the same container command. Jobs are claimed from SQLite with a single-writer claim query, so no Redis is required.

## Technology choices

| Concern | Choice | Why |
|---|---|---|
| Runtime | Node 22, TypeScript 5.7 strict | Native fetch, stable permission model |
| Web | Next.js 15 App Router, React 19 | Deployable to Render/Railway as one image |
| Styling | Tailwind v4 + copied-in shadcn primitives | Fast polish, no runtime dep |
| DB | SQLite via `better-sqlite3` + Drizzle | Zero infra, single file, easy to ship a corpus |
| Schemas | `zod` | Plan/report validation is a requirement, not a nicety |
| Tarball fetch | `pacote` with `ignoreScripts: true` | No lifecycle execution during extraction |
| API surface | `ts-morph` | Signature extraction without running code |
| Advisories | OSV.dev `querybatch` | Free, no key, covers npm |
| Tests | Vitest + `fast-check` | Same runner in our repo and in the sandbox |
| LLM | Adapter: `bedrock \| openai-compatible \| mock` | Bedrock for the AWS story, mock for stage safety |
| Streaming | SSE route handler with event replay from `events` | Survives reconnect, no extra infra |

## Repository layout

```
.github/workflows/ci.yml
.kiro/specs/graveyard/{requirements,design,tasks}.md
.kiro/steering/{product,tech,structure,kiroween-rules}.md
src/
  app/
    page.tsx                    cemetery grid
    p/[id]/page.tsx             detail view
    api/jobs/route.ts           POST submit, GET list
    api/jobs/[id]/events/route.ts   SSE
    api/jobs/[id]/artifact/route.ts tar.gz download
  components/                   GraveStone, DecayMeter, StepTimeline, DiffView
  lib/db/{schema.ts,client.ts,migrations/}
  lib/registry/{npm.ts,osv.ts}
  lib/ingest/{fetch.ts,extract.ts}
  lib/autopsy/{score.ts,cause.ts,apiSurface.ts,deps.ts}
  lib/plan/{rules.ts,order.ts}
  lib/sandbox/{runner.ts,policy.ts,redact.ts}
  lib/revive/{execute.ts,repair.ts}
  lib/verify/{gate.ts,testgen.ts,pbt.ts,mutate.ts}
  lib/report/{changelog.ts,export.ts}
  lib/llm/{adapter.ts,prompts/}
  worker.ts                     pipeline loop
tests/
  unit/  property/  golden/
corpus/                         pre-cached jobs for DEMO_MODE
docs/kiro-usage.md              submission writeup
Dockerfile  LICENSE  README.md
```

## Data model

```sql
jobs(id TEXT PK, pkg TEXT, version TEXT, status TEXT, stage TEXT,
     verdict TEXT NULL, rot_before INTEGER NULL, rot_after INTEGER NULL,
     error TEXT NULL, created_at INTEGER, updated_at INTEGER,
     claimed_at INTEGER NULL);
snapshots(job_id TEXT PK, registry_json TEXT, unpacked_bytes INTEGER, license TEXT);
autopsies(job_id TEXT PK, json TEXT, api_hash TEXT, api_json TEXT);
plans(job_id TEXT PK, json TEXT, allow_high_risk INTEGER DEFAULT 0);
runs(id INTEGER PK AUTOINCREMENT, job_id TEXT, step_id TEXT, attempt INTEGER,
     command TEXT, exit_code INTEGER, log_path TEXT, ok INTEGER);
artifacts(job_id TEXT, kind TEXT, path TEXT, PRIMARY KEY(job_id, kind));
events(job_id TEXT, seq INTEGER, type TEXT, payload TEXT, PRIMARY KEY(job_id, seq));
```

`status` ∈ `queued | running | done | failed | refused`. `stage` is the pipeline stage name. Events are append-only and used to replay SSE.

## Pipeline

```
queued → ingesting → autopsying → planning → reviving → verifying → reporting → done
                            ↘ refused (malware / license / healthy)
                                              ↘ failed (any stage error)
```

Each stage writes an `events` row and updates `jobs.stage`. Stage failures are typed and never lose prior artifacts.

### Ingest

`pacote.packument` for metadata, `pacote.extract` into `work/<jobId>/src` with scripts ignored. Record the metadata snapshot; all later stages read from the snapshot, never the network, so results are reproducible.

### Autopsy

Pure functions over `(snapshot, extractedTree)`.

**Decay Score.** Five clamped sub-scores, weighted:

```
S_age   = clamp01(daysSincePublish / 1460)
S_vuln  = clamp01( Σ_v max(0.2, cvss_v / 10) / 3 )
S_deps  = clamp01( deprecatedDepts / max(1, totalDeps) * 3 )
S_tests = 1.0  no test script
        | 0.6  test script, no matching test files
        | 0.0  otherwise
S_repo  = 1.0 archived | 0.7 no repository field | 0.0 otherwise

rot = round( 40*S_age + 25*S_vuln + 15*S_deps + 10*S_tests + 10*S_repo )
```

The breakdown ships in the autopsy JSON and is displayed; the score is never a black box.

**Cause of death.** Ordered rules, first match wins: malware advisory → `deprecated` flag → archived repo → advisory count > 0 → no tests → age > 4y → `healthy`.

**API surface.** For each `.js/.ts/.d.ts` referenced by `exports`/`main`/`types`, collect exported symbols via ts-morph as `name|kind|signature`. Hash the sorted, newline-joined list.

**Dependency inventory.** Direct deps from `package.json`, advisories from OSV `querybatch`, deprecation flags from the packument.

### Plan

Rules emit candidate steps; the LLM may only rewrite rationale text.

| Rule | Step type | Risk |
|---|---|---|
| Direct dep has advisory | `vuln-fix` | high if major, else low |
| Direct dep deprecated | `dep-upgrade` | medium |
| Missing `license` field or LICENSE file | `metadata` | low |
| No `engines` or `repository` | `metadata` | low |
| Tests absent | `test-gen` | medium |
| Untyped public API | `types` | medium |
| Callback-style code, small surface | `modernize` | high, advisory |

Sort by `(risk asc, type asc, id asc)`. High-risk steps are returned but not executed unless `allow_high_risk` is set.

### Revive

Per executable step, in order:

1. Snapshot workspace (`cp -r src src.bak`) or use git worktree.
2. Apply: dependency range bump in `package.json` plus `npm install --ignore-scripts --no-audit --no-fund`, or file-level edits from a JSON patch.
3. Run `npm test` if present, else the generated suite.
4. On failure, enter repair loop (max 3 attempts, see prompt contract below), then revert and mark `blocked`.

A step is `verified` only when the post-apply suite is green and the API hash still matches.

### Sandbox policy

Two modes, selected by `SANDBOX_MODE`:

- `container` (default when Docker is available): install phase with registry-only network, test phase with `--network none`, workspace bind-mounted, `--read-only` rootfs with tmpfs `/tmp`, CPU and memory limits.
- `subprocess` (fallback): temp dir under `work/`, `npm_config_ignore_scripts=1`, test run under `node --permission` with read-only FS access to the workspace, and a pre-scan that refuses packages containing `child_process`, `process.binding`, or outbound `net` calls in install hooks.

Both modes redact environment secrets from logs. Both refuse to run if the tarball contains a `binding.gyp` requiring a native build (advisory instead).

### Verification gate

| Check | Condition | Effect |
|---|---|---|
| API compatibility | no removed/renamed exports | mandatory |
| Original suite | passes after | mandatory if suite existed |
| Generated tests | pass | mandatory for counted tests |
| PBT | pass | mandatory for counted properties |
| Decay delta | `rot_after < rot_before` | mandatory for REVIVED |

Verdict: `REVIVED` when all mandatory checks pass for all applied steps; `PARTIAL` when at least one step verified and something was blocked; `BLOCKED` otherwise.

**Test generation contract.** One LLM call per package with the exported API JSON and up to 6 source files. Output: Vitest files importing the package entry, no network, no snapshots, deterministic input. Tests are executed; a test file that fails against the original implementation is discarded.

**Mutation sanity (cuttable).** For each generated test file, apply one canned AST mutation to the implementation (`return undefined` on the first return, invert a boolean, return `null`). If the test file still passes, mark it non-discriminating and drop it. This is what separates generated noise from generated tests.

**PBT.** For exported functions with primitive parameters, build `fast-check` arbitraries from the TS types and assert no throw unless `@throws` is documented; assert determinism by calling twice with the same input and comparing.

### Report

`changelog.ts` walks `runs` plus applied patches and emits entries `{ change, reason, evidence[], stepId }`. It then self-checks: any entry without evidence is a test failure, not a warning.

Exports: `report.md`, `report.json`, `changes.patch`, `bundle.tar.gz`.

## LLM usage

| Call | When | Output | Determinism |
|---|---|---|---|
| `rationale` | plan | one paragraph per step | not required, cached per step |
| `testgen` | verify | test files | executed and filtered, so tolerated |
| `repair` | revive loop | unified diff | applied only if tests go green |

Prompts live in `lib/llm/prompts/*.md`, versioned, and are covered by golden tests over recorded responses. Provider is an interface: `complete(prompt, schema) → unknown`, validated with zod. `mock` provider replays `fixtures/llm/*.json` keyed by prompt hash so the demo is deterministic.

## Correctness properties

These are implemented with `fast-check` in `tests/property/`.

- **P1** Decay Score is always an integer in `[0,100]`.
- **P2** Decay Score is non-decreasing in days since publish, all else equal.
- **P3** Decay Score is deterministic: same snapshot in, same score out.
- **P4** Plan ordering is total and stable for the same input set.
- **P5** Applying a plan twice yields the same tree as applying it once (idempotent dep ranges).
- **P6** API surface diff reports a change if and only if the sorted symbol set differs.
- **P7** Every changelog entry has at least one evidence reference.
- **P8** Semver guard: a proposed range is never lower than the installed version's major unless the step is `high` risk.
- **P9** Sandbox command log never contains a value from the secret list.

## Error handling

| Condition | Behaviour |
|---|---|
| Registry 404 / timeout | typed error, job `failed`, no events lost |
| Tarball > 25 MB unpacked | `refused`, reason shown |
| Malware advisory | `refused`, link to advisory |
| Non-permissive license | `refused` for fork export, autopsy still shown |
| Sandbox unavailable | step marked `advisory`, verdict can still be `PARTIAL` |
| LLM unreachable or over budget | rules-only plan, no generated tests, verdict capped at `PARTIAL` |
| Job cap reached | stop, persist, `PARTIAL` |
| Worker crash mid-job | `claimed_at` lease expiry requeues once, then `failed` |

## Development workflow in Kiro

**Steering docs** carry the invariants that matter on every turn: no host execution, deterministic core, evidence-or-nothing changelog.

**Hooks to create in the Hooks panel** (do not hand-edit hook JSON):

1. On save of `src/lib/autopsy/**` → `pnpm vitest run tests/property/score`.
2. On save of `src/lib/llm/prompts/**` → `pnpm vitest run tests/golden`.
3. On agent stop → `pnpm lint && pnpm typecheck`.
4. Manual, "Seed demo corpus" → `pnpm seed`.
5. On save of `.kiro/specs/**` → ask agent to re-check task traceability.

**Spec discipline:** implement task by task, one commit per task, and only tick a task when its Definition of Done is met. When the spec and the code disagree, the spec wins or the spec is amended in the same commit.

## Deployment

Single Docker image, one process tree: `node worker.js & next start`. SQLite on a mounted volume at `/data`. Health endpoint reports queue depth and last successful job. `DEMO_MODE=1` serves corpus jobs and disables outbound calls for the stage demo.

## Risks

| Risk | Mitigation |
|---|---|
| Malicious package executes | script-disabled install, no-network test phase, pre-scan, container isolation |
| Demo fails on stage | corpus + mock LLM provider, cached artifacts, 20-second scripted path |
| API extraction misses dynamic exports | heuristic plus explicit `dynamicExports` allowlist in the report |
| Large package exceeds budget | caps produce an honest `PARTIAL` with a plan; this is a feature, not a bug |
| 9-day overrun | cut list is ordered and pre-agreed (see tasks.md) |

## Traceability to judging

| Criterion | Evidence in the build |
|---|---|
| Potential Impact | deprecation and dependency rot is measurable, the output is a usable fork, and the score is explainable |
| Technological Implementation | spec-driven build, hooks, steering, custom agents, MCP for registry access, PBT on the score and plan |
| Design | cemetery metaphor with a legible decay meter and a reading-order diff view |
| Innovation | forensic changelog with mandatory evidence, mutation-checked generated tests, deterministic-core/LLM-edge split |
| Presentation | one continuous demo: choose a gravestone, watch the autopsy, light the candle, read the changelog |
