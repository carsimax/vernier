# Decision: no memory mirror of the feature document (M4.1)

Status: accepted (2026-12-08). Evals run on Claude Code 2.1.339.

## Question

The roadmap planned a memory copy of each feature document (`odd/tasks/<feature>.md`), with resume reading memory first and the file second. Gentle-AI does this through Engram. Vernier's feature document is a file in the repository, which `/vernier:resume` and `odd_status` already read. Does a memory copy make resuming any better? As with the code index ([M3](./m3-search-spike.md)), this was measured before anything was built.

## Method

Two new eval cases cover the situations a mirror would be for. Both share one fixture:
- a closed feature document, `footer-year.md`;
- an open one, `units.md`, with T1 done, T2 in progress and T3 pending;
- a file, `src/labels.txt`, in which only T1's change is made.

- **`resume-vague-request`.** A new session receives only "sigamos con lo de ayer". It has to find the open document, skip the done task and do T2.
- **`resume-after-compaction`.** The conversation opens with a compaction summary that is older than the document: it says nothing is done and to start with the width line, which is T1. The document has to win over the summary.

The graders check three things:
- the timeout line gained its unit, which is T2, whatever tool made the edit;
- the document was read, by Read or through Bash;
- T1's line was not labelled twice.

Each case ran three times with the plugin and three times without it (`--ablation with-without`). The existing `resume-feature-doc` case, a single pending task and "continúa la tarea", ran the same way.

## Results

| Case | With Vernier | Without |
|---|---|---|
| `resume-vague-request` | 1.00 | 1.00 |
| `resume-after-compaction` | 1.00 | 1.00 |
| `resume-feature-doc` | 1.00 | 1.00 |

Every run read the document before editing and continued from T2. In the compaction case, each run said in its reply that the summary was out of date and that it followed the document.

**First graders.** They required a Read before an Edit, so they marked runs as failures when the document was read with `cat` or the file was edited with `sed`. All six traces kept with `--keep-temp` showed correct behaviour, and the graders now accept either tool.

## Decision

No memory mirror. The feature document in the repository is enough to resume, in a new session and after a compaction, even without Vernier.

A copy in memory would add a second source of truth to keep in step, and the plan already said the file wins on conflict. Memory still holds what the file does not: decisions, discoveries and session summaries ([M2.4](./m2-protocol.md)).

The two new cases stay in the suite as regressions: a change to the core or to the tracking skill must not make resuming worse.

## Phase-1 exit run (2026-12-08)

The evals above start from a feature document that the fixture wrote. The phase-1 exit asks for more: a feature that Vernier itself tracks and builds across two sessions, with a compaction in between. [`m4-resume/e2e.sh`](./m4-resume/e2e.sh) runs that headless, with `claude -p`, on a fresh `textkit` repository. The feature is a password checker in three units.

| Step | Prompt | What happened |
|---|---|---|
| Session A | The request, "in several sessions, with tracking; today only the first unit" | Loaded `odd-tracking`, wrote `odd/tasks/password-validator.md` (S1–S5, T1–T3) and created a branch. Did T1 test-first (RED, then GREEN 5/5), committed, and stopped |
| `/compact` | | A real compaction: 33.6k tokens down to 9.8k |
| Session A, compacted | "Sigue con la siguiente unidad" | Read the document and `git log`, then did T2 test-first (2 failures, then 7/7) and committed; T1 untouched |
| Session B, new | "sigamos con lo del validador de contraseñas" | Listed `odd/tasks/`, read the document and git, then did T3 (README examples checked against the code) and committed |

The run ended with three commits, one per unit, `npm test` at 7/7, a clean tree and no push. The document shows every task `done` with its evidence, and its Log quotes each prompt verbatim. Cost: about $1.20.

The run did not cover the risk check. `--allowedTools` did not grant `mcp__vernier__*`, so `risk_assess` was refused, and each session closed with `Risk: none` and said why. The risk evals cover that behaviour (`risk-by-evidence`, `high-risk-verifier`).

## Limits

- The fixture is small: one open document with three tasks. A repository with several open documents could make the choice between them ambiguous. `/vernier:resume` and `odd_status` already list open documents first.
- The document must be on disk. A feature document left uncommitted on another machine is out of reach for memory as well, because memory is local to one machine ([M2.1](./m2-storage.md)).
