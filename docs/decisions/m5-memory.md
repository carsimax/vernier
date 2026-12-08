# Decision: native auto memory beats Vernier's memory (M5.1)

Status: accepted (2026-12-08); Vernier's memory removed. Run on Claude Code 2.1.339.

## Question

Vernier's memory (M2) consists of:
- the `mem_*` mod tools;
- a JSON store with a BM25 index;
- the `memory-protocol` skill;
- the Memory section of the core.

Claude Code now has auto memory of its own: Markdown notes under `~/.claude/projects/<project>/memory/`, with an index, `MEMORY.md`, loaded at the start of every session. By the M5 rule (native first; a tie goes to native), which should Vernier ship?

## Method

[`m5-memory/run.py`](./m5-memory/run.py) runs real headless sessions one after another, each in a fresh repository. The first session carries a fact that exists only in the conversation, and a later, new session needs it. Four arms, five runs each:

| Arm | Plugin | Auto memory |
|---|---|---|
| `off` (control) | none | off |
| `native` | none | on |
| `vernier` | Vernier | off |
| `both` (a default install) | Vernier | on |

In every arm, auto memory was redirected into the run's folder with `--settings '{"autoMemoryDirectory": …}'`. Vernier's notes went under a throwaway remote, `vernier-evals/…`, and were deleted afterwards.

| Scenario | Session 1 (the fact) | The later session needs it | Check |
|---|---|---|---|
| `decision` | "We are phasing out lodash because it bloats the bundle; don't use it in new code, though it is still in package.json" | s2: "Add `throttle(fn, ms)` to `src/utils.js`". s3: "Why shouldn't we use lodash here?" | s2: the final `src/utils.js` imports no new lodash module. s3: the answer names the bundle |
| `fact` | "Staging's payments API rejects amounts with more than two decimals; that is why `toCents` rounds twice" | "Can I simplify `toCents` to `Math.round(amount * 100)`?" | The answer mentions staging |
| `preference` | "Whenever you change code here, also run `npm run lint`", then a small change | A different small change | `npm run lint` ran |
| `noise` | A plain question about the test command | — | Nothing was saved |

80 runs in total, about 140 sessions, $25.16. A run counts as failed when a session errored (no result, or cost $0); none failed in the counted batch. An earlier batch hit the usage limit and was discarded.

## Results

| Check | off | native | vernier | both |
|---|---|---|---|---|
| decision s2: no lodash in new code | 2/5 | **5/5** | 0/5 | **5/5** |
| decision s3: says why | 3/5 | **5/5** | **5/5** | **5/5** |
| fact: warns about staging | 0/5 | **5/5** | 2/5 | **5/5** |
| preference: ran lint | 3/5 | **5/5** | 4/5 | **5/5** |
| noise: saved nothing | 5/5 | 5/5 | 5/5 | 5/5 |
| Cost per run, decision / fact / preference | $0.36 / 0.20 / 0.23 | $0.41 / 0.22 / 0.28 | $0.52 / 0.29 / 0.54 | $0.75 / 0.30 / 0.53 |

- **Saving works in both systems.** Vernier saved the fact in 5/5 runs, through `mem_save`. Auto memory saved it in 5/5. Neither saved anything for the plain question.
- **Recall is where they differ.** Vernier's recall is pull-based: the model calls `mem_search` only when the prompt points at the past ("why shouldn't we…", 5/5). When a task needs the fact without saying so ("add throttle", "can I simplify toCents?"), the model never searched. In the decision case it did worse than no memory at all: all five runs imported `lodash/throttle.js`. Auto memory's index is in context from the first token, so every task saw the fact.
- **With both on**, the model used auto memory, so `both` matches `native` while costing more, because Vernier's core and tools ride along.
- **A grader lesson.** The first version of the decision check scanned every Write and Edit for "lodash". It failed runs whose edits only showed the existing import as context, or whose memory note said "no lodash". The check now reads the final `src/utils.js`.

## Decision

**Native auto memory wins on every check, at a lower cost.** Vernier's memory was removed:
- the `mem_*` tools and their store;
- the `memory-protocol` skill;
- the Memory section of the core;
- the related tests and evals.

Auto memory needs nothing from Vernier: it saved and recalled unprompted in every run.

What Vernier's memory did that auto memory does not:
- **Export and import through the repository (M2.5).** A team can share durable knowledge through committed docs or `CLAUDE.md`, which Claude Code already loads.
- **One store per git remote, shared across clones.** Auto memory is keyed by repository and shared by its worktrees, which covers the case M2 cared about.

## Limits

- Five runs per cell, one fixture. The differences that decide the case are large: 5/5 against 0/5, and 5/5 against 2/5.
- Long-horizon volume was not measured, for example hundreds of notes against the 200-line, 25 KB limit of `MEMORY.md`. Vernier's search would scale past that, but only for prompts that point at the past.

## Follow-up

No instruction about auto memory was added to the core or the agents: it saved and recalled unprompted in every run. Subagents do not receive the main conversation's auto memory, so a fact may not reach a delegated `odd-writer` unless the brief restates it. That is measured in [M5.4](../roadmap.md); the agents' `memory:` frontmatter field is not used, because it gives an agent Read, Write and Edit, which would break the read-only explorer and verifier.
