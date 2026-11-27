# Kiro Usage — Graveyard

How Kiro was used to build Graveyard for Kiroween 2026. Every file path and
commit below exists in this repository (`maytheu/graveyard`); nothing here is
aspirational. Status as of 2026-11-28.

## Kiro surfaces: IDE vs CLI

Two surfaces carried the build, and they did different jobs.

| Surface | What it was used for | Evidence |
|---|---|---|
| Kiro IDE | The written contract: spec, steering, and hook definitions with their `PostFileSave` / `Stop` / `Manual` triggers | [`.kiro/specs/graveyard/`](../.kiro/specs/graveyard/), [`.kiro/steering/`](../.kiro/steering/), [`.kiro/hooks/`](../.kiro/hooks/) |
| Kiro CLI | Implementation sessions: multi-file edits, running the suite, typecheck and git, phase by phase from `tasks.md` | Commits [6159520](https://github.com/maytheu/graveyard/commit/6159520), [ba098e5](https://github.com/maytheu/graveyard/commit/ba098e5), [96f4f24](https://github.com/maytheu/graveyard/commit/96f4f24), [da003ba](https://github.com/maytheu/graveyard/commit/da003ba) |

The difference that mattered: the IDE surfaces are where the contract was
written and read; the CLI is where it was enforced. A CLI session could change
code, run `pnpm test`, read the failure, patch, and commit without a human
copy-pasting logs between steps. That terminal feedback loop is what made the
spec-first workflow practical rather than aspirational.

The spec was present from the first code commit (6159520, where the spec files
sat at the repo root) and was moved under `.kiro/` in
[b380c82](https://github.com/maytheu/graveyard/commit/b380c82) so Kiro picks it
up automatically.

## Custom agents

None. There is no `.kiro/agents/` directory and no custom agent definitions.
Each phase ran as a single default agent session scoped by `tasks.md` and the
steering docs — the phase boundary, not an agent persona, is what limited the
blast radius of a turn.

## Agent hooks

Three hooks are committed (the design proposed five; see the note below):

| File | Trigger | Action |
|---|---|---|
| [`autopsy-property-tests.json`](../.kiro/hooks/autopsy-property-tests.json) | `PostFileSave` under `src/lib/autopsy/` | `pnpm vitest run tests/property/score.test.ts tests/property/api-surface.test.ts` |
| [`lint-typecheck-on-stop.json`](../.kiro/hooks/lint-typecheck-on-stop.json) | `Stop` | `pnpm lint && pnpm typecheck` |
| [`seed-demo-corpus.json`](../.kiro/hooks/seed-demo-corpus.json) | `Manual` | `pnpm seed` — the real pipeline on four small packages |

The two PowerShell portability fixes are their own commits:
[99d49a5](https://github.com/maytheu/graveyard/commit/99d49a5) and
[827105e](https://github.com/maytheu/graveyard/commit/827105e) (absolute path,
then `powershell -Command` with `Set-Location`, so the hook cwd is reliable).

Two hooks from the design were not kept: the golden-tests-on-prompt-save hook
was deleted in [5d0f0fc](https://github.com/maytheu/graveyard/commit/5d0f0fc)
after its golden-fixture directory went empty, and the spec-traceability hook
was never created. The remaining three are the ones that actually run.

## Spec-driven development, not vibe coding

The contract was written down before it was argued with:

- [`requirements.md`](../.kiro/specs/graveyard/requirements.md) — R1–R8 with
  acceptance criteria, including verdict semantics and the evidence-or-nothing
  changelog rule
- [`design.md`](../.kiro/specs/graveyard/design.md) — architecture, data model,
  pipeline stages, decay formula, correctness properties P1–P9 and the verdict
  table
- [`tasks.md`](../.kiro/specs/graveyard/tasks.md) — phases 0–7, a Definition of
  Done per task, and an explicit cut list

Work proceeded task by task with one commit per phase-sized slice. When a review
of the pipeline found steps that reported success without touching files, the
fix landed as its own commit with new properties: 4 review findings plus P5, P6
and P8 in [ba098e5](https://github.com/maytheu/graveyard/commit/ba098e5) (36
tests at that point, 49 today). When a surface turned out to be dead, it was
removed in [5d0f0fc](https://github.com/maytheu/graveyard/commit/5d0f0fc)
rather than left in the tree.

## Steering

Four steering docs carried the invariants into every generation turn:

- [`product.md`](../.kiro/steering/product.md) — voice, principles, non-goals
  ("no invented licenses", "honest PARTIAL")
- [`tech.md`](../.kiro/steering/tech.md) — stack, commands, type invariants
  (zod at boundaries, no `any`)
- [`structure.md`](../.kiro/steering/structure.md) — dependency direction
  between `lib/*` modules and the pipeline
- [`kiroween-rules.md`](../.kiro/steering/kiroween-rules.md) — submission
  requirements and the `.kiro/` must-be-committed rule

## MCP

No MCP servers are configured for this repository. The two external services
are narrow REST endpoints — the npm registry and OSV — so they are plain
`fetch` calls with zod validation at the boundary
([`registry/npm.ts`](../src/lib/registry/npm.ts),
[`registry/osv.ts`](../src/lib/registry/osv.ts)). A typed client was smaller
than standing up an MCP server, and it keeps the test suite network-free.

## Property-based testing (fast-check)

Nine properties in [`tests/property/`](../tests/property/), plus unit tests —
**49 tests in 11 files**, all run by `pnpm test` and by the `ci` job in
[`.github/workflows/ci.yml`](../.github/workflows/ci.yml):

| Property | File | Asserts |
|---|---|---|
| P1 | [`score.test.ts`](../tests/property/score.test.ts) | Decay Score stays within 0–100 |
| P2 | [`score.test.ts`](../tests/property/score.test.ts) | Decay Score is non-decreasing with package age |
| P3 | [`score.test.ts`](../tests/property/score.test.ts) | Decay Score is deterministic for a fixed input |
| P4 | [`plan.test.ts`](../tests/property/plan.test.ts) | Plan ordering is total and stable |
| P5 | [`plan-idempotent.test.ts`](../tests/property/plan-idempotent.test.ts) | Same autopsy yields the same plan, regardless of advisory order |
| P6 | [`api-surface.test.ts`](../tests/property/api-surface.test.ts) | API diff reports a change iff the symbol set changes |
| P7 | [`plan.test.ts`](../tests/property/plan.test.ts) | Every plan step carries evidence |
| P8 | [`plan-idempotent.test.ts`](../tests/property/plan-idempotent.test.ts), [`unit/osv.test.ts`](../tests/unit/osv.test.ts) | A proposed fix is always above the installed version; the plan targets the highest fix at non-high risk |
| P9 | [`sandbox.test.ts`](../tests/property/sandbox.test.ts) | Redacted logs never leak registered secrets |

The unit suite pins the verdict table in
[`tests/unit/gate.test.ts`](../tests/unit/gate.test.ts) (six cases:
REVIVED, PARTIAL ×3, BLOCKED ×2) and the six causes of death in
[`tests/unit/cause.test.ts`](../tests/unit/cause.test.ts).

## Kiro powers

No Kiro powers were installed. Powers bundle MCP servers and steering for a
domain; this project's external dependencies are two REST APIs and a local
subprocess sandbox, so plain `fetch` plus the hooks above covered the same
ground without an extra runtime surface.

## What Kiro generated, and what was hardened

Kiro CLI generated the project from the spec: schema, registry clients, scoring,
plan rules, sandbox runner, worker, API routes, and the UI. That first pass
passed its tests, but a review of the pipeline found steps that reported success
without touching files, invented license/repository values, and recomputed the
"after" score from the same snapshot.

Those paths were rewritten to do real work:

- OSV advisories are resolved to real fixed versions (querybatch returns ids
  only, so details are fetched from `/v1/vulns/{id}`)
- dependency bumps edit `package.json`, install, and run the suite, restoring
  the original file on failure ([`revive/execute.ts`](../src/lib/revive/execute.ts))
- the generated suite is executed with Vitest before it counts; a failing suite
  is deleted and `package.json` restored ([`revive/tests.ts`](../src/lib/revive/tests.ts))
- the after-score is recomputed from the modified tree, and the gate can return
  BLOCKED or PARTIAL ([`verify/gate.ts`](../src/lib/verify/gate.ts))
- changelog entries come only from applied steps, and an entry without evidence
  throws ([`report/changelog.ts`](../src/lib/report/changelog.ts))

## Commit index

| Commit | What it delivered |
|---|---|
| [6159520](https://github.com/maytheu/graveyard/commit/6159520) | Phase 0–5: scaffold, autopsy, plan, sandbox, verify, report, cemetery UI |
| [b380c82](https://github.com/maytheu/graveyard/commit/b380c82) | Spec and steering moved under `.kiro/` |
| [99d49a5](https://github.com/maytheu/graveyard/commit/99d49a5), [827105e](https://github.com/maytheu/graveyard/commit/827105e) | Hook portability fixes on Windows |
| [ba098e5](https://github.com/maytheu/graveyard/commit/ba098e5) | 4 review findings fixed; P5, P6, P8 added (36 tests) |
| [5d0f0fc](https://github.com/maytheu/graveyard/commit/5d0f0fc) | Pipeline/import cleanup; dead golden hook removed |
| [910bc3a](https://github.com/maytheu/graveyard/commit/910bc3a) | Prototype themes and responsive variants |
| [96f4f24](https://github.com/maytheu/graveyard/commit/96f4f24), [c663de5](https://github.com/maytheu/graveyard/commit/c663de5) | Playwright suite; e2e job in CI |
| [da003ba](https://github.com/maytheu/graveyard/commit/da003ba) | Hourly job rate limit; seedable runtime image |
| [0b27046](https://github.com/maytheu/graveyard/commit/0b27046), [f0475e8](https://github.com/maytheu/graveyard/commit/f0475e8), [9c4e60b](https://github.com/maytheu/graveyard/commit/9c4e60b) | Fly.io deploy, single `/data` volume, live URL |
