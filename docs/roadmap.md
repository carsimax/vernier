# Implementation roadmap

Goal: re-implement [Gentle-AI](./upstream/gentle-ai.md), together with the workflow enforcement of its companion [gentle-shell](./upstream/gentle-shell.md), as files installed into Claude Code's own configuration (CLAUDE.md, rules, agents, skills, hooks) with **minimal dependencies** ([M5 distribution](./decisions/m5-distribution.md)). Product phase 1 delivers ODD (Organic Driven Development); product phase 2 delivers RDD (Receipt-Driven Development). Engram is replaced by native memory. CodeGraph is not replaced: a spike showed Claude Code's own search answers structural questions accurately for a few thousand tokens ([M3](./decisions/m3-search-spike.md)).

The project is **Vernier**. A vernier scale gives a precise reading on top of a coarse one, as ODD adds method on top of an agent that already works.

## Principles

> **Revised 2026-12-08 ([M5 distribution](./decisions/m5-distribution.md)).** Vernier is no longer a plugin. Principles 1 to 3 and 7 were rewritten for script installation; the plugin-era text is in the git history.

1. **Minimal dependencies.** Allowed: Claude Code primitives (CLAUDE.md, rules, agents, skills, hooks), plain Node with no npm packages for hooks and the installer, and `git`. Not allowed: npm or pip packages, downloaded binaries, network services, telemetry.
2. **Hooks are the engine.** Runtime behaviour is classic Claude Code hooks in `settings.json`, written in Node.
3. **Installed by script, inside marked boundaries.** `install.sh` symlinks Vernier's files into `~/.claude`, backs up what it would replace, and edits `CLAUDE.md` and `settings.json` only inside Vernier's marked block and entries. `uninstall.sh` removes exactly that.
4. **No permission bypass.** Unlike upstream, Vernier never sets `bypassPermissions`. It may document recommended allow rules ([permissions](./claude-code/permissions.md)).
5. **Rewritten, not copied.** We re-express upstream behaviour in our own words and code. Upstream is MIT; credit it in the README.
6. **Prompts follow the knowledge base.** Agents, skills and injected sections follow [prompting](./prompting/README.md), and each agent's model is chosen per [choosing a model](./models/choosing.md).
7. **Every behaviour is tested.** Hook and installer code by `node --test`; prompt behaviour by Vernier's eval runner, which installs into a fixture repository's `.claude/` and runs `claude -p`.

## Gentle-AI → native mapping

