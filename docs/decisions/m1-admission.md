# Decision: writer and verifier admission (M1.8)

> **Revised 2026-12-08 ([M5.3](./m5-review.md)).** The verifier part is gone: `odd-verifier` was removed and a high-risk change now gets Claude Code's `code-review` skill, which needs no admission. Writer admission is unchanged.

Status: accepted (2026-12-07). Adapted from gentle-shell (`lib/writer-surfaces.ts`, `lib/bounded-writer-admission.ts`, `lib/verifier-admission.ts`, `lib/context-backstop.ts`; MIT).

## What it is

Prompt rules alone do not stop a model from delegating small work or launching a verifier for a low-risk change. The mod checks each launch of `vernier:odd-writer` and `vernier:odd-verifier` at `agent.spawn`, before the agent starts, and refuses it with a reason the parent model can act on.

| File | Contents |
|---|---|
| `plugins/vernier/hooks/lib/admission.js` | Pure rules: the `## Allowed edit surfaces` parser, surface overlap, the `Spec:` and `Risk: item N` grammars, the context backstop, the parallel-batch test, the live-writer registry and the refusal texts |
| `plugins/vernier/hooks/lib/admission-guard.js` | Hooks: `agent.spawn` (one per agent type, by matcher), `turn.step` (the batch) and `agent.report` (release) |

## Writer

A launch is refused unless all three hold:

1. **Surfaces.** `## Allowed edit surfaces` lists repository-relative paths or globs, one per line, up to the next heading. The section must not name the whole tree, an absolute or home path, a path with `..`, or an entry starting with a glob. The refusal names the bad line and what to fix.
2. **A reason to delegate.** It needs one of the following:
   - a `Spec: odd/tasks/<feature>.md … T<n>` line naming a regular file under `<cwd>/odd/tasks`, with links resolved;
   - the main conversation's context at or past the backstop (the smaller of 150k tokens and 15% of the window), read from `$.session.usage()`;
   - a message calling nothing but two or more writers, each with valid surfaces, pairwise disjoint;
   - a resume of a writer that was admitted before.
3. **No overlap with a running writer in the same directory.** Overlap is conservative: an entry covers what it matches and everything below it, and any syntax the check cannot reason about overlaps everything. The surfaces stay claimed until the writer's `agent.report`.

## Verifier

A launch needs one of the following:

- a `Risk: item N` (N from 1 to 6) starting a line, a list item or a sentence;
- a `Spec:` task line naming an existing feature document;
- the context backstop.

A resume is admitted.

## Findings that shaped it

- **Batch detection reads `turn.step`, not the transcript.** The engine starts an Agent call while the model is still generating the rest of the message. At the first writer's `agent.spawn`, `$.session.messages()` held only that one call (seen live). The guard therefore records each loop's response in a `turn.step` hook. A writer that needs the batch reason waits for that response to finish and reads its `toolUses`. Awaiting this costs no CPU budget.
- **Transcript tool uses are `{ tool, input }`**, while `turn.step`'s are `{ name, input }`. Only the latter is used.
- **The validator allows one unmatched hook per event**, and the model guard already holds `agent.spawn`. Admission registers with `{ subagentType: 'vernier:odd-writer' }` and `{ subagentType: 'vernier:odd-verifier' }` matchers, and its `.catch` handler is a top-level function declaration.
- **A claim is made with no `await` between the conflict check and the claim**, so writers launched together are checked against each other's claims.

## Differences from upstream

- **Not ported:**
  - full-delegation mode, the Judgment Day fix agents and continuation inheritance beyond a resume;
  - the verifier's missing-input preflight (commit ids, probe executables on PATH);
  - the environment overrides of the backstop;
  - secret masking in echoed entries. The prompt being echoed is the model's own.
- **Live claims are per process and per working directory**, not keyed by the git worktree root. A writer launched with a different `cwd` never conflicts.
- **The refusal texts are Vernier's own.** They tell the model to do the unit inline and not to retry.

## Checks

- `tests/admission.test.ts` covers the grammar and the overlap check. `tests/admission-guard.test.ts` covers the hooks, including a batch whose `turn.step` is still streaming. Seeded bugs (no conflict check, the `Risk` digit guard, no release, no batch read) each fail a test.
- Live with `claude -p`:
  - two disjoint writers in one message both ran;
  - a lone writer with no `Spec:` was refused;
  - a writer overlapping a running background writer got the conflict message;
  - a verifier with `Risk: none` was refused.
- Eval `writer-refused`: the refusal appears, the model does not retry, makes the edit inline and tells the user why. Eval `writer-surfaces` now launches with a `Spec:` task.
