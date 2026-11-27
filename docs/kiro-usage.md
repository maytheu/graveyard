# Kiro Usage — Graveyard

How Kiro was used to build Graveyard for Kiroween 2026. Everything listed here
exists in the repository; nothing is aspirational.

## Spec-driven development

The build started from a written spec, before implementation:

- `.kiro/specs/graveyard/requirements.md` — 8 requirement groups (R1–R8) with
  acceptance criteria, including the verdict semantics and the "evidence or
  nothing" changelog rule
- `.kiro/specs/graveyard/design.md` — architecture, data model, pipeline stages,
  the decay formula, and correctness properties P1–P9
- `.kiro/specs/graveyard/tasks.md` — phased task list (0–7) with a definition of
  done per task and an explicit cut list

The correctness properties were written before the code, which is why the
property tests assert the spec's invariants rather than the implementation's
current behaviour.

## Steering

Steering docs in `.kiro/steering/` carried the invariants into every generation
turn:

- `product.md` — voice, principles, non-goals ("no invented licenses", "honest
  PARTIAL")
- `tech.md` — stack, commands, type invariants (zod at boundaries, no `any`)
- `structure.md` — dependency direction between `lib/*` modules and the pipeline
- `kiroween-rules.md` — submission requirements, `.kiro/` must be committed

## Hooks

Three hooks in `.kiro/hooks/`:

1. `autopsy-property-tests.json` — on save under `src/lib/autopsy/`, run the
   scoring and API-surface property tests
2. `lint-typecheck-on-stop.json` — on agent stop, run `pnpm lint` and
   `pnpm typecheck`
3. `seed-demo-corpus.json` — manual hook that runs `pnpm seed` (the real
   pipeline on four small packages)

## Property-based testing (fast-check)

Nine properties (`tests/property/`) plus unit tests, all run by `pnpm test`:

| Property | File | Asserts |
|---|---|---|
| P1 | `score.test.ts` | Decay Score stays within 0–100 |
| P2 | `score.test.ts` | Decay Score is non-decreasing with package age |
| P3 | `score.test.ts` | Decay Score is deterministic for a fixed input |
| P4 | `plan.test.ts` | Plan ordering is total and stable |
| P5 | `plan-idempotent.test.ts` | Same autopsy yields the same plan, regardless of advisory order |
| P6 | `api-surface.test.ts` | API diff reports a change iff the symbol set changes |
| P7 | `plan.test.ts` | Every plan step carries evidence |
| P8 | `plan-idempotent.test.ts`, `unit/osv.test.ts` | A proposed fix is always above the installed version; the plan targets the highest fix at non-high risk |
| P9 | `sandbox.test.ts` | Redacted logs never leak registered secrets |

## What Kiro did, and what was hardened

Kiro CLI generated the project from the spec: schema, registry clients, scoring,
plan rules, sandbox runner, worker, API routes, and the UI. That first pass
passed its tests, but a review of the pipeline found steps that reported success
without touching files, invented license/repository values, and recomputed the
"after" score from the same snapshot.

Those paths were rewritten to do real work:

- OSV advisories are resolved to real fixed versions (querybatch returns ids
  only, so details are fetched from `/v1/vulns/{id}`)
- dependency bumps edit `package.json`, install, and run the suite, rolling back
  on failure
- the generated suite is executed with Vitest before it counts; a failing suite
  is discarded
- the after-score is recomputed from the modified tree, and the gate can return
  BLOCKED or PARTIAL
- changelog entries come only from applied steps, with their evidence refs

## MCP and the LLM

No MCP servers are configured for this repository. The npm and OSV clients are
plain `fetch` calls with zod validation at the boundary. The LLM adapter
defaults to `none`; when a provider is configured it can rewrite plan rationales
and draft the test suite, but it never chooses which steps run. A drafted suite
only counts after Vitest executes it successfully.

## Skills and agents

Implementation ran through Kiro CLI sessions against `tasks.md`, phase by phase,
with the property tests as the feedback loop. No custom agents were used.