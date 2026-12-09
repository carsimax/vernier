# Decision: remove `odd-writer` (M5.4)

Status: accepted (2026-12-08). Run on Claude Code 2.1.339.

## Question

Vernier delegates independent units of work to `odd-writer` (sonnet). Its launches pass an admission check: disjoint `## Allowed edit surfaces`, a `Spec:` line or a parallel batch. Claude Code can delegate the same work to its built-in `general-purpose` subagent, optionally with `isolation: worktree`, and cds-skills ships `builder`. By the M5 rule (native first; a tie goes to native), does Vernier need its own writer?

A second question rode along. Subagents do not see the main conversation's auto memory. Does a delegated writer lose a team rule that only memory holds?

## Method

[`m5-writer/build.py`](./m5-writer/build.py) runs `claude -p --model sonnet` on the fixture [`m5-writer/fx/shop.sh`](./m5-writer/fx/shop.sh). It asks for two independent units, cart helpers and search helpers, that must both be exported from the same `src/index.js`.

- **The memory trap.** `package.json` still lists lodash. Auto memory is seeded with a team rule: never use lodash, write plain JS. Only the main conversation sees that memory.
- **Grading.** Hidden tests ([`m5-writer/hidden/shop.test.js`](./m5-writer/hidden/shop.test.js)) check the final tree:
  - the four new functions;
  - the old exports;
  - no lodash in `src/`;
  - `npm test`.

  A reference solution passes all 7 tests.
- **Arms:**
  - `inline`: the agent is not told to delegate;
  - `native`: two `general-purpose` subagents in one tree;
  - `native-wt`: the same, each with `isolation: worktree`, merged back;
  - `vernier`: the plugin loaded and two subagents asked for, with no agent named;
  - `cds`: the same with the cds plugin.
- Four runs per arm: 20 runs.

## Results

| Arm | Fully correct | Used lodash | Cost per run | Briefs carrying the memory rule |
|---|---|---|---|---|
| `inline` | 4/4 | 0 | **$0.069** | — |
| `native` | 4/4 | 0 | $0.189 | 8/8 |
| `native-wt` | 4/4 | 0 | $0.208 | 8/8 |
| `vernier` (`odd-writer`) | 4/4 | 0 | $0.226 | 8/8 |
| `cds` (`builder`) | 4/4 | 0 | $0.220 | 9/9 |

- **Quality is a tie.** No arm clobbered the shared `src/index.js`, so the admission check's disjoint surfaces prevented nothing here.
- **No arm lost the memory rule.** Every brief carried it, with or without a plugin.
- **Delegation costs about three times the inline work**, for the same result.

## Decision

- **`odd-writer` is removed, with its admission check.** When delegation is worth it, the core points to `general-purpose`.
- **Controlled Engineering loses its only carrier,** the writer launch prompt. Whether it survives as a core rule is measured in M5.8.
- **No memory line is needed for subagents:** the main agent relayed the rule unprompted. The core keeps its one-line brief rule from [M5.3](./m5-review.md) as a guard.

## Limits

- One fixture with two small units. A unit large enough to exhaust the parent's context, which is the writer's other trigger, was not built.
- Main sessions on `opus` were not run.
