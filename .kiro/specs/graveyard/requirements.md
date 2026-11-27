# Requirements — Graveyard

## Introduction

Graveyard resurrects abandoned npm packages. A user submits a package name; Graveyard fetches it, performs an autopsy (why did it die?), produces a deterministic resurrection plan, executes the safe subset inside a sandbox, verifies the result (original tests, generated tests, property-based tests, API compatibility), and emits a forensic changelog plus a downloadable fork.

The demo surface is a cemetery: one gravestone per package, decay visualised, a candle lit when a package is resurrected.

Nothing in this system may execute untrusted package code on the host.

## Glossary

- **Decay Score** — deterministic 0–100 rot metric; higher means more dead.
- **Autopsy** — static and registry analysis producing cause of death plus evidence.
- **Plan Step** — one ordered change, executable or advisory, each carrying evidence.
- **Verdict** — `REVIVED | PARTIAL | BLOCKED`, computed by the verification gate.
- **Sandbox** — isolated execution environment with no host writes and no lifecycle scripts.
- **Evidence Ref** — pointer to a CVE, deprecation notice, failing test, or registry field.
- **Corpus** — pre-cached packages shipped with the repo so the demo works offline.

## R1 — Package ingestion

**User story:** As a developer, I want to point Graveyard at a dead package, so that it can be analysed without me cloning anything.

**Acceptance criteria**

1. WHEN a user submits a `name` and optional `version`, THE SYSTEM SHALL resolve the exact version against the npm registry and persist a job record.
2. THE SYSTEM SHALL record resolved version, publish date, weekly downloads, license SPDX id, deprecated flag and message, repository URL, and unpacked size.
3. WHEN the registry returns 404, or the unpacked size exceeds 25 MB, THE SYSTEM SHALL reject with a typed error and create no job.
4. THE SYSTEM SHALL extract the tarball into a per-job workspace without executing any lifecycle script.
5. WHEN a completed job exists for the same `name@version` and `force=false`, THE SYSTEM SHALL return the existing artifact instead of re-running.
6. IF the resolved package has a published advisory of type `malware`, THEN THE SYSTEM SHALL refuse the job and state the reason.

## R2 — Autopsy

**User story:** As a developer, I want to know exactly why a package is dead, so that I can decide whether it is worth reviving.

**Acceptance criteria**

1. THE SYSTEM SHALL compute a Decay Score in `[0,100]` with a per-factor breakdown that is deterministic for a fixed input snapshot.
2. THE SYSTEM SHALL classify the primary cause of death as one of `abandoned | deprecated | vulnerable | untested | archived | healthy`, with at least one Evidence Ref.
3. THE SYSTEM SHALL enumerate the public API surface as a sorted set of `name|signature` entries and store its SHA-256 hash.
4. THE SYSTEM SHALL inventory dependencies: total count, count deprecated, count with advisories, and the highest severity found.
5. IF the package has fewer than 10 direct dependencies and no advisories and was published within 18 months, THEN THE SYSTEM SHALL classify it `healthy` and recommend no resurrection.
6. WHEN analysis completes, THE SYSTEM SHALL emit the full autopsy within 120 seconds at p95 for packages under 5 MB, making no LLM calls.

## R3 — Resurrection plan

**User story:** As a developer, I want an ordered, justified plan rather than a pile of suggestions, so that I can trust what the tool is about to change.

**Acceptance criteria**

1. THE SYSTEM SHALL produce plan steps of type `dep-upgrade | vuln-fix | metadata | test-gen | types | modernize`, each with a `risk` of `low | medium | high`.
2. THE SYSTEM SHALL attach to every step at least one Evidence Ref and a human-readable rationale.
3. WHEN no LLM is reachable, THE SYSTEM SHALL still produce a complete executable plan using rules alone.
4. THE SYSTEM SHALL order steps deterministically: ascending risk, then step type, then id.
5. IF a step is `high` risk, THEN THE SYSTEM SHALL exclude it from auto-apply unless the user explicitly enables it.
6. THE SYSTEM SHALL validate the emitted plan against a schema and reject malformed plans without persisting them.
7. THE SYSTEM SHALL mark each step `advisory` when it cannot be executed safely in a sandbox.

## R4 — Auto-revive in sandbox

