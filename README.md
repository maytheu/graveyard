# 🪦 Graveyard

> Resurrect abandoned npm packages.

**Live:** https://graveyard.fly.dev — four cases already seeded.

**Graveyard** diagnoses why an npm package died, proposes an ordered repair plan, performs the safe fixes inside a sandbox, proves the result with tests, and hands back a fork with a forensic changelog.

## Problem

You've inherited a critical dependency that hasn't shipped since 2016. No maintainer, known vulnerabilities, no types. You can't replace it this quarter. You need to know why it died and whether it can be saved — and if so, what changed.

## How it works

1. Submit a package name. Graveyard fetches the metadata and tarball (no lifecycle scripts ever execute).
2. **Autopsy** — static analysis produces a Decay Score (0–100), cause of death, and dependency inventory.
3. **Plan** — deterministic rules emit ordered, evidence-backed steps (dep upgrades, metadata fixes, test generation). The LLM enriches rationale text; if it's unavailable, the plan is unchanged.
4. **Revive** — safe, low-risk steps are applied inside a sandbox that cannot write outside the job workspace, using the package manager you picked (npm by default, or yarn/pnpm).
5. **Verify** — API surface is compared before and after; the original test suite runs; a verdict is issued: `REVIVED | PARTIAL | BLOCKED`.
6. **Report** — a forensic changelog where every entry cites its evidence, plus downloadable artifacts.

## Run locally

```bash
# Prerequisites: Node 22, pnpm
pnpm install
pnpm db:migrate
pnpm dev
```

Then open [http://localhost:5001](http://localhost:5001) and submit a package name.

## Demo data

```bash
pnpm seed
```

Seeds four small packages by running the real pipeline against them — a
deprecated dependency with published fixes (`mkdirp@0.5.1`), a package with no
tests (`isarray@0.0.1`), a package with nothing safe to change
(`left-pad@1.3.0`, ends BLOCKED), and a package with no tests, no repository
and no license (`indexof@0.0.1`, ends REVIVED on a generated suite). Nothing is
pre-baked: it needs network access and finishes in a few minutes. Prefer an
empty queue when running it.

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `file:./data/graveyard.db` | LibSQL database URL |
| `WORK_DIR` | `./work` | Root for per-job workspaces and artifacts |
| `LLM_PROVIDER` | `none` | `none \| mock \| openai` — rationale text only |
| `DEMO_MODE` | — | `1` extracts from a local `corpus/<name>@<version>` when present |
| `MAX_JOBS_PER_HOUR` | `20` | Global rate limit |
| `WALL_CLOCK_MS` | `480000` | Per-job wall clock cap (8 min) |

## Commands

```bash
pnpm dev          # Next.js dev server (port 5001) + worker
pnpm test         # Vitest unit + property tests
pnpm typecheck    # tsc --noEmit
pnpm lint         # ESLint
pnpm seed         # Run the demo pipeline on four packages
```

## Deploy

```bash
docker build -t graveyard .
docker run -d --name graveyard -p 3000:3000 \
  -v graveyard-data:/data -v graveyard-work:/app/work graveyard
```

One container runs both processes (`node server.js` and `tsx src/worker.ts`), with the SQLite file on `/data` and per-job artifacts on `/app/work` so both survive container recreation. Set `OPENAI_API_KEY`/`OPENAI_BASE_URL`/`OPENAI_MODEL` to enable LLM-written rationales; everything else works without a key.

The Fly.io deploy uses the same image via `fly deploy`: one machine, one 3 GB
volume at `/data` holding both SQLite and the job workspaces (`WORK_DIR=/data/work`).

## Architecture

- **Web process** — Next.js App Router, RSC pages, SSE event streaming
- **Worker** — background pipeline, claims jobs from SQLite, the only process that touches the sandbox
- **SQLite** (via libsql/Drizzle) — single file, WAL mode, job state machine
- **Sandbox** — subprocess mode: commands run inside `work/<jobId>`, `npm install --ignore-scripts`, no lifecycle scripts, per-command timeouts, logs redacted. A container mode is on the roadmap, not implemented.

See `.kiro/specs/graveyard/design.md` for the full architecture and `docs/kiro-usage.md` for how Kiro was used in this build.

## License

MIT — see [LICENSE](LICENSE).

## Disclosure

Scaffolded with `create-next-app`. All domain logic (autopsy, scoring, plan engine, sandbox, verification, report) is original work written during the Kiroween 2026 hackathon.
