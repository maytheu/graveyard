---
inclusion: always
---

# Structure — Graveyard

```
src/app/              routes only; no business logic in components
src/components/       presentational; grave-stone.tsx, decay-meter.tsx, step-timeline.tsx, diff-view.tsx
src/lib/db/           schema, migrations, repositories
src/lib/registry/     npm packument + OSV clients (thin, zod-validated)
src/lib/ingest/       fetch + extract; the only code that touches tarballs
src/lib/autopsy/      score.ts, cause.ts, api-surface.ts, deps.ts  (pure)
src/lib/plan/         rules.ts, order.ts  (pure)
src/lib/sandbox/      runner.ts, policy.ts, redact.ts  (the only code that spawns processes)
src/lib/revive/       execute.ts, repair.ts
src/lib/verify/       gate.ts, testgen.ts, pbt.ts, mutate.ts
src/lib/report/       changelog.ts, export.ts
src/lib/llm/          adapter.ts, prompts/*.md, providers/
src/worker.ts         pipeline loop; no HTTP
tests/                unit, property, golden, e2e
corpus/               cached jobs for DEMO_MODE
docs/kiro-usage.md    submission writeup
```

## Dependency direction

`app → lib/revive → lib/sandbox | lib/verify → lib/plan | lib/autopsy → lib/db | lib/registry`.

Nothing in `autopsy`, `plan`, or `score` may import from `app`, `sandbox`, or `llm`. This is what keeps the core deterministic and unit-testable, and it is the rule most likely to be violated by careless edits — check imports when adding code.

## Where a change goes

- New diagnosis rule → `lib/autopsy/cause.ts`, plus a fixture row.
- New plan step type → `lib/plan/rules.ts` and the zod schema and the step renderer, in that order.
- Anything that executes code → `lib/sandbox`, behind the policy interface, with an integration test.
- Anything shown to a user → a component in `src/components`, receiving plain data.

## Files that must stay small

`runner.ts` and `app/p/[id]/page.tsx` attract scope. If either passes ~250 lines, split by responsibility before adding features.
