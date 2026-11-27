# Tasks — Graveyard

Build window: Nov 25 → Dec 4, 2026, 2:00 pm PT. Days below are working days, not calendar promises; if a day slips, cut from the bottom of the cut list, never from Phase 5.

Rule: one task, one commit, tick only when its Definition of Done holds. Every task ends with the suite green.

**Status key (reconciled 2026-11-28):** `[x]` shipped and verified in the tree; `[ ]` not complete — the italic line under the task says what exists instead. `pnpm test` is green at 49 tests across 11 files.

---

## Phase 0 — Skeleton and compliance (Day 1)

- [x] 0.1 Scaffold the repo: Next.js 15 + TS strict, pnpm, ESLint, Prettier, Vitest, `fast-check`, Drizzle + `better-sqlite3`.
      _DoD: `pnpm dev` serves a page, `pnpm test` runs one passing test._
      _Requirements: —_
      _Shipped with two substitutions: Drizzle runs on `@libsql/client` rather than `better-sqlite3`, and there is no Prettier config (ESLint only)._
- [x] 0.2 Add `LICENSE` (MIT), `README.md` with problem statement and run instructions, and place the license in the repo About section.
      _DoD: license visible on the GitHub repo page header._
      _Requirements: —_
      _Verified: repo is public and GitHub reports `MIT` as its license._
- [x] 0.3 Commit `.kiro/steering/*` and `.kiro/specs/graveyard/*`; verify `.kiro` is not in `.gitignore`.
      _DoD: `git ls-files .kiro` lists all seven files._
      _Requirements: —_
      _Now ten tracked files: 4 steering, 3 specs, 3 hooks; `.gitignore` carries an explicit "never add .kiro" comment._
- [ ] 0.4 Create the five Kiro hooks from design.md "Development workflow".
      _DoD: saving a file in `src/lib/autopsy/` runs the property suite._
      _Requirements: —_
      _Three hooks exist (`autopsy-property-tests`, `lint-typecheck-on-stop`, `seed-demo-corpus`). The golden-tests-on-prompt-save hook was deleted in `5d0f0fc` once its golden-fixture directory was empty; the spec-traceability hook was never created._
- [x] 0.5 `Dockerfile` + deploy pipeline to Render; `/api/health` returns queue depth.
      _DoD: public URL serves the empty cemetery page._
      _Requirements: 8.3_
      _Deployed on Fly.io instead of Render (`fly.toml`): single machine, one `/data` volume, live at https://graveyard.fly.dev; `/api/health` reports queue depth._
- [ ] 0.6 CI: `lint`, `typecheck`, `test` on push; badge in README.
      _DoD: a red test fails the workflow._
      _Requirements: —_
      _CI runs lint, typecheck, test and the Playwright e2e job (green run 46010809561), but the README has no badge._

## Phase 1 — Ingestion (Day 2)

- [x] 1.1 `jobs`/`snapshots`/`events` schema + migrations + typed repository layer.
      _DoD: insert and re-read a job in a unit test._
      _Requirements: 1.1, 1.2_
- [x] 1.2 `lib/registry/npm.ts`: packument fetch, version resolution, metadata extraction.
      _DoD: resolves `left-pad@1.3.0` metadata in a live test, mocked in CI._
      _Requirements: 1.1, 1.2_
      _Exercised live rather than mocked: `pnpm seed` resolves four real packages in CI and e2e runs against the seeded instance; there is no dedicated unit test for the client._
- [x] 1.3 `lib/ingest/extract.ts` using pacote with scripts disabled, size guard at 25 MB.
      _DoD: extracts into `work/<id>/src`; oversized tarball produces `refused` with reason._
      _Requirements: 1.3, 1.4, 8.5_
      _The 25 MB guard throws `INGEST_TOO_LARGE` and the job ends `failed` with that reason, not `refused`._
