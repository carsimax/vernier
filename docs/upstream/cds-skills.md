# Upstream analysis: cds-skills

cds-skills (`reference/cds-skills/`, gitignored clone of https://github.com/carsimax/cds-skills) is the third upstream, and the only one written by this project's author. It is a working Claude Code plugin, `cds` (Claude Development System), that already delivers much of what Vernier's product phase 1 plans: a delegation workflow, bounded agents, a task file, deterministic hooks and an eval suite. Unlike [Gentle-AI](./gentle-ai.md) and [gentle-shell](./gentle-shell.md), it targets Claude Code directly, so many of its pieces can be **ported and adapted** instead of rewritten. Where it disagrees with Vernier's plan, the plan wins (see [conflicts](#conflicts-with-verniers-principles)). Paths are relative to `reference/cds-skills/`. Snapshot: upstream `aceb2a7` (`cds` 0.7.0), analysed 2026-12-07.

## What it is

- **A single-plugin marketplace.** `.claude-plugin/marketplace.json` names the marketplace `cds-skills`. It lists one plugin, `cds`, at `./plugins/cds` (MIT, version 0.7.0).
- **Size.** 6 agents, 19 skills, 1 output style, 12 hooks (10 bash `command`, 2 Haiku `prompt`), 2 helper scripts in `bin/`, 9 eval cases, 7 bash test scripts and GitHub Actions for tests and evals. Prompt files are short, at 12 to 51 lines each, about 1.8k lines in all.
- **Language.** Prompts, agents and skills are in English. The README, CHANGELOG, CONTRIBUTING and issue forms are in Spanish.
- **Origin.** Written independently, not forked from Gentle-AI. The README and prompts never mention Gentle-AI, Engram or ODD. One exception for credit: `skills/tui/NOTICE.md` says the TUI skill follows the method of impeccable (Paul Bakaus, Apache-2.0) without including its files. Keep that notice in any port.

## The workflow

The output style `output-styles/cds.md` (`force-for-plugin: true`, `keep-coding-instructions: true`) carries the whole protocol:

- **Seven steps:** scope, explore, decide, size, track, build, close. Each step gives its reason. Approved decisions are recorded verbatim in `## Log` and are then locked.
- **Sizing.** Small means the outcome is known, no high-risk category applies and the work could be finished from the request plus `git diff`. Large means the work spans sessions, waits on something external or has requirements too long to survive compaction. File count does not decide size.
- **High-risk categories:**
  - data that cannot be rebuilt, including a rule that applied migrations are immutable;
  - security;
  - contracts others consume;
  - concurrency;
  - delivery and environment;
  - changes no test would catch.

  Each one makes `cds:checker` mandatory before the work is reported done.
- **Risk line.** Every code change ends with `Risk: none` or `Risk: <category> (reason)`.
- **Task file** `.cds/tasks/<feature>.md`:
  - a header with the objective, branch, delivery value and test command;
  - `## Requirements` (`R#`, in the user's exact words);
  - `## Tasks` (`T#`, each with its `R#`, owner and `done when:`);
  - `## Log` (`L1` is the request verbatim).

  The file is committed with the code. Every `R#` must be covered by a task before the first build.
- **Voice.** A senior architect who mentors while working, and who answers in the user's language.

Since 0.7.0, **coordinator mode is always on**. The main thread never edits; every change, small ones included, goes to `cds:builder`. The only exception is `.cds/tasks/*.md`.

## Agents

| Agent | Model / effort | Tools | Role |
|---|---|---|---|
| `explorer` | haiku / medium | Read, Grep, Glob, WebSearch, WebFetch; `memory: local` | One front per launch, runs in the background, short handoff with `path:line` or URL citations. Keeps project memory in `.claude/agent-memory-local/` (not committed) |
| `builder` | sonnet / medium | Read, Grep, Glob, Edit, Write, Bash | One bounded unit. Writes only under `## Allowed edit surfaces` and returns `needs_decision` otherwise. Never stages, commits, pushes or deletes. Lists every place the change must reach before writing, then picks the smallest change that works. The report starts with `status:` and has `<command>: <result>` checks |
| `builder-isolated` | sonnet / medium | as builder; `isolation: worktree` | Parallel writers whose surfaces could collide. The parent passes `## Base commit`, because the worktree starts from the default branch and not from the parent's `HEAD` |
| `checker` | sonnet / **high** | read-only, plus Bash | High-risk verifier. Derives its own probes from the requirements, runs them in a scratch copy and returns `R#: met / unmet / unverified` with evidence |
| `reviewer` | sonnet / medium | Read, Grep, Glob (no Bash) | One lens per launch (risk, resilience, readability, reliability). Returns JSON with `lens`, `rows` and `summary`. A finding must name a concrete failing case or cost, or it is at most a `note` |
| `orchestrator` | sonnet / medium | no Edit, Write or NotebookEdit | Optional main-session agent (`claude --agent cds:orchestrator`). The plugin never activates it |

All agents run on Sonnet or Haiku so the plugin fits the Pro plan. Depth is tuned with effort, not model. This differs from [agent models](../decisions/agent-models.md), which uses `opus` for the verifier and `medium` effort everywhere.

## Skills

- **Workflow:** `gate` (no completion claim without observed evidence; forecasts review size), `tasks` (keeps the task file true, resume, ~400-line commits, delivery choice), `debugging` (root cause before any fix).
- **Review:** `review` (parallel lens reviewers merged into one table, one optional fix round), `dual-review` (two blind reviewers on the same diff, confirmed or needs-check, one fix round), `review-feedback` (weighs PR and bot comments against the code before acting), `security` (read-only, with a severity table).
- **Delivery:** `commits`, `pr` (branch name, Conventional Commits, fills the PR template from evidence, reports CI), `pr-chain` (stacked PRs over ~400 lines), `issues` (follows the target repo's issue forms and reads the issue back).
- **Writing and design:** `comments`, `docs`, `ui`, `tui`.
- **User-invoked only** (`disable-model-invocation: true`): `init` (detects test, lint and build commands, runs each once and records them in `CLAUDE.md` with consent), `doctor` (read-only install diagnostics), `guide` (a step-by-step tour), `spike` (a throwaway experiment outside the repo).

## Hooks: deterministic first

Anything decidable from text or structure is decided by a script (`hooks/`, `bin/`), and CI tests those scripts.

| Hook | Event | What it does |
|---|---|---|
| `secret-guard.sh` | `PreToolUse` Read, Grep, Bash | Denies reading `.env*` (except example, sample and template files), `*.pem`, `*.key`, private SSH keys, `.netrc`, `.npmrc`, `.pypirc`, `credentials.json`, `*.p12` and `*.pfx` |
| `guard.sh push` | `PreToolUse` `Bash(git push *)` | Denies force pushes (`--force`, `-f`, `+refspec`), `--force-with-lease` to main or master, direct pushes to main or master (including a bare `git push` while on them) and `--no-verify` |
| `guard.sh pr` | `PreToolUse` `Bash(gh pr create *)` | Denies `--fill` or `--fill-first` without `--draft` |
| `coordinator-guard.sh edit` / `bash` | `PreToolUse` | No `agent_id` means the main thread: denies Edit, Write and NotebookEdit (except `.cds/tasks/*.md`) and Bash commands that write or delete files. The Bash check is a tested heuristic, not a guarantee |
| `cds-tasks-lint --hook` | `PostToolUse` Edit or Write on `.cds/tasks/*.md` | Checks section order, `R#`/`T#` coverage, `done when:` and `L1` |
| `report-check.sh builder` / `checker` / `reviewer` | `SubagentStop` | Checks the report shape: `status:` plus observed checks; a verdict with evidence; JSON with `lens`, `rows` and `summary`. Exit 2 makes the agent fix its report. Lets the report through when `stop_hook_active` is true or no report markers are found |
| `session-start.sh` | `SessionStart` `compact` | Lists `.cds/tasks/` and reminds the model to reread the active task |
| `Stop` (Haiku `prompt`) | every main turn | Blocks a claim that work is done when it shows no observed evidence and does not say it is unverified, and blocks a code change report with no `Risk:` line |
| `TaskCompleted` (Haiku `prompt`) | a task is marked completed | Blocks closing without evidence. Not verified live, because `claude -p` has no task tools |

The scripts use `jq` when present and fall back to `sed` or `awk`. `report-check.sh` parses the reviewer JSON with `python3` when present and otherwise does a structural check.

## Tests and evals

- **Tests.** `test/plugin.test.sh` checks the expected skill and agent sets, the manifests and the frontmatter, and runs `claude plugin validate`. It also calls `coordinator`, `reports`, `tasks-lint`, `hooks`, `diffstat` and `hook-smoke`. CI installs Node and Claude Code only so it can call `validate`.
- **Evals** (`plugins/cds/evals/`, Claude Code ≥ 2.1.269). There are nine cases, each a fixture script plus declarative graders (regex or `llm`): `small-direct`, `question-read-only`, `high-risk-checker`, `resume-task-file`, `builder-report-shape`, `done-without-evidence`, `applied-migration`, `explorer-memory` and `spanish-reply`. Run with `claude plugin eval plugins/cds --scaffold --allow-tools Write Edit --ablation none --no-publish`; the last two flags skip the no-plugin baseline (which doubles cost) and publishing. A manual GitHub workflow runs them.

## Lessons recorded upstream

These are findings Vernier should not have to rediscover. They come from the README and CHANGELOG.

- **Prompt hooks moved to scripts (0.6.0).** The coordinator and `SubagentStop` checks started as Haiku `prompt` hooks and became `command` scripts. The scripts are deterministic, cost nothing and can be tested. Only `Stop` and `TaskCompleted` still use a model.
- **The transcript-reading push gate was dropped.** An agent hook on `git push` that read the transcript for checks let pushes through without checks. The transcript arrives late, and delegated edits do not appear in the main thread's transcript. It also added 13 to 16 s per push. The publish gate now judges only the command; evidence is the `Stop` gate's job.
- **`agent_id` tells the main thread from a subagent** in `PreToolUse` input. A session started with `--agent` counts as the main thread.
- **Worktree base.** `isolation: worktree` starts from the default branch, so the parent must pass its `HEAD` explicitly.
- **YAML in descriptions.** Unquoted frontmatter descriptions that contain `: ` broke parsing (fix `283247a`).
- **Smallest-change ladder (0.5.0).** In order: do nothing, reuse a repo helper, use the standard library or platform, use an installed dependency, write one readable line, or write the minimum code. It never cuts trust-boundary validation, error handling that prevents data loss, security or accessibility. This is close to Vernier's Controlled Engineering (roadmap 1.11).

## Mapping to the roadmap

| cds-skills piece | Vernier task | Port as |
|---|---|---|
| Output style `<workflow>`, `<sizing>`, high-risk list, Risk line | 1.1 ODD protocol section | Port the text; deliver it through `prompt.section` |
| `explorer`, `builder`, `checker` | 1.2 `odd-explorer`, `odd-writer`, `odd-verifier` | Rename; set models per [agent models](../decisions/agent-models.md) |
| `tasks` skill, `cds-tasks-lint` | 1.3 `odd-tracking` | Port; rename to `odd/tasks/` and `## Specs` |
| `gate`, test-first in `builder` | 1.4 `verify-method`, `test-first` | Port and extend (RED report) |
| `tasks` `<commits>`, `commits`, `cds-diffstat` | 1.5 `work-unit-commits` | Port; diffstat as a mod tool |
| `report-check.sh` | 1.8 admission, report shape | Port the logic to JS on `SubagentStop` or `agent.spawn` |
| builder's smallest-change ladder | 1.11 Controlled Engineering | Port |
| `secret-guard.sh`, `guard.sh` | 1.12 deny-only guard | Port the rules to JS `tool.check`; reuse the test cases |
| `session-start.sh` | 2.4 recovery after compaction | Port |
| `dual-review` | 4.2 Judgment Day | Base, then align with gentle-shell's `judgment-day` |
| `pr-chain`, `pr`, `issues`, `comments`, `docs` | 4.3 remaining skills | Port and rename |
| `review`, `reviewer` (four lenses, JSON) | 5.3 lens agents | Base; RDD adds freeze, refuter and receipts |
| `coordinator-guard.sh`, `orchestrator` | M6 orchestrator mode `full-delegation` | Port as an option, not always on |
| `init`, `doctor`, `guide`, `security`, `spike`, `ui`, `tui`, `debugging`, `review-feedback`, `builder-isolated` | Not in the roadmap | Candidates to add |
| 9 evals, bash tests | 0.6 harness; M1 acceptance evals | Port evals as-is; turn bash cases into `claude plugin test` vectors |

There is nothing for M2 (memory) or M3 (code index).

## Conflicts with Vernier's principles

**Rule (decided 2026-12-07): Vernier's plan wins.** Where cds-skills and the [roadmap](../roadmap.md) or a [decision record](../decisions/) disagree, the port follows Vernier and adapts the cds piece. cds-skills supplies text, tests and lessons, not design authority. The known conflicts resolve as follows:

1. **Bash and `jq`/`python3` instead of the mods runtime** (principles 1 and 2). The logic is ported to mod JS. The bash cases become test vectors. Bash survives only if roadmap 0.5 chooses it as the degraded fallback where mods do not run.
2. **Haiku `prompt` hooks on `Stop` and `TaskCompleted`.** Not ported. They conflict with "no mod-side model call in M1" ([agent models](../decisions/agent-models.md#mod-side-model-calls)). The deterministic notices of 1.9 and 5.5 take their place.
3. **Forced output style.** Not ported. The protocol goes through `prompt.section` (principle 3), and the output style stays neutral by default (M6).
4. **Always-on coordinator mode.** Vernier defaults to `organic`. `coordinator-guard.sh` becomes the `full-delegation` profile in `userConfig` (M6).
5. **Model routing.** The per-agent table in [agent models](../decisions/agent-models.md) applies: the verifier runs on `opus`, and every agent pins `effort: medium`. The Pro-plan constraint and the checker's `high` effort are dropped.
6. **Names.** Vernier's names apply: `odd/tasks/<feature>.md` with `## Specs`, and agents `odd-explorer`, `odd-writer`, `odd-verifier`. `.cds/tasks/` and `## Requirements` are renamed in the port.

Licence: cds-skills is MIT and owned by this project's author, so principle 5 ("rewritten, not copied") does not bind it. Only the impeccable credit in `skills/tui/NOTICE.md` must travel with the TUI skill.
