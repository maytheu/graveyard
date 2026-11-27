---
inclusion: always
---

# Product — Graveyard

Graveyard revives abandoned npm packages. The user names a dead package; the system diagnoses why it died, proposes a justified plan, performs the safe repairs inside a sandbox, proves the result with tests, and hands back a fork with a forensic changelog.

## Who it is for

A developer who has inherited a dependency that has not shipped since 2016, has no maintainer, and cannot be replaced this quarter. They need to know why it is dead, whether it can be saved, and exactly what changed when it is.

## Principles

- **Evidence or nothing.** Every claim in the UI traces to an advisory, a registry field, or a failing test. If a change cannot cite a reason, it is a defect.
- **Deterministic core, LLM at the edges.** Rules decide what changes. The model writes prose and drafts tests. If the model disappears, the product still works.
- **Honest verdicts.** `PARTIAL` is a complete answer. Never dress up a blocked step as a win.
- **The score must be explainable.** A number the user cannot decompose is a number they will not trust.

## Voice in the UI

Plain and dry, with the cemetery metaphor restrained to naming and visuals. No jokes in error messages, no gothic exclamation marks. A gravestone reads "last published 2,847 days ago", not "R.I.P., you poor thing".

## Non-goals

Publishing to npm, merging upstream, rewriting large frameworks, replacing the maintainer, hiding that a package is unsalvageable.
