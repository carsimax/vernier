# Claude Code CLI reference

The `claude` binary is both the interactive terminal UI and a scriptable command-line tool. This page lists the top-level commands, subcommands, and every flag documented in the official CLI reference (snapshot fetched 2026-12-07). Version requirements (`v2.1.xxx`) come from the official page; when a flag is missing in your install, check `claude -v` first.

> `claude --help` does not list every flag. A flag missing from `--help` is not necessarily unavailable.

Related pages: [interactive features](./interactive-features.md), [headless and SDK](./headless-and-sdk.md), [worktrees and parallelism](./worktrees-and-parallelism.md), [integrations](./integrations.md), [hooks](./hooks.md), [subagents](./subagents.md), [settings](./settings.md), [MCP](./mcp.md), [plugins](../plugins/README.md).

---

## 1. Invocation forms

| Command | Description | Example |
| :- | :- | :- |
| `claude` | Start an interactive session | `claude` |
| `claude "query"` | Interactive session with an initial prompt | `claude "explain this project"` |
| `claude -p "query"` | Non-interactive ("print"/headless) run, then exit | `claude -p "explain this function"` |
| `cat file \| claude -p "query"` | Process piped content | `cat logs.txt \| claude -p "explain"` |
| `claude -c` | Continue the most recent conversation in the current directory | `claude -c` |
| `claude -c -p "query"` | Continue non-interactively | `claude -c -p "Check for type errors"` |
| `claude -r "<session>" "query"` | Resume a session by ID or name | `claude -r "auth-refactor" "Finish this PR"` |

If you mistype a subcommand, Claude Code suggests the closest match and exits (`claude udpate` prints `Did you mean claude update?`).

---

## 2. Subcommands

### 2.1 Lifecycle, install and diagnostics

| Command | Description |
| :- | :- |
| `claude update` | Update to the latest version. |
| `claude install [version]` | Install or reinstall the native binary. Accepts `2.1.118`-style versions, `stable`, or `latest`. |
| `claude doctor` | Read-only installation and settings diagnostics without starting a session (install health, settings validation errors, Remote Control eligibility). The in-session `/doctor` can also apply fixes. |
| `claude purge [path]` | Delete local state for a project (transcripts, task lists, debug logs, file-edit history, prompt history, its entry in `~/.claude.json`). Flags: `--dry-run`, `-y/--yes`, `-i/--interactive`, `--all`. |
| `claude import [source]` | Start a session running `/import` to bring configuration from other coding agents (e.g. `codex`, `gemini`, `cursor`). Accepts `--dry-run`, `--yes`. Not available on Bedrock, Google Cloud Agent Platform (Vertex), Foundry, or Claude Platform on AWS. v2.1.213+. |

### 2.2 Authentication

| Command | Description |
| :- | :- |
| `claude auth login` | Sign in. `--email` pre-fills the email, `--sso` forces SSO, `--console` signs in with Anthropic Console (API billing) instead of a subscription. |
| `claude auth logout` | Log out. |
| `claude auth status` | Auth status as JSON (`--text` for human-readable). Exit 0 if logged in, 1 if not. Fields include `authMethod` (`none`, `claude.ai`, `oauth_token`, `api_key`, `api_key_helper`, `third_party`), `configDirectory` (v2.1.268+), `loginExpiresAt` (v2.1.318+). |
| `claude setup-token` | Generate a long-lived OAuth token for CI/scripts (printed, not saved). Requires a Claude subscription. Commonly used as `CLAUDE_CODE_OAUTH_TOKEN` in CI. |

### 2.3 Background sessions and agent view

