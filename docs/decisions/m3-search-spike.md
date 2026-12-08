# Decision: no code index; Claude Code's search is enough (M3)

Status: accepted (2026-12-08). Measured on Claude Code 2.1.339 with Haiku 5.5 and Sonnet 5.5. M3 was planned as a lexical code index replacing CodeGraph. It is cancelled.

## Question

Does an index like CodeGraph save real tokens over the model's own search? Claude Code's Grep tool runs ripgrep. The roadmap put the benchmark against Grep at the end of M3 (3.4), after the extractors, the sync and seven tools. This spike ran that benchmark first, against Grep alone, to bound what an index could save.

## Method

**Questions.** Twenty structural questions about two upstream clones, each with an answer settled beforehand:
- ten about `reference/gentle-ai` (Go, about 541k lines, commit `016db31bb`), settled with `gopls` (`call_hierarchy`, `implementation`, `references`) and `go list`;
- ten about `reference/gentle-shell` (TypeScript, about 373k lines, commit `cd91ec471`), settled with `rg` and checked by hand.

The questions cover:
- definitions;
- callers;
- implementers of an interface;
- importers of a package;
- the methods of a type, spread over three files in the Go case;
- references to a constant;
- type usage;
- subclasses.

Several are traps for text search:
- a function whose only non-test mention is a comment;
- functions with the same name in two packages (`todoProgress`, `openInBrowser`, `shellQuote`);
- an interface whose name another package reuses (`Resolver`);
- a pi-tui `Component` next to a local `OverlayComponent`.

**Runs.** Each question ran in `claude -p` from the repository's root:
- tools limited to Grep, Glob and Read;
- no MCP servers or slash commands;
- 60 turns at most.

There were two arms:
- **baseline**, the model as it is;
- **guided**, with a search guide appended to the system prompt: declaration patterns per language, qualified names for common names, counts before content, reads by line range, and comments are not uses.

The runs were spread over the two repositories and the two models:

| | Go | TypeScript |
|---|---|---|
| Haiku (the explorer's model, [agent models](./agent-models.md)) | 2 runs per arm | 2 runs per arm |
| Sonnet | 1 run per arm | 1 run per arm |

That is 120 runs, costing $1.86 in all.

**Measures.**
- Calls and the characters the tools returned.
- The tokens the exploration added to the context: the last request's input minus the first's.
- Output tokens, cost and duration.
- Correctness: each answer was checked against the expected items, and every mismatch was read by hand.

Materials to repeat it are in [`m3-search-spike/`](./m3-search-spike/):
- the questions with their answers;
- the guide;
- the runner and the analyzer;
- one row per run in `results.csv`.

## Results

| Repo, model, arm | Runs | Calls | KB returned | Context added (mean / max tokens) | Cost per question | Seconds |
|---|---|---|---|---|---|---|
| Go, Haiku, baseline | 20 | 3.3 | 15.2 | 7.7k / 20.4k | $0.0030 | 8.9 |
| Go, Haiku, guided | 20 | 4.0 | 12.5 | 6.7k / 20.2k | $0.0031 | 9.2 |
| Go, Sonnet, baseline | 10 | 2.8 | 9.5 | 4.8k / 14.8k | $0.049 | 8.3 |
| Go, Sonnet, guided | 10 | 2.9 | 6.9 | 3.7k / 14.6k | $0.043 | 8.5 |
| TS, Haiku, baseline | 20 | 4.5 | 7.8 | 4.9k / 13.1k | $0.0027 | 9.2 |
| TS, Haiku, guided | 20 | 4.2 | 6.6 | 4.1k / 13.0k | $0.0025 | 8.6 |
| TS, Sonnet, baseline | 10 | 1.7 | 4.8 | 2.6k / 8.1k | $0.037 | 7.3 |
| TS, Sonnet, guided | 10 | 1.7 | 3.9 | 2.1k / 6.8k | $0.036 | 6.8 |

**Correctness.** 118 of 120 answers were fully right. The automatic check flagged more, but each of those, read by hand, named the look-alike only to exclude it. The two real slips both came from the guided arm:
- one Go run dropped one importer of 33;
- one Sonnet run missed one method of 17.

No run fell for a trap. Every run separated comments, test files and same-name functions in other packages.

**The checked answer was wrong once.** It was built from `*.ts` files only and said that no non-test code calls `buildPiInvocation`. Every run found the call at `bin/gentle-shell.mjs:2564`, and most noted that it goes through the built copy in `runtime/`. An index scoped to source extensions would have missed it, as the checked answer did.

## Why no index

- **There is little to save.** The whole exploration adds 2k to 8k tokens per question on average, and 20k in the worst run. An index also returns results, perhaps 1k to 2k tokens, so the most it could save is a few thousand tokens per question: under a tenth of a cent on Haiku, a cent or two on Sonnet. Against that saving it would cost:
  - seven tool definitions in every session;
  - a guidance section in the core, which is at its size cap;
  - extractors for eight languages;
  - an incremental sync to maintain.
- **Precision is already there.** The index would have fixed false positives from text search, but the models already discard comments and same-name symbols by reading the matched line. A lexical index would face the same homonyms with less context.
- **The work happens off the main context.** Structural exploration runs in the explorer subagent, so any saving would be subagent cost, not room in the user's conversation.

## Why no search guide either

The guide cut the bytes returned by 15 to 30 % and the cost of a Sonnet question by up to 12 %, with no gain in correctness. Its two runs with a slip were the only ones. The models already search well, and the guide is not adopted. If an explorer eval later shows a specific search failure, the fix will target that failure. [`guidance.md`](./m3-search-spike/guidance.md) is kept as a starting point.

## Limits

- Two repositories in two languages, about 0.4 to 0.5 million lines each. A monorepo many times larger returns more per search, but Grep's `head_limit` and path filters bound that, and the models used them unprompted.
- The questions were chosen by one person, who knew the answers.
- Two runs per arm at most, so small differences between the arms are noise.
- A typed language server (Claude Code's LSP tool) would answer some of these questions exactly. It needs a language server on the machine, so Vernier does not depend on it.

## Consequences

- **Roadmap.** M3's tasks 3.2 to 3.5 are cancelled. In the Gentle-AI mapping, CodeGraph's row now reads "not replaced", and the risk row about a lexical index is removed. M4.2's judges get `mem_search` without `code_*`, and phase 1's exit no longer requires the explorer to use an index.
- **M3.1 ([inventory](./m3-inventory.md)).** Its code is removed. Its probe findings stay: in a worktree `$.session.repo().root` is the main working tree, the exclude file is shared, and `$.process.run` truncates output at 4 MiB. The worktree fix to `mem_export` that it led to also stays.
