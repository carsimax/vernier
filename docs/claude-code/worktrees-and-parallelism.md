# Worktrees and parallelism

Claude Code offers several ways to run work in parallel. They differ in who holds the plan and where edits land. This page covers git worktrees (`--worktree`, `EnterWorktree`, subagent isolation), background sessions and agent view, background subagents and forks, `/batch`, dynamic workflows, and agent teams. Snapshot of the official docs fetched 2026-12-07.

Related: [CLI reference](./cli-reference.md), [subagents](./subagents.md), [hooks](./hooks.md) (`WorktreeCreate`, `WorktreeRemove`, `TeammateIdle`, `TaskCreated`, `TaskCompleted`), [settings](./settings.md), [scheduling](./scheduling.md), [integrations](./integrations.md) (desktop app parallel sessions, cloud sessions).

---

## 1. Choosing a mechanism

| Mechanism | What it is | Who decides next step | Scale | Isolation of edits |
| :- | :- | :- | :- | :- |
| Subagent | Worker Claude spawns inside one session | Claude, turn by turn | A few per turn (default limit at least 20 concurrent) | Shared working dir unless `isolation: worktree` |
| Fork (`/subtask`) | Background subagent inheriting the conversation | Claude | One per request | Shared working dir |
| `/batch` | Bundled skill: decompose a large change into 5-30 units, one background subagent per unit | Claude (plan approved by you) | 5-30 units | One worktree per unit |
| Dynamic workflow | JavaScript script executed by a runtime that spawns many subagents | The script | Dozens to hundreds of agents | Per agent configuration |
| Agent team (experimental) | Lead session supervising peer sessions with a shared task list and messaging | Lead agent | A handful of long-running peers | Per teammate |
| Background session (`--bg`, agent view) | Independent full sessions you dispatch | You | As many as quota allows | Auto-moved into a worktree before editing |
| `--worktree` session | Manual parallel sessions in separate terminals | You | Any | Dedicated worktree |

Comparison table from the workflows page:

| | Subagents | Skills | Agent teams | Workflows |
| :- | :- | :- | :- | :- |
| Intermediate results live in | Claude's context | Claude's context | Shared task list | Script variables |
| Repeatable artifact | Worker definition | Instructions | Team definition | The orchestration itself |
| Interruption | Restarts the turn | Restarts the turn | Teammates keep running | Resumable in same session |

---

## 2. Git worktrees

A git worktree is a separate working directory with its own branch that shares history and remotes with the main checkout.

### 2.1 Start a session in a worktree

```bash
claude --worktree feature-auth     # or: claude -w feature-auth
claude -w                          # auto-generated name, e.g. bright-running-fox
claude -w '#123'                   # branch from PR #123 fetched from origin
claude -w feature-auth --tmux      # open in a tmux session / iTerm2 panes
```

- Default location: `<repo>/.claude/worktrees/<name>/` on a new branch `worktree-<name>`.
- Interactive runs require workspace trust in that directory first; `claude -p --worktree` skips the trust check.
- Add `.claude/worktrees/` to `.gitignore`.
- A worktree is a fresh checkout: install dependencies there.

### 2.2 `EnterWorktree` / `ExitWorktree` tools

Ask Claude to "work in a worktree" and it calls `EnterWorktree` to create one and move the session there; it can switch to another worktree under `.claude/worktrees/` the same way. Entering a path outside `.claude/worktrees/` asks for approval and moves the working directory, write access, and project config (CLAUDE.md, settings) with it.

Gotchas:
- `${CLAUDE_PROJECT_DIR}` in hooks stays at the original project root; the hook input's `cwd` field follows the worktree.
- If `permissions.blockWritesOutsideWorkingDirectories` is on, both worktree tools are removed. Use `claude --worktree`, `claude --bg --worktree`, or `worktree.bgIsolation: "none"` instead.

### 2.3 Isolation enforcement

A session started with `--worktree` (without `--tmux`) or moved with `EnterWorktree` is isolated. Claude Code blocks (also for subagents it spawns):

- `Edit`/`Write`/`NotebookEdit` targeting the main checkout;
- Bash/PowerShell/Monitor commands whose working directory resolves to the main checkout;
- git redirects into the main checkout (`git -C`, `--git-dir`, `GIT_DIR`, `GIT_WORK_TREE`, `cd` + git);
- commands whose git usage cannot be verified from the text.

Not covered: non-git shell writes into the main checkout (e.g. `cp`, redirects) are not detected by these checks.

### 2.4 Isolate subagents

Ask "use worktrees for your agents", or set frontmatter in a custom subagent:

