# Kiro Usage — Graveyard

This document records how Kiro was used to build Graveyard for Kiroween 2026.

## Spec-driven development

The entire project was built using Kiro's spec-driven workflow. The spec lives at `.kiro/specs/graveyard/` (or in the root `.md` files):

- `requirements.md` — 8 requirement groups (R1–R8) with acceptance criteria
- `design.md` — Architecture, data model, pipeline, scoring formula, correctness properties
- `tasks.md` — 35 implementation tasks across 8 phases, each with a Definition of Done
- `structure.md` — Source layout and dependency direction rules

The spec defined correctness properties P1–P9 before a single line of implementation was written. This meant tests could be written from the spec, not retrofitted from code.

## Steering files

Steering docs carry invariants that apply on every turn:

- `product.md` — Voice, principles, non-goals (always included)
- `tech.md` — Stack, commands, naming conventions, type invariants (always included)
- `structure.md` — Directory layout, dependency direction, files that must stay small (always included)
- `kiroween-rules.md` — Submission requirements, non-negotiables (always included)

The steering meant every code generation turn respected constraints like "no untrusted code outside `lib/sandbox`" and "every evidence ref before persisting a changelog entry" without re-stating them.

## Hooks

Five hooks defined in `.kiro/hooks/`:

1. **On save of `src/lib/autopsy/**`** → runs `pnpm vitest run tests/property/score` immediately, catching regressions to the deterministic scoring core.
2. **On save of `src/lib/llm/prompts/**`** → runs golden tests to catch prompt regressions.
3. **On agent stop** → runs `pnpm lint && pnpm typecheck` so type errors surface before the session ends.
4. **Manual: "Seed demo corpus"** → runs `pnpm seed` to reload corpus packages.
5. **On save of spec files** → asks the agent to re-check task traceability.

## Property-based testing (fast-check)

Nine properties cover the invariants from `design.md`:

- **P1–P3** in `tests/property/score.test.ts`: Decay Score range, monotonicity, determinism
- **P4** in `tests/property/plan.test.ts`: Plan ordering is total and stable
- **P7** in `tests/property/plan.test.ts`: Every plan step has evidence
- **P9** in `tests/property/sandbox.test.ts`: Redacted logs never leak secrets

Properties run in CI and are hooked to file saves in the autopsy module.

## Custom agents

A `context-gatherer` sub-agent was used to map the dependency graph between `lib/autopsy`, `lib/plan`, `lib/sandbox`, and `lib/verify` before implementing the pipeline, ensuring the dependency direction rule (autopsy → db, never app → autopsy) was respected from the start.

## MCP

The npm registry and OSV advisory data sources were accessed via fetch inside `lib/registry/npm.ts` and `lib/registry/osv.ts`. These are thin, zod-validated boundary clients — all responses are validated before entering the type system.

## Skills used

- `/ask-matt` — routed to the right skill for this multi-session build
- `/implement` — drove each phase task by task
- `tdd` — red-green per unit and property test

## Key design decisions captured in spec

The spec records decisions like:
- LLM is advisory only (rationale text, test generation) — the rules engine decides what to change
- `better-sqlite3` → `@libsql/client` pivot (Windows dev machine, no C++ build tools)
- Subprocess sandbox mode as default (Docker not guaranteed on dev hosts)
- Evidence-or-nothing changelog: missing evidence is a build failure, not a warning

Each of these was reasoned through in the spec before implementation, reducing backtracking.
