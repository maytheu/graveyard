---
inclusion: always
---

# Tech — Graveyard

## Stack

Node 22 · TypeScript 5.7 strict · Next.js 15 App Router · React 19 · Tailwind v4 · SQLite (`better-sqlite3` + Drizzle) · zod · ts-morph · pacote · Vitest · fast-check · Playwright.

## Commands

```
pnpm i
pnpm dev            # next dev + worker (concurrently)
pnpm test           # vitest run (unit + property + golden)
pnpm test:watch
pnpm typecheck      # tsc --noEmit
pnpm lint
pnpm seed           # load corpus into SQLite
pnpm e2e            # playwright, runs with DEMO_MODE=1
```

## Invariants (violations are review blockers)

1. Untrusted package code never runs in the web process. Only `lib/sandbox` spawns it, only with scripts disabled, only inside `work/<jobId>`.
2. No LLM call is on the critical path of a rules decision. Any prompt failure degrades, never blocks.
3. Every external response is validated with zod at the boundary. Internal code trusts its own types.
4. Time, randomness, and network are injected or recorded. Autopsy, scoring, and planning are pure functions over the snapshot.
5. All schema changes ship as a migration in the same commit as the code that needs them.

## Type and naming conventions

- Domain types live in `src/lib/types.ts`, one export per concept, no `I` prefixes.
- Pipeline stages are string-literal unions, not enums.
- Errors are typed classes with a `code` field; the API never returns bare strings.
- Files: `kebab-case`; components: `PascalCase`; DB tables: `snake_case`.

## Testing

- Unit tests next to behaviour, property tests in `tests/property`, prompt regressions in `tests/golden`.
- New pure function with a non-trivial contract gets a property, not just examples.
- Anything touching the sandbox gets an integration test that proves it fails closed.

## Environment

`DATABASE_URL`, `LLM_PROVIDER=bedrock|openai|mock|none`, `BEDROCK_MODEL_ID`, `SANDBOX_MODE=container|subprocess`, `DEMO_MODE`, `MAX_JOBS_PER_HOUR`, `TOKEN_BUDGET_PER_JOB`, `WALL_CLOCK_MS`. No secret ever reaches a log or a sandbox process.