```markdown
---
name: refactorer
description: Applies mechanical refactors across many files
isolation: worktree
---
Apply the requested refactor across every affected file, then run the tests
and report the results.
```

On finish: a clean worktree with no new commits can be removed immediately; otherwise it stays until the periodic sweep (older than `cleanupPeriodDays`, and only if it holds no work). Claude Code takes a `git worktree lock` during an agent's first run. A subagent in its own worktree loads instruction files from the main conversation, not from the worktree.

### 2.5 Customization

| Option | Effect |
| :- | :- |
| `worktree.baseRef: "fresh"` (default) | Branch from the remote default branch (fetched if older than 24 h, 5 s cap). |
| `worktree.baseRef: "head"` | Branch from current local `HEAD` (carries unpushed work). Branch names are not accepted. |
| `.worktreeinclude` (repo root, `.gitignore` syntax) | Copy matching **gitignored** files (e.g. `.env`) into each new worktree. |
| `worktree.bgIsolation: "none"` | Background sessions edit the working copy directly. |
| `WorktreeCreate` / `WorktreeRemove` hooks | Replace git logic (SVN, Perforce, Mercurial). The create hook prints the directory path on stdout. |

Non-git example (`settings.json`):

```json
{
  "hooks": {
    "WorktreeCreate": [
      { "hooks": [ { "type": "command",
        "command": "bash -c 'NAME=$(jq -r .name); DIR=\"$HOME/.claude/worktrees/$NAME\"; svn checkout https://svn.example.com/repo/trunk \"$DIR\" >&2 && echo \"$DIR\"'" } ] }
    ]
  }
}
```

### 2.6 What worktrees share with the main checkout

