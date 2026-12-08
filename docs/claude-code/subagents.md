# Subagents

> Status: written from the official Claude Code documentation fetched on 2026-12-07 (see [Sources](#sources)). Version numbers such as "v2.1.296 or later" are quoted from the docs; Claude Code changes quickly, so re-check them against the docs for your installed version.

## What a subagent is

A subagent is a specialized assistant that Claude (the main conversation) delegates a task to. Each subagent:

- runs in **its own context window**, with its own system prompt, tool set and permission rules;
- receives a **delegation message** written by Claude, not your conversation history (except a [fork](#forks));
- returns **only its final report** to the main conversation, so verbose search results, logs and file contents stay out of the main context;
- consumes usage from the same plan/account limits as the main conversation.

Use subagents to preserve context, enforce tool restrictions, reuse configurations across projects, specialize behavior with a focused prompt, and route work to cheaper models such as Haiku.

Subagents work **inside one session**. Related but separate features:

| Feature | What it is |
| :- | :- |
| Subagents (this page) | Workers inside one session that report back to the caller |
| Forks | Subagents that inherit the whole conversation ([below](#forks)) |
| Agent teams | Experimental: several Claude Code instances with a shared task list and mailboxes ([below](#agent-teams)) |
| Background agents / agent view | Independent parallel sessions monitored from one place |
| Cross-session messaging | Separate sessions passing messages to each other |
| Skills with `context: fork` | A skill whose content runs inside a subagent; see [skills.md](./skills.md#run-a-skill-in-a-subagent-context-fork) |

## Built-in subagents

Built-in subagents are registered by default in interactive sessions. Each inherits the parent conversation's permission rules.

| Agent | Model | Tools | Purpose |
| :- | :- | :- | :- |
| `Explore` | Parent conversation's model (special case: when the parent runs Fable, Explore runs on the `opus` alias with a Claude subscription / Console / LLM gateway, or stays on Fable on Bedrock, Google Cloud, Foundry and similar) | Includes Bash and MCP; **excludes** Edit, Write, NotebookEdit | File discovery, code search, codebase exploration. Claude passes a thoroughness level: **quick**, **medium**, or **very thorough** |
| `Plan` | Inherits the parent model (unless `CLAUDE_CODE_SUBAGENT_MODEL` is forced) | Includes Bash and MCP; excludes Edit, Write, NotebookEdit | Codebase research during plan mode |
| `general-purpose` | Parent model by default, following the [model order](#choosing-a-model) | Every tool available to subagents | Multi-step tasks needing both exploration and modification |
| `claude` | None of its own; follows the model order | Every tool available to subagents | Catch-all when no specialized agent fits; also the default agent for a dispatched background session |
| `statusline-setup` | Sonnet | (not listed) | Used by `/statusline` |
| `claude-code-guide` | Haiku | (not listed) | Answers questions about Claude Code features |
| `web-fetch` | Haiku (or the starting conversation's model when Haiku can't be used) | (not listed) | Reads web pages in sessions configured to use this subagent |

Notes:

- `Explore` and `Plan` start **without CLAUDE.md files and without the git status snapshot**, to stay fast and cheap.
- A user or project subagent named `Explore` **overrides** the built-in one (for example, to pin it to `model: haiku`).
- `CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS=1` removes only Explore and Plan (v2.1.198+).
- In `-p` (headless) mode and the Agent SDK, `CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS=1` removes all built-in types.
- Adding `Agent` to `permissions.deny` stops Claude from starting any subagent.
- An Agent tool call without `subagent_type` fails with `subagent_type is required` when no `general-purpose` agent exists to fall back to.

## Where custom subagents live (scope and precedence)

When several definitions share a `name`, the higher-priority location wins.

| Priority | Location | Scope | How to create |
| :- | :- | :- | :- |
| 1 (highest) | Managed settings directory: `.claude/agents/` inside it | Organization | Deployed by administrators via [managed settings](./settings.md) |
| 2 | `--agents '<json>'` CLI flag | Current session only | JSON at launch |
| 3 | `.claude/agents/` | Current project | Ask Claude, or create the file |
| 4 | `~/.claude/agents/` | All your projects | Ask Claude, or create the file |
| 5 (lowest) | Plugin `agents/` directory | Where the plugin is enabled | Ship in a plugin; see [../plugins/components.md](../plugins/components.md) |

Discovery details:

- **Project agents** are found by walking up from the current working directory to the repository root; every `.claude/agents/` on the way is scanned, and the definition **closest to the working directory** wins on a name clash.
- `.claude/agents/` and `~/.claude/agents/` are scanned **recursively**. Subfolders (`agents/review/`) are for organization only; identity comes solely from the `name` field. Two files with the same `name` in one directory: only one loads (`/doctor` reports this).
- **Plugin** `agents/` folders are also recursive, but there **the subfolder becomes part of the identifier**: `agents/review/security.md` in plugin `my-plugin` registers as `my-plugin:review:security`.
- Directories added with `--add-dir` / `/add-dir` also contribute their `.claude/agents/`.
- **Hot reload**: Claude Code watches `~/.claude/agents/` and `.claude/agents/` and picks up changes within seconds. Exceptions needing a restart: agents in `--add-dir` directories, and sessions started with `--disable-slash-commands` (no watching at all).

### Plugin subagent restrictions

For security, plugin subagents **ignore** `hooks`, `mcpServers` and `permissionMode` (and `initialPrompt`). Plugin authors should ship hooks in the plugin's `hooks/hooks.json` and MCP servers in its `.mcp.json` instead, which apply whenever the plugin is enabled. Alternatively, copy the agent file into `.claude/agents/` or `~/.claude/agents/`.

## File format

A subagent is a Markdown file with YAML frontmatter; the body is the system prompt.

```markdown
---
name: code-reviewer
description: Reviews code for quality and best practices
tools: Read, Glob, Grep
model: sonnet
---

You are a code reviewer. When invoked, analyze the code and provide
specific, actionable feedback on quality, security, and best practices.
```

The subagent receives this system prompt plus basic environment details (such as the working directory), **not** the full Claude Code system prompt.

### Frontmatter reference

Only `name` and `description` are required. Field names are camelCase and must match exactly; **unknown fields are ignored silently** (since v2.1.296, `claude --debug` logs `does not recognize or apply` with a suggested correction in `~/.claude/debug/<session-id>.txt`).

| Field | Required | Description |
| :- | :- | :- |
| `name` | Yes | Unique identifier, max 256 characters (for example `code-reviewer`). Hooks receive it as `agent_type`. Filename need not match. Must not contain `:` (reserved for plugin scoping) or start with `-` |
| `description` | Yes | When Claude should delegate to this subagent. Add phrases such as "use proactively" to encourage automatic delegation |
| `tools` | No | Allowlist of tools, as a comma-separated string (`Read, Grep, Bash`) or YAML list. Omitted = inherit every tool available to subagents. Supports `mcp__server__*` and `Agent(type1, type2)` (the latter only for `--agent` main-thread agents). If nothing resolves, launch fails ("Agent would be spawned with zero tools"). Use `skills`, not `Skill`, to preload skills |
| `disallowedTools` | No | Denylist removed from the inherited or listed tools. Applied **before** `tools`. An entry with a specifier such as `Bash(git push *)` removes the **whole** tool |
| `model` | No | `sonnet`, `opus`, `haiku`, `fable`, a full model ID (for example `claude-opus-5-5`), or `inherit`. Omitted = [model order](#choosing-a-model) |
| `permissionMode` | No | `default`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions`, `plan`, or `manual` (alias for `default`). Ignored for plugin subagents. See [Permission modes](#permission-modes) |
| `maxTurns` | No | Maximum agentic turns. At the limit, the output is returned marked partial (v2.1.246+) and can be resumed |
| `autoCompactWindow` | No | Lower this subagent's auto-compact window to a token count `>= 100000` (v2.1.296+) |
| `skills` | No | Skills whose **full content** is preloaded at startup (first 32 distinct names). Does not restrict access: unlisted skills remain invocable via the Skill tool. Skills with `disable-model-invocation: true` cannot be preloaded |
| `mcpServers` | No | Extra MCP servers: either a name of an already-configured server (string) or an inline definition keyed by server name (`stdio`, `http`, `sse`, `ws`). Ignored for plugin subagents |
| `hooks` | No | Lifecycle hooks scoped to this subagent. Ignored for plugin subagents. See [hooks.md](./hooks.md) |
| `memory` | No | Persistent memory scope: `user`, `project`, or `local` |
| `background` | No | `true` keeps the subagent in the background even when Claude asks to wait for it |
| `omitClaudeMd` | No | `true` starts without user/project/local CLAUDE.md files (managed policy files still load, except for managed subagents). Ignored when run as main agent (v2.1.271+) |
| `effort` | No | `low`, `medium`, `high`, `xhigh`, `max` (availability depends on model). Overrides session effort but not `CLAUDE_CODE_EFFORT_LEVEL` |
| `isolation` | No | `worktree`: run in a temporary git worktree. The copy branches from the **default branch**, not the parent's `HEAD`; the worktree can be removed if no changes were made |
| `color` | No | Display color in the task list and transcript: `red`, `blue`, `green`, `yellow`, `purple`, `orange`, `pink`, `cyan` |
| `initialPrompt` | No | Auto-submitted first user turn when the agent runs as the main session agent (`--agent` or `agent` setting). Commands and skills in it are processed. Ignored for plugin subagents |
| `experimental` | No | Map of experimental options. Only `cacheTtl: 5m` or `cacheTtl: 1h` is documented (prompt cache lifetime, v2.1.248+). Read only from subagent files |

```yaml
---
name: repo-auditor
description: Audits a large repository and reports what it finds
experimental:
  cacheTtl: 1h
---
```

### Files that are skipped

A file in a project, user, managed or `--add-dir` agents directory is skipped when:

- it has **no `name`** (treated as documentation kept beside the agents);
- the opening `---` is **not on the first line** (treated as having no frontmatter);
- `name` starts with `-`, contains `:`, or exceeds 256 characters (debug-log error);
- it has a `name` but **no `description`** (debug-log reason);
- the YAML does **not parse**.

Plugin subagents with no `name` or unparseable frontmatter still load, under their filename. Run `claude plugin validate .claude/agents` to find unparseable files before a session (it does not flag a missing `name`).

### `--agents` JSON definitions

```bash
claude --agents '{
  "code-reviewer": {
    "description": "Expert code reviewer. Use proactively after code changes.",
    "prompt": "You are a senior code reviewer. Focus on code quality, security, and best practices.",
    "tools": ["Read", "Grep", "Glob", "Bash"],
    "model": "sonnet"
  },
  "debugger": {
    "description": "Debugging specialist for errors and test failures.",
    "prompt": "You are an expert debugger. Analyze errors, identify root causes, and provide fixes."
  }
}'
```

- Each top-level key is the agent name (must not start with `-`).
- `prompt` replaces the Markdown body; it may be empty (v2.1.281+).
- Accepted fields: `description`, `tools`, `disallowedTools`, `model`, `permissionMode`, `mcpServers`, `hooks`, `maxTurns`, `autoCompactWindow`, `skills`, `initialPrompt`, `memory`, `effort`, `background`, `omitClaudeMd`, `isolation`. `color` and `experimental` are ignored.
- In `-p` mode, `--agents` also accepts a path to a JSON file (v2.1.281+): `claude -p --agents ./agents.json "Review my changes"`. Interactive sessions refuse a path.

## The `/agents` command

In current versions, running `/agents` **prints a reminder** to ask Claude to create the agent or to edit `.claude/agents/` and `~/.claude/agents/` directly. On v2.1.197 and earlier, `/agents` opened an interactive wizard with a **Running** tab (live subagents) and a **Library** tab (create, edit, delete). Use `/tasks` to see running subagents, their model and effort.

The quickest way to create an agent is to ask Claude:

```text
Create a personal code-improver subagent in ~/.claude/agents/ that scans
files and suggests improvements. Make it read-only and have it use Sonnet.
```

## Choosing a model

Resolution order (first match wins):

1. The per-invocation `model` parameter Claude passes on the Agent tool call (aliases only, not full IDs or `inherit`).
2. The `model` field in the definition (including `inherit`).
3. The `CLAUDE_CODE_SUBAGENT_MODEL` environment variable.
4. The main conversation's model (or the spawning subagent's model for a nested subagent).

Additional rules:

- `CLAUDE_CODE_SUBAGENT_MODEL` alone does **not** change Explore/Plan. To force one model everywhere (subagents, teammates, workflow agents), also set `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (v2.1.257+). Forks and `context: fork` skills with `model: inherit` still use the parent model.
- A family alias (`opus`) resolves to the **parent's version** when the parent is in the same family; use a full model ID to pin a different version.
- If an `availableModels` allowlist blocks the model, Claude Code falls back (newest permitted version of the family, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent model) and warns.
- Extended thinking is inherited from the main conversation; there is no per-subagent thinking setting.

```json
{
  "env": {
    "CLAUDE_CODE_SUBAGENT_MODEL": "haiku",
    "CLAUDE_CODE_SUBAGENT_MODEL_FORCE": "1"
  }
}
```

### Effort

The `effort` field sets the subagent's level. Claude may also pass an `effort` parameter per invocation (v2.1.292+), which overrides the field. `CLAUDE_CODE_EFFORT_LEVEL` beats both. Without field or parameter: `CLAUDE_CODE_EFFORT_LEVEL`, then the spawning subagent's effort (or a turn-level effort such as a skill's), then `CLAUDE_CODE_SUBAGENT_EFFORT`, then the session level (only if the subagent runs the main conversation's model).

## Controlling capabilities

### Available tools

Subagents inherit built-in and MCP tools of the main conversation, minus two filters:

1. **Always removed** (even if listed in `tools`): `Agent` at the depth limit, `AskUserQuestion`, `EndConversation`, `EnterPlanMode`, `ExitPlanMode` (unless `permissionMode: plan`), `propose_skills`, `ScheduleWakeup`, `WaitForMcpServers`, `Workflow`.
2. **Background subagents** (the default) keep only: all MCP tools, `SubagentHandback`, `Read`, `Grep`, `Glob`, `LSP`, `Bash`, `PowerShell`, `Edit`, `Write`, `NotebookEdit`, `WebFetch`, `WebSearch`, `TodoWrite`, `Skill`, `ToolSearch`, `EnterWorktree`, `ExitWorktree`, `Monitor`, `TaskStop`, `SendMessage`, `Artifact`, `ListPlugins`, `ListSkills`, `SearchPlugins`, `SearchSkills`, `REPL`. Other built-ins are removed silently.

Forks skip both filters and get the parent's exact tool pool.

### Restricting tools

```yaml
---
name: no-writes
description: Inherits the available tools except file writes
disallowedTools: Write, Edit
---
```

Note that `tools: Read, Grep, Glob, Bash` is **not** read-only: Bash can still modify files. To block specific Bash commands while keeping Bash, use a `permissions.deny` rule such as `Bash(git push *)` in settings (applies to main conversation and subagents).

MCP entries:

| Goal | Field | Entry |
| :- | :- | :- |
| All tools from one server | `tools` | `mcp__github__*` |
| Withhold one server | `disallowedTools` | `mcp__github` or `mcp__github__*` |
| Withhold every MCP tool | `disallowedTools` | `mcp__*` |

Gotcha: for a server name containing `__` (for example `reports__v2`), write `mcp__reports__v2__*` in `tools`; `mcp__reports` in `disallowedTools` also removes `reports__v2` tools.

### Restricting which subagents can be spawned

For an agent run as the main thread with `claude --agent`, `tools: Agent(worker, researcher), Read, Bash` allows only those subagent types. `Agent` alone allows any; omitting `Agent` allows none. Inside an ordinary subagent definition, the type list in parentheses is ignored. (`Task(...)` is a legacy alias: the Task tool was renamed Agent in v2.1.63.)

### Disabling specific subagents

```json
{
  "permissions": {
    "deny": ["Agent(Explore)", "Agent(my-custom-agent)"]
  }
}
```

Or `claude --disallowedTools "Agent(Explore)"`. `Agent(fork)` blocks forks.

### Scoping MCP servers to a subagent

```yaml
---
name: browser-tester
description: Tests features in a real browser using Playwright
mcpServers:
  # Inline: connected when the subagent starts, only for it
  - playwright:
      type: stdio
      command: npx
      args: ["-y", "@playwright/mcp@latest"]
  # Reference: reuses the session's existing connection
  - github
---

Use the Playwright tools to navigate, screenshot, and interact with pages.
```

Defining a server inline keeps its tool descriptions out of the main conversation's context. Inline servers from a project `.claude/agents/` file load only after the **folder containing the agent file is trusted** (a parent folder's trust does not count; since v2.1.238). Managed MCP policies, `--strict-mcp-config` and `--bare` still apply.

### Permission modes

If `permissionMode` is unset, the subagent inherits the main conversation's mode. The main mode can override the field:

- Main in `bypassPermissions`, `acceptEdits` or `auto`: the subagent uses that same mode; the field is ignored. In auto mode, the classifier also reviews the subagent's work and final report.
- Main in `plan`: the subagent stays in plan mode (except agent-team teammates).
- Main in `default` or `dontAsk`: the field applies, except `bypassPermissions` (v2.1.267+) and an unavailable `auto` keep the main mode.

| Mode | Behavior |
| :- | :- |
| `default` | Manual: prompts for permission |
| `acceptEdits` | Auto-accepts file edits and common filesystem commands in the working directory or `additionalDirectories` |
| `auto` | A background classifier reviews commands and protected-directory writes |
| `dontAsk` | Auto-denies calls that would prompt; explicitly allowed tools still work |
| `bypassPermissions` | Skips prompts; effective only when the main conversation also bypasses |
| `plan` | Read-only exploration |

### Preloading skills

```yaml
---
name: api-developer
description: Implement API endpoints following team conventions
skills:
  - api-conventions
  - error-handling-patterns
---

Implement API endpoints. Follow the conventions from the preloaded skills.
```

This is the inverse of `context: fork` in a skill: with `skills`, the agent owns the system prompt and loads skill content; with `context: fork`, the skill content is injected into the agent you name. See [skills.md](./skills.md).

### Persistent memory

| Scope | Location | Use when |
| :- | :- | :- |
| `user` | `~/.claude/agent-memory/<agent-name>/` | Learnings apply across all projects |
| `project` | `.claude/agent-memory/<agent-name>/` | Project-specific, shareable via VCS (recommended default) |
| `local` | `.claude/agent-memory-local/<agent-name>/` | Project-specific, not committed |

When enabled, the system prompt gains memory instructions plus the first 200 lines or 25 KB of `MEMORY.md`, and Read/Write/Edit are **added** to the tools (they work outside the memory directory too; remove with `disallowedTools`). Disabled when auto memory is off (`autoMemoryEnabled` or `CLAUDE_CODE_DISABLE_AUTO_MEMORY`).

### Hooks for subagents

Two places:

1. **Frontmatter `hooks`**: run only while that agent is active (as a subagent or as the `--agent` main agent). A `Stop` hook in frontmatter is converted to `SubagentStop` at runtime. Project agents' frontmatter hooks run only after you trust the folder containing the agent file (stricter than settings hooks; a `-p` session does not count as trusted).
2. **Settings hooks**: `PreToolUse`/`PostToolUse` from settings, managed policy and plugins also fire for subagent tool calls. `SubagentStart` and `SubagentStop` match on agent type name. A plugin-scoped name like `my-plugin:db-agent` contains a colon, so it is treated as an unanchored regex; anchor it as `^my-plugin:db-agent$`.

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---
```

```bash
#!/bin/bash
# ./scripts/validate-readonly-query.sh  (chmod +x, or the hook fails instead of blocking)
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')
if echo "$COMMAND" | grep -iE '\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE)\b' > /dev/null; then
  echo "Blocked: Only SELECT queries are allowed" >&2
  exit 2
fi
exit 0
```

```json
{
  "hooks": {
    "SubagentStart": [
      { "matcher": "db-agent",
        "hooks": [{ "type": "command", "command": "./scripts/setup-db-connection.sh" }] }
    ],
    "SubagentStop": [
      { "hooks": [{ "type": "command", "command": "./scripts/cleanup-db-connection.sh" }] }
    ]
  }
}
```

## Invocation

- **Automatic delegation**: Claude chooses based on your request, each agent's `description`, and context. Keep descriptions short: combined custom descriptions over **15,000 tokens** trigger a startup warning.
- **Natural language**: "Use the test-runner subagent to fix failing tests".
- **@-mention**: type `@` and pick the agent, for example `@"code-reviewer (agent)" look at the auth changes`, or type `@agent-<name>` / `@agent-my-plugin:code-reviewer` manually.
- **Whole session**: `claude --agent code-reviewer` (or a built-in like `Explore`, or `my-plugin:review:security`). The agent's prompt **replaces** the default system prompt (unless empty); CLAUDE.md still loads. Make it a project default with `{"agent": "code-reviewer"}` in `.claude/settings.json`; the flag wins over the setting.
- `-p` mode: `--append-subagent-system-prompt` / `--append-subagent-system-prompt-file` append text to every subagent's prompt (except forks).

In the transcript, a delegation appears as `code-improver(Suggest code improvements)`.

## Foreground and background

- **Foreground**: blocks the main conversation; permission prompts pass through.
- **Background**: runs concurrently; permission prompts surface in the main session naming the subagent (Esc denies just that call). Session-wide grants given there apply to the whole session.

With nothing configured, a subagent (other than `web-fetch`) spawned from the main conversation **starts in the background**. In interactive terminal, VS Code and desktop sessions, Claude can only wait for a subagent if **fork mode is turned off** (`CLAUDE_CODE_FORK_SUBAGENT=0`, then restart). `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1` makes Claude always wait (and disables Ctrl+B backgrounding). In `-p` and the SDK, Claude can wait on its own judgment.

Results of background subagents arrive as a **completion notification** in a later turn. Use `/tasks` to inspect running and recently finished subagents (rows linger 30 seconds; `x` stops or dismisses).

## Resuming and messaging (SendMessage)

Each invocation creates a new instance. To continue earlier work, ask Claude to resume it: Claude uses the `SendMessage` tool with the agent's **ID or name** in the `to` field. The resumed run keeps its full history and original tool set. `SendMessage` does not require agent teams (only team-protocol messages such as `shutdown_request` and `plan_approval_response` do).

- Explore and Plan may finish without an ID; use `general-purpose` or a custom agent for resumable work.
- A subagent you stopped yourself (`x` in `/tasks`, SDK `stop_task`) does not auto-resume.
- Names: with agent teams enabled, Claude may pass a `name` on the Agent call; named agents appear in a **sibling roster** for `SendMessage`. With agent teams enabled in an interactive session, a named spawn becomes a **teammate** (unless it is a fork or passes `isolation` on the call).
- Transcripts: `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl` (plus `agent-{agentId}.meta.json`). They survive main-conversation compaction and are deleted after `cleanupPeriodDays` (30 by default).

```text
Use the code-reviewer subagent to review the authentication module
[Agent completes]
Continue that code review and now analyze the authorization logic
```

A message from another agent is task direction, never your approval for a pending permission prompt.

## Nesting and limits

- Subagents can spawn subagents up to **3 layers** below the main conversation by default; change with `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` (`1` disables nesting).
- At least **20** concurrent subagents by default; change with `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` (v2.1.217+). Exceeding it fails with `Concurrent subagent limit reached`.
- To keep an agent from spawning, omit `Agent` from `tools` or add it to `disallowedTools`.

## What a subagent sees at startup

A non-fork subagent starts with: its own system prompt plus environment details; Claude's task message; all CLAUDE.md levels (not for Explore, Plan, `web-fetch`, or `omitClaudeMd: true`); a git status snapshot (not for Explore/Plan; worktree agents see the worktree's branch); preloaded `skills`; and a sibling roster when it has `SendMessage` and other named agents exist.

It does **not** receive: conversation history, previously invoked skills, files already read, your output style, or the main conversation's auto memory. Its context window size follows its own model. Restate essential rules (for example "ignore `vendor/`") in the delegation prompt.

Subagents auto-compact independently; `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` applies, and `autoCompactWindow` lowers the window for one agent.

## Worktree isolation

`isolation: worktree` gives the subagent a temporary git worktree branched from the default branch. Its Bash/PowerShell commands are confined: commands whose working directory resolves to the main checkout fail, and Bash commands that redirect git into the main checkout (or whose git use cannot be verified from the command text) are refused. Claude may also pass `isolation: "worktree"` on an individual Agent call, including for a fork. Without isolation, `cd` inside a subagent does not persist between tool calls and does not affect the main conversation.

## Forks

A fork is a subagent that **inherits the entire conversation**: same system prompt, tools, model and history, and it shares the parent's prompt cache (cheaper than a fresh agent needing the same context). Only its final result returns.

| | Fork | Non-fork subagent |
| :- | :- | :- |
| Context | Full conversation history | Fresh, with the delegation prompt |
| System prompt and tools | Same as parent | From the definition, filtered for background |
| Model | Parent's | Model order |
| Prompt cache | Shared with parent | Separate |

- Start one yourself with `/subtask <task>` (works whether or not fork mode is on). When agent view is off, `/subtask` is unavailable and `/fork` starts a forked subagent; otherwise `/fork` copies the session into a new background session.
- Fork mode (Claude starting forks on its own) is on by default since v2.1.302. Disable with `CLAUDE_CODE_FORK_SUBAGENT=0`, or block forks only with `"Agent(fork)"` in `permissions.deny`.
- A fork cannot spawn further forks.
- Panel keys: arrows to move, `Enter` to open the transcript and send follow-ups, `x` to stop or dismiss, `Esc` to return to the prompt.

## Agent teams

Experimental and disabled by default; enable with `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` (env or `settings.json` `env`). A team has a **lead** (the main session), **teammates** (separate Claude Code instances), a shared **task list**, and a **mailbox** per agent (`~/.claude/teams/{team-name}/inboxes/{agent-name}.json`). Team config is at `~/.claude/teams/{team-name}/config.json` (runtime state; do not edit) and tasks at `~/.claude/tasks/{team-name}/`.

- Display modes: **in-process** (any terminal) or **split panes** (tmux or iTerm2 with `it2`).
- Teammates require an interactive session; in `-p`/SDK, named subagents remain ordinary subagents.
- A subagent definition can be reused as a teammate role ("Spawn a teammate using the security-reviewer agent type..."). `tools`, `model` apply in both modes; `disallowedTools`, `effort`, `autoCompactWindow` apply in-process only; the body is appended (in-process) or replaces the prompt (split-pane); `skills` never applies; `mcpServers` applies only to split-pane teammates.
- Quality-gate hooks: `TeammateIdle`, `TaskCreated`, `TaskCompleted` (exit 2 to give feedback / block). See [hooks.md](./hooks.md).
- Limitations: no resumption of in-process teammates with `/resume` or `/rewind`; one team per session; no nested teams; the lead is fixed; teammates' own subagents run in the foreground.

## Subagents versus the main conversation versus skills

Use the **main conversation** for iterative back-and-forth, phases sharing lots of context, quick targeted changes, or when latency matters. Use **subagents** for verbose output you do not need, enforced tool restrictions, and self-contained work returning a summary. Use [skills](./skills.md) for reusable prompts that should run in the main context. For a quick question about the current conversation, `/btw` is cheaper than a subagent.

## Examples

### Read-only code reviewer

```markdown
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
color: blue
---

You are a senior code reviewer.

When invoked:
1. Run git diff to see recent changes
2. Focus on modified files
3. Begin review immediately

Provide feedback organized by priority:
- Critical issues (must fix)
- Warnings (should fix)
- Suggestions (consider improving)

Include specific examples of how to fix issues.
```

### Isolated implementer with memory

```markdown
---
name: migration-worker
description: Applies mechanical refactors in an isolated worktree. Use for large, repetitive edits.
disallowedTools: WebFetch, WebSearch
model: sonnet
effort: medium
isolation: worktree
memory: project
maxTurns: 60
---

Apply the requested refactor across the repository. Run the test suite
before reporting. Record recurring pitfalls in your agent memory.
```

### Main-thread coordinator

```markdown
---
name: coordinator
description: Coordinates work across specialized agents
tools: Agent(worker, researcher), Read, Bash
initialPrompt: Summarize the open TODOs in this repository.
---

You coordinate a worker and a researcher agent. Delegate, then synthesize.
```

Run with `claude --agent coordinator`.

## Gotchas

- Unknown or misspelled frontmatter keys are ignored silently.
- `tools` with Bash is not read-only.
- `disallowedTools: Bash(git push *)` removes all of Bash.
- Plugin agents ignore `hooks`, `mcpServers`, `permissionMode`, `initialPrompt`.
- Project agents' frontmatter hooks and inline MCP servers need folder trust.
- Background subagents lose most built-in tools beyond the documented list.
- `isolation: worktree` branches from the default branch, not your current `HEAD`.
- Same-family model aliases resolve to the parent's version.

## Related

- [hooks.md](./hooks.md) - `SubagentStart`, `SubagentStop`, frontmatter hooks
- [skills.md](./skills.md) - `skills` preloading and `context: fork`
- [slash-commands.md](./slash-commands.md) - `/agents`, `/tasks`, `/subtask`, `/fork`
- [settings.md](./settings.md) - `agent` setting, `permissions.deny`, `env`
- [../plugins/components.md](../plugins/components.md) - shipping agents in a plugin

## Sources

- https://code.claude.com/docs/en/sub-agents (redirect target of https://docs.claude.com/en/docs/claude-code/sub-agents)
- https://code.claude.com/docs/en/agent-teams
- https://code.claude.com/docs/en/hooks
- https://code.claude.com/docs/en/skills