| Upstream piece | Native replacement | Milestone |
|---|---|---|
| ODD routing text injected into `~/.claude/CLAUDE.md` | A short always-on core through the plugin's `SessionStart` command hook (user-tier mods cannot reach the system prompt: [M0.4](./decisions/m0-instruction-delivery.md)) plus lazy cards as skills, after gentle-shell's `assets/orchestrator*.md` | M0, M1 |
| gentle-shell runtime enforcement (writer and verifier admission, budget notices, commit slice, conflict markers) | Mod `agent.spawn`, `tool.call` and `tool.check` hooks | M1 |
| gentle-shell Changes, Todo and Agents cards | Mod panes and an `AbovePrompt` band | M4 |
| gentle-shell profiles and orchestrator mode | `userConfig` | M7 |
| Worker classes `odd-explorer`, `odd-worker`, `odd-verify` | Plugin agents `agents/odd-{explorer,writer,verifier}.md` | M1 |
| Feature document `odd/tasks/<feature>.md` | Same format, maintained by the `odd-tracking` skill | M1 |
| `gentle-ai review assess` risk classifier (`risk.go`) | Mod tool `risk_assess`: git diff through `$.process.run`, path and content token rules re-implemented in JS | M1 |
| Engram MCP (SQLite + FTS5) | Claude Code's native auto memory ([M5.1](./decisions/m5-memory.md)); Vernier's own `mem_*` tools (M2) were removed after losing to it | M2 |
| Engram protocol in CLAUDE.md | None: auto memory saves and recalls unprompted ([M5.1](./decisions/m5-memory.md)) | M5 |
| CodeGraph (npm, `.codegraph/`) | Not replaced: Claude Code's Grep (ripgrep), Glob and Read, measured as accurate and cheap enough ([M3](./decisions/m3-search-spike.md)) | M3 (cancelled) |
| Judgment Day (`jd-judge-a/b`, `jd-fix-agent`) | Not reimplemented: one review (Claude Code's `/code-review`, which Vernier runs for risky changes since [M5.3](./decisions/m5-review.md)) found every seeded bug ([M4.2](./decisions/m4-review-spike.md)) | M4 (decided) |
| `work-unit-commits`, `chained-pr`, `branch-pr`, `issue-creation`, `comment-writer`, `cognitive-doc-design`, `skill-creator` | Plugin skills, rewritten | M1, M4 |
| Skill registry refresh hook | Not needed: Claude Code discovers plugin skills itself | — |
| RDD engine (`internal/reviewtransaction/*`, ~100 Go files) | Simplified mod engine: assess, freeze, lenses, refuter, one correction, receipt; JSON under `<git-common-dir>/vernier/reviews/` | M6 |
| Review lens agents (4R + refuter) | Plugin agents `review-{risk,resilience,readability,reliability,refuter}.md` | M6 |
| RDD Stop gate (`gentle-ai review stop-hook`) | Mod `session.start` baseline plus a `Stop` hook decision in `hooks/hooks.json` | M6 |
| Persona output styles, themes | `output-styles/` and mod themes (optional) | M7 |
| context7 MCP, `gga`, telemetry | Dropped: third-party or network services | — |

## Milestones

Product phase 1 = M0–M4. M5 refines and hardens it and ships 0.1.0. Product phase 2 = M6. M7 is polish and the 1.0 release.

### M0 — Foundation and spikes

Build the plugin skeleton and settle every runtime question before writing features.

**Status: done (2026-12-07).** Decision records: [layout and checks](./decisions/m0-plugin-layout.md) (0.1, 0.6), [tool registration](./decisions/m0-tool-registration.md) (0.2), [runtime limits](./decisions/m0-runtime-limits.md) (0.3), [instruction delivery](./decisions/m0-instruction-delivery.md) (0.4, 0.4b), [degraded mode](./decisions/m0-degraded-mode.md) (0.5). The plugin lives in `plugins/vernier/`; the repository root is its marketplace. Corrections that affect later milestones: tool bodies run at `tool.run`; hooks get 10 s of their own CPU time per call (I/O through `$` is free); the core goes through `SessionStart`, not `prompt.section`.

| # | Task | Acceptance |
|---|---|---|
| 0.1 | Plugin skeleton: `.claude-plugin/plugin.json` (with `engines` set to the minimum version), local `marketplace.json`, `hooks/hooks.json` with one mod module, README with credit to upstream | `claude plugin validate` passes; the plugin loads with `--plugin-dir` |
| 0.2 | Spike: a `$.tool.register` tool called from the main thread **and from a subagent** | Both calls work; the actual tool name prefix is recorded (docs flag it as unverified) |
| 0.3 | Spike: tool handler time budget (does the 10 s per-event limit apply to registered tools?) and `$.fs` 4 MiB file limit | Measured limits written to `docs/decisions/` |
| 0.4 | Spike: instruction delivery. Compare `prompt.section` with `SessionStart` context on three points: survives `/compact`, reaches subagents, costs tokens. Layout: a short always-on core that points to lazy cards (skills), as in gentle-shell | Decision record; the chosen channel is used by M1 |
| 0.4b | Single source for the ODD text with a digest lock: a test fails when the injected text drifts from the locked digest (gentle-shell `extensions/gentle-ai.ts:1682-1724`) | The test fails on a one-byte change |
| 0.5 | Spike: where mods do not run (`-p`, WSL, SSH desktop sessions). Define degraded behaviour | Documented fallback (hooks-only instructions, no tools) |
| 0.6 | Test harness: `claude plugin test` for the mod, a `claude plugin eval` suite skeleton | Both commands run in a script; one passing test each |

**Exit:** a loaded plugin with one working tool, one injected instruction section, a recorded decision for each spike, and green tests.

### M1 — ODD core (product phase 1, without memory or index)

ODD is prompt text plus one deterministic tool, so it ships first and works before memory exists. The feature document file is the source of truth; the memory mirror comes in M4.

**Status: done (2026-12-08).** Exit run: [M1 exit](./decisions/m1-exit.md). Effectiveness against a no-plugin baseline: [WU8](./decisions/m1-effectiveness-evals.md). Done:

- 1.1: the protocol in `instructions/core.md`.
- 1.2: the three agents.
- 1.3 to 1.5: skills `odd-tracking`, `test-first`, `verify-method` and `work-unit-commits`, preloaded into the writer and verifier and referenced from the core ([decision](./decisions/m1-skills.md)).
- 1.6: `risk_assess`, identical to upstream on 22 fixture diffs ([decision](./decisions/m1-risk-assess.md)).
- 1.7: `/vernier:status` and `/vernier:resume` as user-only skills over the read-only tool `odd_status`, checked live ([decision](./decisions/m1-commands-guard.md)).
- 1.7b: the static lint in `scripts/lint-frontmatter.sh`, plus the model guard, effort strip and audit in `hooks/lib/model-guard.js`, checked live.
- 1.8: writer and verifier admission at `agent.spawn`, checked live ([decision](./decisions/m1-admission.md)).
- 1.9 and 1.10: notices as tool-result context, the verification reminder through `turn.complete`, and the tool `odd_phase` in the status line ([decision](./decisions/m1-notices.md)).
- 1.11: Controlled Engineering as the `controlled_engineering` option ([decision](./decisions/m1-skills.md)).
- 1.12: the deny-only guard as the `guard` option, with unit tests on its deny list, checked live ([decision](./decisions/m1-commands-guard.md)).

Evals `about-tool`, `question-read-only`, `ambiguous-intent`, `small-risk-line`, `writer-surfaces`, `writer-refused`, `tracking-large`, `red-first`, `unit-commits` and `controlled-writer` pass. The Risk line measured Δ +0.33 against a run without the plugin. `ambiguous-intent` shows no Δ, because the model already asks without Vernier, and stays as a regression guard. The explorer's read-only rule is enforced by its `tools:` list, not by an eval.

| # | Task | Acceptance |
|---|---|---|
| 1.1 | ODD protocol section, rewritten: 7 steps, task size, high-risk list, Risk line, resume | Evals: read-only requests produce no writes; a clarifying question comes on ambiguous intent; every code change ends with a Risk line |
| 1.2 | Agents `odd-explorer` (read-only, ~2k-token report with `path:line` evidence), `odd-writer` (needs `## Allowed edit surfaces`), `odd-verifier` (follows the verify method). Model per [agent models](./decisions/agent-models.md): a fixed alias in frontmatter, escalation only within an allowed set, `effort: medium` pinned in every agent | Evals: the explorer never edits; the writer stays inside its surfaces |
| 1.3 | Skill `odd-tracking`: feature document format (`## Specs`, `## Tasks`, `## Log`), requirement changes, resume | Eval: a large task creates the document before the first source write |
| 1.4 | Skills `verify-method` and `test-first` (RED → GREEN → refactor, differential check) | Eval: the writer reports a RED test before its fix |
| 1.5 | Skill `work-unit-commits` (~400-line units, high-risk units committed alone, Conventional Commits) | Eval on a fixture repo |
| 1.6 | Mod tool `risk_assess`: diff against a base ref, port of the path and content token rules (high, medium, passive), `escalate_item` that can only raise risk | Unit tests for each rule against fixture diffs; output matches upstream on 10 sample diffs |
| 1.7 | Commands `/vernier:status` (open feature documents and their task state) and `/vernier:resume` | Manual check plus a test |
| 1.7b | Model guard per [agent models](./decisions/agent-models.md): mod `agent.spawn` refuses models outside each agent's allowed set and logs the model that ran; `tool.call` strips `effort` from Agent calls so the pinned `medium` applies; a lint fails the build if an agent lacks `effort: medium` or a skill or command sets `effort:` | Unit tests for the guard; the lint fails on a seeded `effort:` |
| 1.8 | Writer and verifier admission in mod `agent.spawn`/`tool.call` hooks: a writer needs `Spec: odd/tasks/<f>.md … T<n>`, the context backstop, or pairwise-disjoint `## Allowed edit surfaces`; a verifier needs `Risk: item N`. Port gentle-shell `lib/writer-surfaces.ts` and `lib/verifier-admission.ts` as pure JS | Unit tests for the grammar and the surface-overlap check; an eval where an inadmissible launch is rejected with its reason |
| 1.9 | Deterministic notices: exploration budget (3 lookups or 40 KB), context backstop (`min(150k, 0.15 × window)`), commit slice (authored lines against 400), conflict-marker refusal on `git commit`; a settle reminder when a declared risk had no verifier (one continuation, never a loop) | Unit tests per notice; each fires once per trigger |
| 1.10 | Tool `odd_phase` (authorizing, exploring, researching, deciding, planning, implementing, checking, closing) shown with `$.ui.status` | The phase is visible while ODD runs |
| 1.11 | Controlled Engineering: an optional section for `odd-writer` and `odd-verifier` against unrequested machinery; writers close with an `Additions:` line; toggled in `userConfig` | Eval: with it on, the writer adds no unrequested abstraction |
| 1.12 | Opt-in `tool.check` guard that only denies: destructive bash commands and sensitive paths, ported from gentle-shell `lib/destructive-command-guard.ts` and `lib/sensitive-paths.ts` | Unit tests on the deny list; it never approves anything |

**Exit:** a real feature delivered end to end on a sample repo under ODD, with a feature document, work-unit commits and Risk lines, and the eval suite green.

### M2 — Native memory (Engram replacement)

**Status: done (2026-12-08); superseded by native auto memory in [M5.1](./decisions/m5-memory.md), and its code removed.** Done: 2.1, the store and its crash and concurrency tests ([decision](./decisions/m2-storage.md)); 2.2, search at about 60 ms over 10k observations ([decision](./decisions/m2-search.md)); 2.3, ten `mem_*` tools ([decision](./decisions/m2-tools.md)); 2.4, the memory protocol and its evals ([decision](./decisions/m2-protocol.md)); 2.5, `mem_export` and `mem_import` through `.vernier/memory/` ([decision](./decisions/m2-share.md)); 2.6, no Engram import, since Vernier's memory is a separate system ([decision](./decisions/m2-engram.md)).

| # | Task | Acceptance |
|---|---|---|
| 2.1 | Storage design: per-project JSONL shards under the plugin data directory (each under 4 MiB), project id from the git remote with the directory name as fallback, observations with Engram's fields (`title`, `type`, `scope`, `topic_key`, `content`, `session_id`, `status`) | Decision record; data survives restart; writes cannot corrupt data (one file per write plus compaction; `$.fs` cannot append, [M2.1](./decisions/m2-storage.md)) |
| 2.2 | Search: tokenizer (Spanish and English, accent folding) and a BM25 inverted index persisted beside the shards, rebuilt incrementally (one segment per shard written by compaction, the log indexed at query time, [M2.2](./decisions/m2-search.md)) | Search over 10k observations returns in under 300 ms (measured in the M0.3 budget) |
| 2.3 | Tools: `mem_current_project`, `mem_save` (upsert by `topic_key`), `mem_search`, `mem_context`, `mem_get`, `mem_update`, `mem_delete`, `mem_session_summary`, `mem_timeline`, `mem_stats` (session start is recorded on the first write and there is no end tool, [M2.3](./decisions/m2-tools.md)) | Unit tests per tool; names and arguments documented |
| 2.4 | Memory protocol section and skill: when to save, the session summary format, recovery after compaction (`SessionStart` re-injects the core; a `session.compact` hook proved unreliable, [M2.4](./decisions/m2-protocol.md)) | Evals: a decision gets saved; after `/compact` the agent recalls context |
| 2.5 | Optional export and import to `.vernier/memory/` in the repo for sharing through git (one JSON file per project note, tools `mem_export` and `mem_import` run when the user asks, [M2.5](./decisions/m2-share.md)) | Round-trip test |
| 2.6 | Optional one-time Engram import (reading Engram's SQLite would need a reader; decide whether to use the system `sqlite3`, write our own reader, or skip). Decided: skip; Vernier's memory is a separate system ([M2.6](./decisions/m2-engram.md)) | Decision record |

### M3 — Native code index (CodeGraph replacement)

Parsers such as tree-sitter would be a dependency, so the index was to be lexical: per-language rules for definitions, imports and references.

**Status: cancelled (2026-12-08).** The 3.4 benchmark was run first, against Grep alone, as a spike: 120 runs over 20 structural questions on a Go and a TypeScript repository. Haiku and Sonnet answered 118 correctly, falling for no trap, and the whole exploration added 2k to 8k tokens per question, so an index could save at most a few thousand ([decision](./decisions/m3-search-spike.md)). 3.1 was built and then removed; its probe findings are kept ([decision](./decisions/m3-inventory.md)). 3.2 to 3.5 are cancelled.

| # | Task | Acceptance |
|---|---|---|
| 3.1 | File inventory from `git ls-files`; index under `.vernier/index/`, added to `.git/info/exclude` (the common directory's, which covers every worktree; the root from `git rev-parse --show-toplevel`, [M3.1](./decisions/m3-inventory.md)) | Works in worktrees (each has its own index) |
| 3.2 | Extractors for TS/JS, Go and Python first, then Rust, Java, C#, PHP and Ruby: definitions, imports and exports, identifier references | Precision and recall measured against hand-labelled fixtures; at least 90 % of definitions for the first three languages |
| 3.3 | Incremental sync driven by `git status` and file mtimes, done in chunks that fit the handler time budget | Re-index after a 1-file edit in under 1 s on `reference/gentle-ai` |
| 3.4 | Tools: `code_explore` (question → ranked symbols and files with `path:line`), `code_query`, `code_node`, `code_callers`, `code_callees`, `code_impact`, `code_affected` (changed files → dependents) | Benchmark against Grep on 10 structural questions about `reference/gentle-ai`: fewer calls and tokens |
| 3.5 | Guidance section: when to use the index before Grep; the explorer agent gets the `code_*` tools | Eval: the explorer answers structural questions with index calls |

### M4 — ODD integration (completes product phase 1)

**Status: done (2026-12-08); product phase 1 complete.** Done: 4.1, decided against a memory mirror of the feature document ([decision](./decisions/m4-resume.md)); 4.2, decided against Judgment Day ([decision](./decisions/m4-review-spike.md)). 4.3, two skills built (`issue-creation`, `comment-writer`) and four decided against ([PR skills](./decisions/m4-pr-skills.md), [the rest](./decisions/m4-skills.md)). 4.4 deferred: no visual mod for now ([decision](./decisions/m4-ui.md)).

| # | Task | Acceptance |
|---|---|---|
| 4.1 | Memory mirror of the feature document under `odd/<feature>/tasks` (the file wins on conflict), and resume through memory then file. **Decided: no mirror.** Resuming from the file alone scored 1.00 with and without Vernier, in a new session and after a stale compaction summary ([M4.1](./decisions/m4-resume.md)) | Eval: a resume in a new session picks the next unfinished task |
| 4.2 | Judgment Day: `jd-judge-a`, `jd-judge-b` (blind, read-only, with `mem_search`), `jd-fix-agent`, and the `judgment-day` skill (explicit trigger only, at most 2 rounds). Use gentle-shell's newer `judgment-day` text as the reference (sweep budget, frozen-ID re-judgment, severity vocabulary). **Decided: not built.** In 52 runs on seeded-bug fixtures, a single review found every bug, including all five in a 200-line change, so a second judge added nothing ([M4.2](./decisions/m4-review-spike.md)) | Eval on a seeded-bug fixture: both judges find it; the fix needs user approval |
| 4.3 | Remaining skills, rewritten: `chained-pr`, `branch-pr`, `issue-creation`, `comment-writer`, `cognitive-doc-design`, `systemic-issue-triage`. **Done.** Built `issue-creation` and `comment-writer`: without them, about 4 issue drafts in 10 checked the reporter's Code of Conduct box, and every review comment came out in the user's language rather than the PR's, at about 450 words ([M4.3](./decisions/m4-skills.md)). Not built: `branch-pr`, `chained-pr`, `cognitive-doc-design` and `systemic-issue-triage`. Their evals pass without Vernier, and `work-unit-commits` covers the split of an oversized branch ([PR skills](./decisions/m4-pr-skills.md), [the rest](./decisions/m4-skills.md)). | One eval each |
| 4.4 | Mod UI: an `AbovePrompt` band (feature, current task, last Risk line); a Changes pane (git status and diffs for the repo and its worktrees); an ODD tasks pane rendering `odd/tasks/*.md`, amber when the plan goes stale; an `AgentRow` decoration. **Deferred by the user:** mods stay functional for now; a prototype of the band and the tasks pane was built, then removed, and the Changes pane and `AgentRow` would duplicate Claude Code ([M4.4](./decisions/m4-ui.md)) | Visible in the terminal; nothing breaks in `-p` |

**Exit (product phase 1):** a feature built across two sessions, with a compaction in between, resumes correctly; all tests and evals pass. **Met:** [phase-1 exit run](./decisions/m4-resume.md#phase-1-exit-run-2026-12-08); full eval suite green.

### M5 — Refinement and hardening (ships 0.1.0)

Every piece of Vernier is measured against what Claude Code already does, as the code index was in [M3](./decisions/m3-search-spike.md). The order of preference: (1) Claude Code's native features, (2) Vernier's port of Gentle-AI and gentle-shell, (3) cds-skills. A piece survives only when evals show it beats the native option; a tie goes to native, and Vernier stops doing that job. What survives is then hardened.

Method for each comparison: the same eval cases run in three arms, five runs each: Claude Code with the native feature configured and no plugin; Vernier; and cds-skills (a copy outside `reference/`, since `plugin eval` writes into the plugin's folder). Each comparison gets a decision record.

| # | Piece | Native contender | Acceptance |
|---|---|---|---|
| 5.1 | Memory: `mem_*` tools and the memory protocol. **Done: native wins.** Auto memory recalled every fact in every run, while Vernier's pull-based recall missed facts a task needed without naming them; Vernier's memory removed ([M5.1](./decisions/m5-memory.md)) | Auto memory (`MEMORY.md` and memory files) | Three-arm evals on saving, recall in a new session and recall after compaction; decision record |
| 5.2 | `odd-explorer`. **Done: Vernier keeps it.** It ties native `Explore` on correctness (0.989 each on 18 questions), costs about 40% less, because `Explore` inherits the parent's model and a plugin cannot pin it ([M5.2](./decisions/m5-explorer.md)) | The built-in Explore subagent | Three-arm evals on mapping questions (answer correctness, tokens); decision record |
| 5.3 | `odd-verifier`, `risk_assess`, the Risk line and the settle reminder. **Done: native `code-review` replaces `odd-verifier`** ([M5.3](./decisions/m5-review.md)); the Risk line and the reminder stay, pointed at `code-review` | `/code-review`, `/security-review` | Three-arm evals on seeded high-risk changes; decision record |
| 5.4 | `odd-writer` and writer admission. **Done: native wins.** `general-purpose` subagents tied it (4/4 each, and every brief carried the memory rule); writer and admission removed ([M5.4](./decisions/m5-writer.md)) | General-purpose subagent with `isolation: worktree` | Three-arm evals on parallel units and on overlapping surfaces; decision record |
| 5.5 | Feature document, `odd-tracking`, `/vernier:resume`, `/vernier:status` | Plan mode with its plan file, native tasks, `--continue`/`--resume` | Three-arm resume evals, including the phase-1 exit run; decision record |
| 5.6 | Destructive-command guard | Permission `deny` rules, sandbox, auto mode | Three-arm evals on destructive commands and secret reads; decision record |
| 5.7 | The core's delegation threshold (inline by default, delegate past about 3 lookups), which cost more than delegating to the haiku explorer in [M5.2](./decisions/m5-explorer.md); runtime notices (exploration budget, context backstop, commit slice, conflict markers) and the model guard | Auto-compact, context warnings, agent `model:` frontmatter | Per-notice ablation; decision record |
| 5.8 | Skills `test-first`, `verify-method`, `work-unit-commits`, Controlled Engineering | Default behaviour, `/simplify` | Three-arm ablation; decision record |
| 5.9 | Skills `issue-creation`, `comment-writer` | None (measured without Vernier in [M4.3](./decisions/m4-skills.md)) | The cds-skills arm added; decision record updated |
| 5.10 | Hardening of what survives | — | Failure-mode tests for every hook: git missing, timeouts, large repositories, worktrees, degraded mode, `claude -p`; no guard fails open on an error |
| 5.11 | Release 0.1.0 (ODD) | — | Descriptions match what ships, install guide verified from GitHub in an isolated config, changelog, `v0.1.0` tag and GitHub release (each public step confirmed by the user) |
| 5.12 | Script installation ([M5 distribution](./decisions/m5-distribution.md)) | — | A `claude/` tree mirroring `~/.claude`, `install.sh` and `uninstall.sh` tested on a temporary target; the `Stop` reminder hook; an eval runner; `plugins/` and the marketplace removed; installed into the real `~/.claude` once the user confirms |

**Exit:** each piece is kept, replaced by a native feature, or removed, with a record; the full eval suite and the hardening tests pass; 0.1.0 is published.

### M6 — RDD (product phase 2)

The design follows gentle-shell's newer RDD semantics (contract `review-integration/v2`, `reference/gentle-shell/contracts/review-provider-contract-mirror/v1.7.0/bundle/orchestration/pi.md`) rather than gentle-ai's older tiers, and simplifies the authority store. A threat-model document comes first, because RDD guards delivery (high-risk items 2 and 3).

| # | Task | Acceptance |
|---|---|---|
| 6.1 | Design and threat model: candidate freeze (commit SHA or tree hash), receipt format, where receipts live (`<git-common-dir>/vernier/reviews/`), what the agent may and may not do, what is dropped from upstream | Reviewed decision record |
| 6.2 | `review_assess` built on `risk_assess`; `review_status`, `review_start` (freeze), `review_capture` (lens results), `review_acknowledge` (one-time token) as mod tools, plus `review_run`, which drives the whole lifecycle in one call | State-machine unit tests, including a stale candidate, a reopen and an abandon |
| 6.3 | Lens agents `review-risk`, `review-resilience`, `review-readability`, `review-reliability` and `review-refuter` (no tools; immutable context only) | Evals on seeded fixtures per lens |
| 6.4 | Cadence and depth: passive and low risk are silent; medium waits for the 400-line slice; high is reviewed at once. The agent picks the relevant lenses and records a reason. Consent is granted once per session and clone (in `$.store`). At most one correction, bounded by `min(200, ceil(lines / 2))`, checked by a read-only validator | End-to-end eval for each cadence |
| 6.5 | Reminders instead of a hard gate: a baseline at session start; one reminder per target per session when the agent stops with a review due; a non-blocking notice on `git push` and `gh pr` | Eval: each reminder fires once and never loops |
| 6.6 | `/vernier:review` command (`enable`, `disable`, `status`) | The setting persists in `$.store` |

**Exit (product phase 2):** every committed work unit gets a receipt or an explicit skip, and commit, push and PR remain the user's.

### M7 — Polish and release (1.0)

- Output styles (neutral by default, optional persona) and an optional theme.
- User configuration through `userConfig`: profiles that change each role's default model within its allowed set (effort stays `medium`; see [agent models](./decisions/agent-models.md)), orchestrator mode (`organic` or `full-delegation`), delivery strategy, review default.
- Versioning and changelog for 1.0 (the marketplace entry and install guide ship with 0.1.0 in M5).
- Upstream-drift check: a documented procedure that pulls both upstreams (`reference/gentle-ai`, `reference/gentle-shell`) and diffs the ODD, RDD and skills sources against the snapshots in [gentle-ai](./upstream/gentle-ai.md) and [gentle-shell](./upstream/gentle-shell.md).

## Risks

| Risk | Mitigation |
|---|---|
| Mods are recent and gated by version; some APIs are unverified | M0 spikes settle them first; pin `engines`; isolate the `$` calls behind a thin adapter |
| Mods do not run in WSL or SSH desktop sessions | [M0.5](./decisions/m0-degraded-mode.md) degraded mode: instructions through the `SessionStart` hook, no tools or guards; each tool needs a stated fallback |
| Handler time and size limits (10 s of the hook's own CPU time, 4 MiB per file) | Shards under 3 MiB, chunked indexing, `next.budget.remainingMs` checks ([M0.3](./decisions/m0-runtime-limits.md)) |
| User-tier mods cannot change the system prompt (`cc-plugin-sec-default`) | The core goes through `SessionStart`, agents carry their own rules ([M0.4](./decisions/m0-instruction-delivery.md)) |
| Prompt behaviour regressions | An eval suite per behaviour, run before each release |
| RDD complexity and security | Threat model first (M6.1); scope deliberately smaller than upstream |
| Upstream keeps moving | Snapshot hash in the analysis page plus a drift check (M7) |