- The `.git` directory.
- Project-scope plugins.
- Permission approvals ("don't ask again" saves to the main checkout's `.claude/settings.local.json`).
- Untracked `.claude/skills`, `.claude/agents`, `.claude/commands` (read-through when the worktree lacks them).
- Auto memory (`~/.claude/projects/<project>/memory/` is keyed by repository).

### 2.7 Cleanup

On exiting an interactive worktree session: clean + unnamed is removed automatically; with changes, untracked files, or new commits you are prompted to keep or remove. Gitignored files (e.g. `.env`) do not count as work and can be lost. `-p` runs never clean up; remove with `git worktree remove [--force]` (and `git worktree unlock` if locked).

---

## 3. Background sessions and agent view

Agent view (research preview) is a full-terminal dashboard of background sessions, opened with `claude agents`.

| Action | How |
| :- | :- |
| Open agent view | `claude agents` (`--cwd <path>` to filter), or `←` on an empty prompt |
| Dispatch | Type a prompt in agent view and press `Enter` (each prompt = new session) |
| Dispatch from shell | `claude --bg "task"`, `claude --bg --name fix "task"`, `claude --agent code-reviewer --bg "task"` |
| Background current session | `/background [prompt]` (alias `/bg`) or `←` on an empty prompt |
| Copy session into background | `/fork [prompt]` |
| Peek and reply | `Space` on a row |
| Attach / detach | `Enter` or `→` / `←` on an empty prompt; `claude attach <id>` |
| Logs / stop / restart / remove | `claude logs`, `claude stop`, `claude respawn`, `claude rm` |
| Scripted listing | `claude agents --json [--all]` |
| Run a shell job | `claude --bg --exec 'pytest -x'` |

Isolation: a dispatched or `--bg` session moves itself into a worktree under `.claude/worktrees/` before editing, except when you backgrounded an already-open session, it is already in a linked worktree, the directory is not a git repo (and no `WorktreeCreate` hook), or the write is outside the working directory. When it edits in a worktree it entered itself, it commits without asking, pushes when a remote exists, may open a draft PR, and never pushes to `main`/`master`, force-pushes, or merges; your git instructions in the task or `CLAUDE.md` take precedence.

Sessions are hosted by a supervisor process (`claude daemon status|logs|run|stop`). Each session consumes quota independently.

Gotchas: `--bg` cannot be combined with `-p`; resuming with `--bg --continue` starts a copy under a new ID.

---

## 4. Background subagents and forks

- With nothing configured, subagents spawned from the main conversation start in the **background** (except `web-fetch`). Their permission prompts surface in the main session naming the subagent.
- In `-p` and the Agent SDK, Claude may wait for a subagent; in interactive sessions, turn off "fork mode" (on by default) to let Claude wait.
- Concurrent subagent limit: at least 20 by default; set `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` (v2.1.217+). Ultracode sessions are exempt.
- `/subtask <task>` spawns a forked subagent that inherits the conversation.
- `/tasks` (alias `/bashes`) lists background work; `Ctrl+X Ctrl+K` stops all background subagents.
- Rewind does not restore edits by background subagents (see [interactive features](./interactive-features.md#4-checkpoints-and-rewind)).

Details: [subagents](./subagents.md).

### `/batch`

`/batch <instruction>` (bundled skill) researches the codebase, decomposes the change into 5-30 independent units, presents a plan, then spawns one background subagent per unit in its own worktree; each implements, runs tests, and opens a PR or reports. Requires a git repository or a `WorktreeCreate` hook.

---

## 5. Dynamic workflows

A dynamic workflow is a JavaScript script that orchestrates many subagents; a runtime executes it in the background while the session stays responsive. Available on paid plans, API access, Bedrock, Agent Platform, Foundry (on Pro, enable in `/config`).

| Action | How |
| :- | :- |
| Run the bundled workflow | `/deep-research <question>` (cited, cross-checked report; requires WebSearch) |
| Request a workflow for one task | Put `ultracode` in the prompt, or ask "use a workflow" |
| Let Claude decide for every task | `/effort ultracode` (or `claude --effort ultracode`, which also sets `xhigh`); off with `/effort ultracode off`; persistent via `ultracode` setting |
| Watch / pause / resume / save runs | `/workflows`; press `s` on a run to save it |
| Save locations | `.claude/workflows/` (project, shared) or `~/.claude/workflows/` (personal); runs as `/<name>`; project wins on name clash |
| Ship in a plugin | `workflows/` directory at plugin root (or `workflows` manifest field); invoked as `/<plugin>:<meta.name>` |
| Authoring reference | `/workflow-authoring` skill |

Runtime limits: no mid-run user input (pauses only for permission prompts and usage-limit waits); the script itself has no filesystem/shell access and cannot `import()`; up to 16 concurrent agents by default (`CLAUDE_CODE_WORKFLOW_MAX_CONCURRENT_AGENTS`, 1-256); max 4,096 items per `parallel()`/`pipeline()` call; 1,000 `agent()` calls per run. Runs are resumable within the same session.

Disable: `/config` toggle, `"disableWorkflows": true`, or `CLAUDE_CODE_DISABLE_WORKFLOWS=1` (also disables ultracode). Organizations can set it in managed settings.

Cost: every workflow agent sends its own requests; agents with identical model/effort/tools/cwd share prompt-cache prefixes.

---

## 6. Agent teams (experimental)

Agent teams coordinate multiple Claude Code instances: a **lead** session assigns work and synthesizes results; **teammates** have independent context windows, a shared task list, and direct messaging.

Enable (disabled by default):

```json
{ "env": { "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1" } }
```

Then describe the team in natural language:

```text
Spawn three teammates to explore this from different angles:
one on UX, one on technical architecture, one playing devil's advocate.
```

| Topic | Detail |
| :- | :- |
| Display | `teammateMode`: `in-process` (default; agent panel under the prompt), `auto` (split panes inside tmux/iTerm2), `tmux`, `iterm2`. Session flag: `--teammate-mode`. iTerm2 needs the `it2` CLI and the Python API enabled. |
| Talk to a teammate | Select it in the agent panel and press `Enter`. |
| Tasks | pending / in progress / completed, with dependencies; lead assigns or teammates self-claim (file locking prevents races). |
| Shut down | "Ask the researcher teammate to shut down"; team config is removed when the lead exits normally. |
| Quality gates | Hooks `TeammateIdle`, `TaskCreated`, `TaskCompleted` (exit code 2 blocks and sends feedback). |
| Subagent definitions | Teammates can reuse subagent definitions. |
| Limits | Requires an interactive session (not `-p` / SDK). Significantly higher token use. Enabling teams makes named subagents launch as teammates. |

Use agent teams for research/review, independent modules, competing-hypothesis debugging, and cross-layer work; avoid them for sequential tasks or same-file edits.

---

## 7. Related: cross-session messaging and cloud parallelism

- Sessions on the same machine can message each other (cross-session messaging; `@` suggests live sessions, `/list-agents` lists reachable agents). See the official cross-session messaging page.
- Cloud sessions (`claude --cloud`, claude.ai/code) run in Anthropic-managed VMs in parallel; see [integrations](./integrations.md#claude-code-on-the-web).
- The desktop app runs each parallel session in its own worktree.

---

## Sources

- https://code.claude.com/docs/en/worktrees
- https://code.claude.com/docs/en/agent-view
- https://code.claude.com/docs/en/workflows
- https://code.claude.com/docs/en/agent-teams
- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/commands
- https://code.claude.com/docs/en/cli-reference