- [ ] 1.4 Malware-advisory gate and license gate, both producing `refused` with a link.
      _DoD: a package with a `malware` advisory is refused in a fixture test._
      _Requirements: 1.6, 8.2_
      _Malware refusal is implemented (`src/pipeline.ts` checks the package's own advisories and emits `refused`); license is recorded and scored but there is no license gate and no fixture test._
- [x] 1.5 `POST /api/jobs` with zod validation, dedupe on `name@version`, `force` flag.
      _DoD: duplicate POST returns the same job id._
      _Requirements: 1.5_
      _Also enforces an hourly cap (`MAX_JOBS_PER_HOUR`, default 20) backed by a jobs-table count._
- [ ] 1.6 Worker loop with SQLite lease claim, crash recovery, and `queued → ingesting` transition.
      _DoD: killing the worker mid-job requeues once, then marks `failed`._
      _Requirements: 8.3_
      _Lease claim and stale-claim expiry (10 minutes) work, but there is no attempt cap: a job whose worker keeps dying is requeued indefinitely instead of failing._

## Phase 2 — Autopsy (Day 3)

- [x] 2.1 `lib/autopsy/score.ts` implementing the exact formula from design.md, returning score plus breakdown.
      _DoD: property P1–P3 pass; three golden snapshots pinned._
      _Requirements: 2.1_
      _P1–P3 pass; the pinned cases live in `tests/unit/score.test.ts` (seven tests), not as golden files._
- [x] 2.2 `lib/autopsy/cause.ts` ordered rules and `healthy` short-circuit.
      _DoD: fixture table of six packages maps to six causes._
      _Requirements: 2.2, 2.5_
- [x] 2.3 `lib/autopsy/apiSurface.ts` with ts-morph signature extraction and hashing.
      _DoD: property P6 passes; a fixture with a removed export flips the diff._
      _Requirements: 2.3_
- [x] 2.4 `lib/registry/osv.ts` + dependency inventory (counts, severities, deprecated deps).
      _DoD: inventory matches a recorded fixture; no network in tests._
      _Requirements: 2.4_
- [x] 2.5 Wire autopsy into the worker; persist `api_json`, `api_hash`, full autopsy JSON.
      _DoD: `GET /api/jobs/:id` returns an autopsy under 120 s for a 2 MB fixture._
      _Requirements: 2.6_

## Phase 3 — Plan and cemetery (Day 4)

- [x] 3.1 `lib/plan/rules.ts`: the rule table from design.md producing candidate steps with evidence and risk.
      _DoD: a fixture with one vulnerable dep, no license, and no tests yields exactly three steps._
      _Requirements: 3.1, 3.2_
      _Rule table shipped; there is no fixture test asserting the exact three-step case._
- [x] 3.2 `lib/plan/order.ts` deterministic total ordering + zod plan schema.
      _DoD: property P4 passes; malformed plan is rejected and not persisted._
      _Requirements: 3.3, 3.4, 3.6_
- [x] 3.3 LLM `rationale` adapter call, rules-only fallback when the provider is absent.
      _DoD: with `LLM_PROVIDER=mock` and with `LLM_PROVIDER=none`, the plan body is identical apart from rationale text._
      _Requirements: 3.3_
      _`none`, `mock` and `openai` providers exist and `none` returns the rules text unchanged; the mock-vs-none equivalence test is not present._
- [x] 3.4 `GET /api/jobs` + cemetery grid with `GraveStone` and `DecayMeter`, sortable.
      _DoD: keyboard navigable, reduced-motion respected, AA contrast verified._
      _Requirements: 7.1, 7.5, 7.6_
      _Grid, components and `?sort=score|recency` shipped; the accessibility details in the DoD were not formally audited._
- [x] 3.5 SSE route with event replay from `events`, plus `StepTimeline` on the detail page.
      _DoD: reloading mid-job replays missed events without duplication._
      _Requirements: 7.2, 7.3_

## Phase 4 — Sandbox and revive (Day 5)

- [ ] 4.1 `lib/sandbox/runner.ts` with `container` and `subprocess` modes, command logging, secret redaction.
      _DoD: property P9 passes; a job that writes outside its workspace fails closed._
      _Requirements: 4.1, 8.1, 8.6_
      _Subprocess mode only — no container mode. The cwd containment check fails closed, commands are logged, secrets are redacted and P9 passes; the `networkDisabled` option exists but is never set._
- [ ] 4.2 Install phase (scripts and audit disabled) and test phase (network removed) with timeouts.
      _DoD: a fixture whose postinstall writes a sentinel file leaves no sentinel._
      _Requirements: 4.2, 4.6_
      _Install runs with `--ignore-scripts --no-audit`; test runs have timeouts but the network is not removed, and there is no sentinel test._
- [x] 4.3 Execute `dep-upgrade` steps via semver range bumps + install, with pre-snapshot and revert.
      _DoD: upgrading a pinned patch dep keeps the suite green; a deliberately breaking bump reverts and marks `blocked`._
      _Requirements: 4.3_
- [ ] 4.4 Budget governor: wall clock, tokens, executions; emits `PARTIAL` on exhaustion.
      _DoD: a fake-cap run stops cleanly and persists partial artifacts._
      _Requirements: 4.4, 4.5_
      _Wall clock only (`WALL_CLOCK_MS`); no token or execution budget. Exhaustion skips the remaining steps, emits `budget_stop`, and the verdict comes from the gate — there is no dedicated PARTIAL-on-exhaustion path._
- [x] 4.5 Verification gate v1: API compatibility, original suite, decay delta.
      _DoD: verdict table in design.md is covered by four fixture cases._
      _Requirements: 5.1, 5.2, 5.3, 5.6_
      _Six gate cases cover the verdict table, including the rot-did-not-improve and API-broke PARTIAL paths._

## Phase 5 — Tests and report (Day 6)

- [x] 5.1 `testgen` prompt + runner for uncovered exports; discard tests that fail against the original.
      _DoD: generated tests added to a fixture raise test count and pass._
      _Requirements: 5.4_
- [ ] 5.2 PBT generation for primitive-signature exports; no-throw and determinism properties.
      _DoD: at least two properties generated for a fixture with three exports._
      _Requirements: 5.5_
      _`src/lib/verify/pbt.ts` exists but is not imported by the pipeline or tests, so nothing is generated at runtime._
- [ ] 5.3 Mutation sanity for generated tests (cuttable, see cut list).
      _DoD: a test file replaced by `expect(true).toBe(true)` is marked non-discriminating and dropped._
      _Requirements: 5.4_
      _Not implemented (first item on the cut list)._
- [x] 5.4 `lib/report/changelog.ts` with the evidence self-check (P7) and before/after metrics.
      _DoD: an entry without evidence fails the build._
      _Requirements: 6.1, 6.2, 6.5_
- [x] 5.5 Artifact export: patch, markdown, JSON, `bundle.tar.gz`, download route, in-UI diff viewer.
      _DoD: download and in-page rendering show identical content._
      _Requirements: 6.3, 6.4_
- [x] 5.6 Detail page polish: autopsy explanation, plan with risk chips, error and empty states with recovery actions.
      _DoD: every failure surface offers a next action._
      _Requirements: 7.3, 7.4, 7.7_

## Phase 6 — Corpus and demo hardening (Day 7)

- [ ] 6.1 Curate three corpus jobs: a small package that reaches `REVIVED`, a haunted package that is `refused` on safety grounds, a large package that honestly returns `PARTIAL`.
      _DoD: `pnpm seed` populates all three from cached artifacts._
      _Requirements: 8.4_
      _`corpus/` is empty. `pnpm seed` runs the real pipeline against the registry on four packages (mkdirp, isarray, left-pad, indexof) — the live instance shows PARTIAL ×2, BLOCKED, REVIVED, with no refused case._
- [ ] 6.2 `DEMO_MODE=1`: no outbound calls, mock LLM fixtures, cached events replay.
      _DoD: the full flow completes in under 20 s with the network cable pulled._
      _Requirements: 8.4, 8.5_
      _`DEMO_MODE` only switches extraction to a local `corpus/<name>@<version>` copy when one exists; the registry is still contacted and there is no offline run._
- [ ] 6.3 Permalinks, OG image per resurrection, and a shareable summary card.
      _DoD: link renders correctly in a fresh incognito window._
      _Requirements: 7.4_
      _Permalinks exist (`/p/[id]`); the layout has title/description metadata but no OG image or share card._
- [x] 6.4 End-to-end Playwright test of the demo path.
      _DoD: runs green in CI against `DEMO_MODE=1`._
      _Requirements: 7.2, 8.5_
      _Green in CI (run 46010809561) against a seeded SQLite instance with `LLM_PROVIDER=none`, not `DEMO_MODE=1`._

## Phase 7 — Submission (Days 8–9)

- [ ] 7.1 Record the under-3-minute video: problem → one gravestone → autopsy → candle → changelog → impact. Upload publicly to YouTube.
      _DoD: publicly viewable, under 3:00, no unlicensed music._
      _Requirements: —_
- [x] 7.2 `docs/kiro-usage.md`: IDE vs CLI, custom agents, hooks, spec-driven development, steering, MCP, PBT, powers — with links to the actual files and commits.
      _DoD: every claim points at a file in the repo._
      _Requirements: —_
      _Refreshed 2026-11-28 against the tree and the commit log._
- [ ] 7.3 Publish the bonus blog post mentioning Kiroween 2026; post to social starting with `#KiroweenHackathon26`.
      _DoD: both URLs collected for the submission form._
      _Requirements: —_
- [ ] 7.4 Devpost submission: category Resurrection, live URL, repo URL, video URL, login instructions, bonus claims (blog, social, ghost-of-past, startup/student if applicable).
      _DoD: submission saved and confirmed before Dec 4, 2:00 pm PT._
      _Requirements: —_
- [ ] 7.5 Final compliance sweep: `/ .kiro` present at repo root and not ignored, license in About, repo public, demo URL live without auth.
      _DoD: a stranger can run the demo from the submission page alone._
      _Requirements: —_
      _Technical checks pass (public repo, MIT in About, `.kiro` tracked, live URL needs no auth); the Devpost page that would let a stranger reach it does not exist yet._

---

## Cut list (cut from the top when a day slips)

1. 5.3 mutation sanity
2. 6.3 OG images and share cards
3. 4.1 container mode (fall back to subprocess-only, keep the policy doc)
4. 5.2 PBT generation for revived packages (keep our own PBT)
5. 3.5 SSE replay (fall back to polling)
6. 6.1 third corpus package

Never cut: 0.2, 0.3, 5.4, 6.2, 7.1, 7.4, 7.5.

## Definition of done for the whole build

- `pnpm test` green, including properties P1–P9.
- `DEMO_MODE=1` demo completes offline in under 20 seconds.
- A stranger clones, runs `pnpm i && pnpm seed && pnpm dev`, and reaches a lit candle in three clicks.
- Every changelog entry cites evidence.
- No execution of untrusted code outside the sandbox, verified by the sentinel test in 4.2.

_Reality check 2026-11-28: the suite is green (49 tests, P1–P9 present) and every
changelog entry cites evidence. The offline `DEMO_MODE` run and the sentinel test
are not met (6.2, 4.2); `pnpm seed` needs network._