See [worktrees and parallelism](./worktrees-and-parallelism.md#3-background-sessions-and-agent-view).

| Command | Description |
| :- | :- |
| `claude agents` | Open agent view to monitor and dispatch parallel background sessions. `--cwd <path>` filters; `--json` prints active sessions (`--json --all` includes completed). Accepts `--permission-mode`, `--model`, `--effort`, `--agent` as defaults for dispatched sessions, plus `--settings`, `--add-dir`, `--plugin-dir`, `--mcp-config`. Needs an interactive terminal (except `--json`). |
| `claude attach <id\|name>` | Attach to a background session in this terminal. |
| `claude logs <id\|name>` | Print recent output from a background session. |
| `claude stop <id>` (alias `claude kill`) | Stop a background session. |
| `claude respawn <id>` | Restart a background session with its conversation intact. `--all` restarts every running session (e.g. after a binary update). |
| `claude rm <id>` | Remove a background session from the list (transcript stays local, resumable with `--resume`). |
| `claude daemon logs` / `run` / `status` / `stop --any [--keep-workers]` | Inspect or control the background-session supervisor (log at `~/.claude/daemon.log`). |

### 2.4 MCP (`claude mcp`)

Full guide: [MCP](./mcp.md).

| Command | Description |
| :- | :- |
| `claude mcp add --transport http <name> <url>` | Add a remote HTTP server. `--header "Authorization: Bearer ..."` for auth. |
| `claude mcp add --transport sse <name> <url>` | Add a remote SSE server. |
| `claude mcp add [--env K=V] <name> -- <command> [args...]` | Add a local stdio server. Everything after `--` is passed to the server. |
| `claude mcp add --web <name> <url>` | Add a remote server to your claude.ai account as a connector (v2.1.330+). |
| `claude mcp add-json <name> '<json>'` | Add a server from a JSON config block. |
| `claude mcp add-from-claude-desktop` | Import servers configured in Claude Desktop. |
| `claude mcp list` / `get <name>` / `remove <name>` | List, inspect, remove servers. |
| `claude mcp login <name>` / `logout <name>` | Run or clear a server's OAuth flow outside `/mcp`. `--no-browser` prints the URL (useful over SSH). |
| `claude mcp reset-project-choices` | Reset approvals for project-scoped (`.mcp.json`) servers. |
| `claude mcp serve` | Run Claude Code itself as an MCP server (stdio). |

Scope flag: `-s` / `--scope` with `local` (default), `project` (writes `.mcp.json`), or `user`.

### 2.5 Plugins (`claude plugin`, alias `claude plugins`)

Full guide: [plugins](../plugins/README.md). Exit codes: `0` success, `1` failure (`validate` adds `2` for unexpected errors). `--scope` takes `user`, `project`, `local` (`update` also `managed`). A `<plugin>` is `name` or `name@marketplace`.

| Subcommand | Description |
| :- | :- |
| `plugin init` (alias `new`) | Scaffold a new plugin at `~/.claude/skills/<name>/`. |
| `plugin install` (alias `i`) | Install from a configured marketplace, e.g. `claude plugin install code-review@claude-plugins-official`. |
| `plugin uninstall` (aliases `remove`, `rm`) | Remove from one scope. |
| `plugin enable` / `plugin disable` | Toggle without uninstalling (`<name>@synced` for plugins synced from claude.ai). |
| `plugin update` | Update to the latest marketplace version; loads in the next session or after `/reload-plugins`. |
| `plugin list` | Installed plugins with version, scope, status (has JSON output). |
| `plugin details <name>` | Component inventory and projected token cost. |
| `plugin configure` | Show or set a plugin's `userConfig` options (v2.1.285+). |
| `plugin restore-set-aside` | Restore or discard options/secrets set aside after a marketplace replacement. |
| `plugin prune` (alias `autoremove`) | Remove auto-installed dependencies no longer needed. |
| `plugin eval` / `plugin eval init` | Run or scaffold plugin eval suites (v2.1.269+). |
| `plugin tag` | Create an annotated release tag `<name>--v<version>` after checking manifest/marketplace version agreement. |
| `plugin test` | Run tests for a "mod" (a plugin whose code registers event handlers). |
| `plugin validate` | Validate a plugin manifest, marketplace manifest, or the skills/agents/commands in a directory (CI-friendly exit codes). |
| `plugin marketplace add` / `list` / `remove` (alias `rm`) / `update` | Manage marketplaces (GitHub repo, git URL, hosted `marketplace.json`, or local path). |

### 2.6 Other subcommands

| Command | Description |
| :- | :- |
| `claude remote-control` (alias `claude rc`) | Start a Remote Control server (no local interactive session) so the session can be driven from claude.ai or the Claude app. |
| `claude ultrareview [target]` | Non-interactive ultrareview (deep cloud multi-agent code review). `--json`, `--timeout <minutes>` (default 45), `--post`/`--no-post` (v2.1.227+). Exit 0/1. |
| `claude auto-mode defaults` / `config` / `reset` | Print built-in auto-mode classifier rules, the effective config, or reset the `autoMode` section (`--label <prefix>`, `-y`). |
| `claude gateway --config gateway.yaml` | Start the self-hosted Claude apps gateway (admin SSO/policy in front of Bedrock, Agent Platform, Foundry). |
| `claude self-hosted-runner [setup\|doctor\|orchestrator]` | Register a machine as a runner for self-hosted cloud-session environments (v2.1.224+). |

### 2.7 `claude config`

Older releases exposed `claude config get/set/list/add/remove`. The current official CLI reference does **not** list a `claude config` subcommand; configuration is done through `settings.json` files, the `--settings` flag, and the in-session `/config [key=value ...]` command. Treat `claude config` as legacy / unverified. See [settings](./settings.md).

---

## 3. Flags

### 3.1 Session selection and identity

| Flag | Description | Example |
| :- | :- | :- |
| `--continue`, `-c` | Load the most recent conversation in the current directory (including finished background sessions, v2.1.257+). Interactive `-c` skips `-p`/SDK sessions and sessions whose first prompt was `/loop`; `claude -p --continue` includes them. | `claude --continue` |
| `--resume`, `-r` | Resume by ID, name, or absolute path to a `.jsonl` transcript; no argument opens a picker. ID search covers current project, its worktrees, then all projects (v2.1.223+). Resuming a running background session attaches to it. | `claude --resume auth-refactor` |
| `--fork-session` | When resuming, create a new session ID instead of reusing the original. | `claude --resume abc123 --fork-session` |
| `--session-id` | Use a specific session ID (valid UUID). | `claude --session-id "550e8400-..."` |
| `--name`, `-n` | Display name shown in `/resume` and the terminal title; resumable via `--resume <name>`. | `claude -n "my-feature-work"` |
| `--from-pr` | Open the session picker filtered to sessions linked to a PR/MR (number or GitHub/GitLab/Bitbucket URL). | `claude --from-pr 123` |
| `--teleport` | Resume a cloud session in the local terminal. | `claude --teleport` |
| `--no-session-persistence` | Do not save the session to disk (print mode only). | `claude -p --no-session-persistence "query"` |

### 3.2 Model and reasoning

| Flag | Description | Example |
| :- | :- | :- |
| `--model` | Alias (`sonnet`, `opus`, `haiku`, `fable`) or full model name. Overrides the `model` setting and `ANTHROPIC_MODEL`. | `claude --model claude-sonnet-5` |
| `--fallback-model` | Comma-separated fallback chain used when the primary model is overloaded/unavailable. Overrides the `fallbackModel` setting. | `claude --fallback-model sonnet,haiku` |
| `--effort` | `low`, `medium`, `high`, `xhigh`, `max`, or `ultracode` (= `xhigh` + ultracode, v2.1.203+). Session-only; levels depend on the model. | `claude --effort high` |
| `--advisor <model>` | Enable the server-side advisor tool with `fable`, `opus`, `sonnet`, or a full ID. | `claude --advisor opus` |
| `--betas` | Extra beta headers for API-key users in `-p` mode. | `claude -p "q" --betas context-1m-2025-08-07` |
| `--autocompact <auto\|tokens>` | Session-only auto-compact window (v2.1.221+). | `claude --autocompact 500k` |

### 3.3 Permissions and tools

| Flag | Description | Example |
| :- | :- | :- |
| `--permission-mode` | Start in `default` (alias `manual`, v2.1.200+), `acceptEdits`, `plan`, `auto`, `dontAsk`, or `bypassPermissions`. Overrides `defaultMode`. | `claude --permission-mode plan` |
| `--dangerously-skip-permissions` | Equivalent to `--permission-mode bypassPermissions`. | |
| `--allow-dangerously-skip-permissions` | Add `bypassPermissions` to the `Shift+Tab` cycle without starting in it. | |
| `--allowedTools`, `--allowed-tools` | Allow rules: tools that run without prompting (permission rule syntax, e.g. `"Bash(git log *)"`). Does not restrict availability; use `--tools` for that. | `--allowedTools "Bash(git diff *)" "Read"` |
| `--disallowedTools`, `--disallowed-tools` | Deny rules. A bare name removes the tool (`"Edit"`, `"*"`, `"mcp__*"`); a scoped rule (`Bash(rm *)`) denies only matching calls. | `--disallowedTools "Edit"` |
| `--tools` | Restrict built-in tools: `""` none, `"default"`, or a list such as `"Bash,Edit,Read"`. Does not affect MCP tools. | `claude --tools "Bash,Edit,Read"` |
| `--permission-prompt-tool` | MCP tool (`mcp__<server>__<tool>`) that answers permission prompts in non-interactive mode. | `claude -p --mcp-config m.json --permission-prompt-tool mcp__permissions__approve "q"` |
| `--permission-prompts` | Print mode: `host` (default; SDK host or prompt tool answers) or `none` (deny prompts). v2.1.259+. | `claude -p --permission-prompts none "q"` |
| `--add-dir` | Additional working directories (file access only; most `.claude/` config there is not discovered). Persist via `permissions.additionalDirectories`. | `claude --add-dir ../apps ../lib` |
| `--restricted` | Evaluation-harness mode: removes WebFetch and command/code-running built-ins, confines file tools, loads only managed settings and `--settings`, refuses `bypassPermissions`. v2.1.248+. | `claude --restricted -p "q"` |

Note: `--enable-auto-mode` was removed in v2.1.111; use `--permission-mode auto`.

### 3.4 System prompt

| Flag | Behavior |
| :- | :- |
| `--system-prompt` | Replace the entire default system prompt. |
| `--system-prompt-file` | Replace with file contents. |
| `--append-system-prompt` | Append text to the default prompt. |
| `--append-system-prompt-file` | Append file contents to the default prompt. |
| `--system-prompt-snapshot on\|off` | `on` (default) records the prompt on the first request and reuses it until compaction (including across `--resume`/`--continue`); `off` rebuilds it every request (v2.1.257+). |
| `--append-subagent-system-prompt` / `-file` | Append text to every subagent's system prompt (not forked subagents). `-p` only. v2.1.205+ / v2.1.261+. |
| `--exclude-dynamic-system-prompt-sections` | Move per-user context (e.g. auto-memory location) into the first user message to improve prompt-cache reuse across users. Default prompt only. |

Behavior notes:

- Flags combine: replace + append is allowed. File append content comes before inline append text regardless of order.
- A line containing only `__SYSTEM_PROMPT_DYNAMIC_BOUNDARY__` in a replacement prompt splits static instructions (own cache breakpoint) from per-run context (v2.1.275+).
- Prefer append when Claude should remain a coding assistant; replace drops tool guidance and safety instructions. For persistent personas use output styles; for project conventions use `CLAUDE.md` (see [memory](./memory-and-rules.md)).
- Gotcha: because the prompt is recorded, changing system prompt flags on a `--continue` run only takes effect after compaction or in a new conversation, unless `--system-prompt-snapshot off`.

### 3.5 Configuration, extensions and agents

| Flag | Description | Example |
| :- | :- | :- |
| `--settings` | Settings JSON file path or inline JSON; overrides same keys for the session (most lists merge). File max 2 MiB. | `claude --settings ./settings.json` |
| `--setting-sources` | Comma-separated sources to load: `user`, `project`, `local`. | `claude --setting-sources user,project` |
| `--mcp-config` | Load MCP servers from JSON files/strings (space-separated). With `-p`, waits up to `MCP_TIMEOUT` (30 s default) for servers. | `claude --mcp-config ./mcp.json` |
| `--strict-mcp-config` | Ignore `.mcp.json`, `~/.claude.json`, plugin servers; use only `--mcp-config`. | `claude --strict-mcp-config --mcp-config ./mcp.json` |
| `--plugin-dir` | Load a plugin directory or `.zip` (or a folder of plugins, v2.1.265+) for this session. Repeat per path. | `claude --plugin-dir ./my-plugin` |
| `--plugin-url` | Fetch a plugin `.zip` from a URL for this session. | `claude --plugin-url https://example.com/plugin.zip` |
| `--agent` | Run the session as a named agent (overrides the `agent` setting). | `claude --agent my-custom-agent` |
| `--agents` | Define subagents via JSON (with `-p`, may be a path to a JSON file, v2.1.281+). Validated at startup. | `claude --agents '{"reviewer":{"description":"Reviews code","prompt":"You are a code reviewer"}}'` |
| `--disable-slash-commands` | Disable all skills and commands for the session. | |
| `--bare` | Minimal mode: skip auto-discovery of hooks, skills, commands, subagents, MCP servers, auto memory, CLAUDE.md. Sets `CLAUDE_CODE_SIMPLE`. Recommended for scripted calls. | `claude --bare -p "q"` |
| `--safe-mode` | Start with customizations disabled for troubleshooting (auth, models, tools, permissions still work). Sets `CLAUDE_CODE_SAFE_MODE`. | `claude --safe-mode` |
| `--init` / `--maintenance` | Run Setup hooks with the `init` / `maintenance` matcher before the session (print mode only). | `claude -p --init "q"` |
| `--init-only` | Run Setup and SessionStart hooks, then exit. | |
| `--channels` | (Research preview) MCP servers whose channel notifications to listen for: `plugin:<name>@<marketplace>`. | |
| `--dangerously-load-development-channels` | Enable non-allowlisted channels for local development (interactive only). | |

### 3.6 Print mode (headless) I/O

All of these require `-p`/`--print`. Details in [headless and SDK](./headless-and-sdk.md).

| Flag | Description |
| :- | :- |
| `--print`, `-p` | Non-interactive mode. |
| `--output-format` | `text` (default), `json`, `stream-json`. |
| `--input-format` | `text` or `stream-json`. |
| `--verbose` | Full turn-by-turn output; required alongside `--output-format stream-json`. Also usable interactively. |
| `--include-partial-messages` | Emit partial streaming events (needs `stream-json`). |
| `--include-hook-events` | Emit hook lifecycle events (needs `stream-json`). |
| `--forward-subagent-text` | Emit foreground subagent text/thinking with `parent_tool_use_id` (needs `stream-json`, v2.1.211+). |
| `--replay-user-messages` | Echo stdin user messages back on stdout (needs `stream-json` in and out). |
| `--prompt-suggestions` | Emit `prompt_suggestion` messages (needs `stream-json` + `--verbose`). |
| `--json-schema` | Validated structured JSON output matching a schema. |
| `--max-turns` | Limit agentic turns (no limit by default). |
| `--max-budget-usd` | Stop once estimated API spend reaches the amount (client-side estimate; subagents count; can overshoot). |

### 3.7 Cloud, remote and background

| Flag | Description | Example |
| :- | :- | :- |
| `--bg`, `--background` | Start as a background agent and return immediately (prints session ID). Cannot combine with `-p`. | `claude --bg "investigate the flaky test"` |
| `--exec` | With `--bg`, run a shell command as a PTY-backed background job. | `claude --bg --exec 'pytest -x'` |
| `--cloud` | Create a cloud session from a task, or with `-p` queue a message into an existing session (`session_...`/`cse_...` or claude.ai/code URL). | `claude --cloud "Fix the login bug"` |
| `--remote` | Deprecated alias of `--cloud`. | |
| `--remote-control`, `--rc` | Interactive session also controllable from claude.ai / Claude app; optional name. | `claude --rc "My Project"` |
| `--remote-control-session-name-prefix` | Prefix for auto-generated Remote Control names (default: hostname). | |
| `--environment <id>` | New cloud session on a self-hosted environment (`ccpool_...`). With `--ref <branch>`, `--correlation-id <id>`, `--metadata key=value`. | `claude -p "Fix" --environment ccpool_abc123 --ref main` |
| `--desktop` | Open the Desktop app on the current directory and exit (with `--continue`/`--resume` to hand off a session). v2.1.285+. | `claude --desktop` |
| `--worktree`, `-w` | Start in an isolated git worktree at `<repo>/.claude/worktrees/<name>`; accepts `#<number>` or a PR/MR URL. | `claude -w feature-auth` |
| `--tmux` | With `--worktree`, create a tmux session (iTerm2 native panes when available; `--tmux=classic`). | `claude -w feature-auth --tmux` |
| `--teammate-mode` | Agent team display: `in-process` (default), `auto`, `tmux`, `iterm2`. | `claude --teammate-mode auto` |

### 3.8 UI, IDE, debug

| Flag | Description |
| :- | :- |
| `--ide` | Auto-connect to the IDE if exactly one is available. |
| `--chrome` / `--no-chrome` | Enable/disable Claude in Chrome integration. |
| `--ax-screen-reader` | Screen-reader friendly flat output (v2.1.181+). |
| `--debug[=filter]` | Debug mode with optional category filter, e.g. `--debug='mcp,startup'` or `--debug='!mcp'` (filter only works in `=` form). |
| `--debug-file <path>` | Write debug logs to a file (implies debug). |
| `--version`, `-v` | Print the version. |

---

## 4. Recipes

```bash
# Read-only review in CI with JSON output and a hard turn cap
claude -p "Review the diff for bugs" \
  --permission-mode plan --output-format json --max-turns 5

# Fast scripted call without local customizations
claude --bare -p "Summarize CHANGELOG.md" --allowedTools "Read"

# Try a plugin under development
claude --plugin-dir ./my-plugin

# Isolated parallel session on a new worktree
claude -w fix-login --tmux

# Resume, but branch the conversation instead of continuing it
claude --resume auth-refactor --fork-session
```

## 5. Gotchas

- `--allowedTools` approves tools; it does not hide others. Use `--tools` or bare-name `--disallowedTools` to remove tools.
- `--bg` and `-p` are mutually exclusive.
- `--dangerously-skip-permissions` still has limits documented under permission modes; it is not a sandbox. Prefer it only inside containers (see [integrations: devcontainers](./integrations.md#devcontainers)).
- Many print-mode-only flags (`--max-turns`, `--max-budget-usd`, `--json-schema`, `--no-session-persistence`) are silently irrelevant in interactive mode.
- Version-gated behavior is common; this reference reflects the docs at fetch time.

## Sources

- https://code.claude.com/docs/en/cli-reference
- https://code.claude.com/docs/en/plugins/cli-reference
- https://code.claude.com/docs/en/mcp
- https://code.claude.com/docs/en/commands
