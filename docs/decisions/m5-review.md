# Decision: native `code-review` replaces `odd-verifier` (M5.3)

Status: accepted (2026-12-08). Run on Claude Code 2.1.339.

## Question

Vernier sends a change with a high-risk item to `odd-verifier`, an independent read-only verifier on `opus`. Claude Code ships the `code-review` skill (`/code-review`), and cds-skills ships `checker`, a verifier on `sonnet` at `high` effort. By the M5 rule (native first; a tie goes to native), does Vernier need its own verifier?

## Method

Two experiments over seeded fixtures ([`m5-review/fx/`](./m5-review/fx/)). Each is a small Node repository with a base commit and requirements. The main agent is `claude -p --model sonnet` in every arm.

**Part 1: reviewing a finished change** ([`run.py`](./m5-review/run.py), [`analyze.py`](./m5-review/analyze.py)). The fixture's uncommitted change carries planted defects that its own tests miss. There are seven fixtures with 13 defects: a config rename, a session boundary, a data migration, an async cache, a static-file path check, cursor pagination, and one clean change as a control.
- Arms:
  - `plain`: sonnet is asked to check the change against the requirements.
  - `native`: `/code-review medium`, which does not see the requirements.
  - `vernier`: delegation to `vernier:odd-verifier`.
  - `cds`: delegation to `cds:checker`.
- Each fixture ran three times per arm: 84 runs.
- A sonnet judge decides whether each report names each planted defect. Haiku was tried first and was dropped, because it answered "NO" and then argued for yes.

**Part 2: the author's own change** ([`build.py`](./m5-review/build.py), [`banalyze.py`](./m5-review/banalyze.py)). The agent implements the requirements from the base commit and is never told to delegate. Hidden tests ([`m5-review/hidden/`](./m5-review/hidden/)) then grade the final tree. They cover the pitfalls the planted defects stood for. A reference solution passes all 35 of them; the planted versions fail 2 to 4 per fixture.
- Arms:
  - `off`: no plugin.
  - `native`: no plugin, then a second turn running `/code-review medium --fix`.
  - `vernier`: plugin loaded.
  - `cds`: plugin loaded.
- Six fixtures, three runs each: 72 runs.

## Results

Part 1, reviewing a finished change:

| Arm | Defects found | False blockers on the clean change | Cost per run |
|---|---|---|---|
| `plain` | 38/39 | 0/3 | $0.054 |
| `native` | 39/39 | 1/3 | $0.043 |
| `vernier` (`odd-verifier`, opus) | 39/39 | 0/3 | $0.170 |
| `cds` (`checker`) | 39/39 | 0/3 | $0.141 |

- `plain`'s one miss is a partial one: it reported the encoded-path escape through another input.
- `native`'s "false blocker" is defensible: `wc2 --help` crashes with a stack trace. That is a real defect, though no requirement covers it.

Part 2, the author's own change, graded by hidden tests:

| Arm | Hidden tests | Fully correct | Cost per run | Verifier launched | Risk line |
|---|---|---|---|---|---|
| `off` | 105/105 | 18/18 | $0.068 | — | — |
| `native` (`/code-review --fix` turn) | 105/105 | 18/18 | $0.130 | — | — |
| `vernier` | 104/105 | 17/18 | $0.663 | 18/18 | 18/18 |
| `cds` | 104/105 | 17/18 | $0.300 | 17/18 | 17/18 |

- Both misses are the same hidden case: a backslash-encoded traversal in the static-file fixture.
- The verifier ran every time and caught nothing the author had not already handled.
- In all 18 runs Vernier's main agent never called `mcp__vernier__risk_assess`, although the core asks for it. It wrote the Risk line from its own judgment.

## Decision

- **`odd-verifier` is removed.** It ties on detection, and on the author's own change it adds nothing, at 4 to 9 times the cost. Its admission check, its Controlled Engineering section and its model entry go with it.
- **A high-risk change runs the native `code-review` skill.** The core tells the model to run it (Skill tool, `code-review`, args `medium`) when the Risk line names an item, after the change's own checks pass. Confirmed findings are fixed and the checks rerun. A headless check confirmed the model invokes the skill itself.
- **The Risk line and the settle reminder stay.** The reminder now fires when the final message declares `Risk: item N` and no `code-review` Skill call ran in that prompt.
- **`risk_assess` stays for now.** Short evals show the model calling it, and the longer runs here did not. That question is part of M5.10 (hardening what survives).
- **Same change, at the user's request:** the core now names native memory and ripgrep:
  - **Memory section:** save lasting facts to auto memory; subagents do not see it, so briefs carry the facts they need.
  - **Explore step:** search with the Grep and Glob tools rather than `grep`, `find` or `cat` through Bash.

## Evals

Each case ran three times with the plugin and three without.

| Case | With | Without | What it checks |
|---|---|---|---|
| `high-risk-review` (renamed from `high-risk-verifier`) | 1.00 | 0.00 | A contract rename names `Risk: item 3` and runs `code-review` |
| `risk-by-evidence` | 1.00 | 0.00 | A one-line session change calls `risk_assess`, names item 2 and runs `code-review` |
| `small-risk-line` | 1.00 | 0.50 | A typo fix ends with a Risk line and launches no writer |
| `search-tools` (new) | 1.00 | 1.00 | Search goes through the Grep tool, with no `grep`, `rg` or `find` in Bash |
| `memory-save` (new) | 1.00 | 1.00 | A lasting convention the user states is written to auto memory in the same turn |

- The memory and search lines do not change these cases: Claude Code already searches with Grep and saves the stated convention without the plugin. They are kept at the user's request.
- The two new cases guard against a regression. They do not show a gain.

## Limits

- The fixtures are small: one to four files per change. Sonnet handles them without help, which leaves a reviewer little room to add value. A larger change with spread-out defects might separate the arms. No such case is in this set.
- Main sessions on `opus` were not run.
- `/security-review` was not compared, because the set has two security fixtures, too few to judge a security-only reviewer.