**User story:** As a developer, I want the safe fixes applied and verified automatically, so that I get a working fork rather than homework.

**Acceptance criteria**

1. THE SYSTEM SHALL execute steps inside a sandbox that cannot write outside its job workspace and cannot run lifecycle scripts.
2. THE SYSTEM SHALL install dependencies with scripts disabled and audit disabled, then run tests with network access removed.
3. WHEN a step breaks the test suite, THE SYSTEM SHALL attempt at most 3 automated repairs before reverting the step and marking it `blocked` with the failing evidence.
4. THE SYSTEM SHALL enforce per-job caps: wall clock 8 minutes, 60,000 LLM tokens, 25 sandbox executions.
5. WHEN a cap is reached, THE SYSTEM SHALL stop the job, persist partial state, and return verdict `PARTIAL` rather than failing silently.
6. THE SYSTEM SHALL never execute postinstall, preinstall, or prepare scripts from a fetched package.

## R5 — Verification gate

**User story:** As a developer, I want a verdict I can act on, so that I know whether the fork is safe to depend on.

**Acceptance criteria**

1. THE SYSTEM SHALL run the package's own test suite before and after revival and record both results.
2. THE SYSTEM SHALL compare API surface hashes and treat any removed or renamed export as a breaking change.
3. IF the API surface lost an export and the user did not permit breaking changes, THEN THE SYSTEM SHALL withhold the `REVIVED` verdict.
4. THE SYSTEM SHALL generate tests for exported functions that have no coverage and report how many were added.
5. THE SYSTEM SHALL generate property-based tests for exported functions whose parameters are primitives, asserting that valid inputs do not throw unless `@throws` is documented.
6. THE SYSTEM SHALL return `REVIVED` only when all applied steps verify, the API is compatible, and `rot_after < rot_before`; otherwise `PARTIAL`; otherwise `BLOCKED` when no step verified.

## R6 — Forensic changelog and artifacts

**User story:** As a developer, I want to see exactly what changed and why, so that I can review the fork in minutes instead of hours.

**Acceptance criteria**

1. THE SYSTEM SHALL emit a changelog entry per applied change containing the change, its reason, and its Evidence Refs.
2. THE SYSTEM SHALL emit a machine-readable report with Decay Score before and after, advisory count before and after, and test count before and after.
3. THE SYSTEM SHALL produce a downloadable archive containing the unified diff, the report, and any generated tests.
4. THE SYSTEM SHALL render every artifact in the UI without requiring a download.
5. IF an applied change has no Evidence Ref, THEN THE SYSTEM SHALL treat that as a defect and fail its own self-check.

## R7 — Cemetery UI

**User story:** As a visitor, I want the tool's output to be legible at a glance, so that I understand the state of a package in seconds.

**Acceptance criteria**

1. THE SYSTEM SHALL list packages with a visual decay representation, verdict, and score, sortable by score and by recency.
2. WHEN a job is running, THE SYSTEM SHALL stream stage progress to the browser in real time.
3. THE SYSTEM SHALL provide a detail view with autopsy, plan, step timeline, diff, test results, and changelog.
4. THE SYSTEM SHALL provide a permalink for every completed resurrection.
5. THE SYSTEM SHALL support keyboard navigation and respect `prefers-reduced-motion`.
6. THE SYSTEM SHALL meet WCAG 2.1 AA contrast and label every non-text indicator for assistive technology.
7. WHEN a job fails or a view is empty, THE SYSTEM SHALL show a recovery action rather than a dead end.

## R8 — Safety, cost, and demo reliability

**User story:** As the operator, I want the system to be safe and demonstrable under pressure, so that nothing bad happens on stage.

**Acceptance criteria**

1. THE SYSTEM SHALL run all untrusted code in a sandbox and SHALL NOT execute it in the web process.
2. THE SYSTEM SHALL refuse packages whose license forbids redistribution of a modified fork, and SHALL record the license for every accepted package.
3. THE SYSTEM SHALL enforce a global job rate limit and a global token budget, both configurable by environment variable.
4. WHEN `DEMO_MODE=1`, THE SYSTEM SHALL serve the pre-cached Corpus and make no outbound network or LLM calls.
5. THE SYSTEM SHALL complete a cached-job demo flow in under 20 seconds without network access.
6. THE SYSTEM SHALL log every sandbox command with job id for audit.
