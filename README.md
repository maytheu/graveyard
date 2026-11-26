# 🪦 Graveyard

> Resurrect abandoned npm packages.

**Graveyard** diagnoses why an npm package died, proposes an ordered repair plan, performs the safe fixes inside a sandbox, proves the result with tests, and hands back a fork with a forensic changelog.

## Problem

You've inherited a critical dependency that hasn't shipped since 2016. No maintainer, known vulnerabilities, no types. You can't replace it this quarter. You need to know why it died and whether it can be saved — and if so, what changed.

## How it works

1. Submit a package name. Graveyard fetches the metadata and tarball (no lifecycle scripts ever execute).
2. **Autopsy** — static analysis produces a Decay Score (0–100), cause of death, and dependency inventory.
3. **Plan** — deterministic rules emit ordered, evidence-backed steps (dep upgrades, metadata fixes, test generation). The LLM enriches rationale text; if it's unavailable, the plan is unchanged.
4. **Revive** — safe, low-risk steps are applied inside a sandbox that cannot write outside the job workspace.
5. **Verify** — API surface is compared before and after; the original test suite runs; a verdict is issued: `REVIVED | PARTIAL | BLOCKED`.
6. **Report** — a forensic changelog where every entry cites its evidence, plus downloadable artifacts.

## Run locally

```bash
# Prerequisites: Node 22, pnpm
pnpm install
pnpm db:migrate
pnpm dev
```

Then open [http://localhost:3000](http://localhost:3000) and submit a package name.

## Demo mode (offline)

```bash
DEMO_MODE=1 pnpm seed
DEMO_MODE=1 pnpm dev
```

Serves pre-cached corpus packages with no network or LLM calls. Completes in under 20 seconds.

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `file:./data/graveyard.db` | LibSQL database URL |
| `LLM_PROVIDER` | `none` | `none \| mock \| openai` |
| `SANDBOX_MODE` | `subprocess` | `subprocess \| container` |
| `DEMO_MODE` | — | Set to `1` for offline demo |
| `MAX_JOBS_PER_HOUR` | `20` | Global rate limit |
| `WALL_CLOCK_MS` | `480000` | Per-job wall clock cap (8 min) |

## Commands

```bash
pnpm dev          # Next.js dev server + worker
pnpm test         # Vitest unit + property + golden tests
pnpm typecheck    # tsc --noEmit
pnpm lint         # ESLint
pnpm seed         # Load corpus into SQLite
pnpm e2e          # Playwright end-to-end tests
```

## Architecture

- **Web process** — Next.js App Router, RSC pages, SSE event streaming
- **Worker** — background pipeline, claims jobs from SQLite, the only process that touches the sandbox
- **SQLite** (via libsql/Drizzle) — single file, WAL mode, job state machine
- **Sandbox** — subprocess mode: `npm install --ignore-scripts`, `node --permission` for test runs; container mode available when Docker is present

See `design.md` for the full architecture and `docs/kiro-usage.md` for how Kiro was used in this build.

## License

MIT — see [LICENSE](LICENSE).

## Disclosure

Scaffolded with `create-next-app`. All domain logic (autopsy, scoring, plan engine, sandbox, verification, report) is original work written during the Kiroween 2026 hackathon.
