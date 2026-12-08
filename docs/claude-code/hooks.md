# Hooks

> Status: written from the official Claude Code hooks reference and hooks guide fetched on 2026-12-07 (see [Sources](#sources)). Version gates ("v2.1.xxx or later") are quoted from the docs. The hooks surface changes often; verify against the docs for your installed version before relying on a detail.

## What hooks are

Hooks are user-defined handlers that Claude Code runs automatically at fixed points in its lifecycle. A handler can be a **shell command**, an **HTTP endpoint**, an **MCP tool call**, a single-turn **LLM prompt**, or an **agent** (subagent) verifier. Hooks fire the same way in the terminal, IDE extensions, the desktop app and cloud sessions.

Hooks are executed by the harness, not by Claude: they are the right tool for anything that must happen deterministically ("always format after edit", "never allow `rm -rf`"), as opposed to instructions in CLAUDE.md that Claude may or may not follow.

> Plugins can also register in-process JavaScript function hooks ("mods"). Those are a separate mechanism and are not covered here.

## Configuration structure

Hooks are JSON with three levels of nesting:

1. **Hook event** (for example `PreToolUse`, `Stop`)
2. **Matcher group**: `matcher` filters when it fires (for example, the `Bash` tool)
3. **Hook handlers**: one or more objects in the inner `hooks` array

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(rm *)",
            "command": "${CLAUDE_PROJECT_DIR}/.claude/hooks/block-rm.sh",
            "args": []
          }
        ]
      }
    ]
  }
}
```

### Where hooks live

| Location | Scope | Shareable |
| :- | :- | :- |
| `~/.claude/settings.json` | All your projects | No |
| `.claude/settings.json` | Single project | Yes (commit it) |
| `.claude/settings.local.json` | Single project | No (gitignored when Claude Code writes it) |
| Managed policy settings | Organization | Yes, admin-controlled |
| Plugin `hooks/hooks.json` | While the plugin is enabled | Yes, bundled with the plugin |
| Skill frontmatter (`hooks:`) | After the skill is invoked, until `/clear`, `/resume` or exit | Yes |
| Subagent frontmatter (`hooks:`) | While that subagent runs | Yes |

- Hook entries **merge** across levels; they do not replace each other.
- Identical handlers defined in several settings files run **once**; a plugin's or skill's copy stays separate.
- Settings, managed and plugin hooks also fire **inside subagents**; the input then carries `agent_id` and `agent_type`.
- Cloud sessions do not read your local `~/.claude/settings.json`.
- Edits to settings files are normally picked up by a file watcher without restart.

A plugin `hooks/hooks.json` accepts an optional top-level `description`:

```json
{
  "description": "Automatic code formatting",
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          { "type": "command", "command": "${CLAUDE_PLUGIN_ROOT}/scripts/format.sh", "args": [], "timeout": 30 }
        ]
      }
    ]
  }
}
```

See [../plugins/components.md](../plugins/components.md) for plugin packaging.

### Managed controls

- `allowManagedHooksOnly` (managed settings): blocks user, project, local and plugin hooks (plugins force-enabled in managed `enabledPlugins` are exempt), narrows `statusLine` and `fileSuggestion` to managed settings, and disables `command`-source plugins.
- `allowedHttpHookUrls`: when defined, HTTP hooks run only if their URL matches the merged allowlist.
- `httpHookAllowedEnvVars`: when defined, only listed environment variables are interpolated into HTTP hook headers.
- `strictPluginOnlyCustomization`: can lock hooks to plugins and managed settings (affects skill frontmatter hooks too).

### Disabling hooks

- `"disableAllHooks": true` in a settings file disables all hooks (resolved through normal settings precedence; a project `false` overrides a user `true`).
- One run without hooks: `claude --settings '{"disableAllHooks": true}'`.
- Managed hooks can only be disabled by `disableAllHooks` set at the managed level.
- There is **no** way to disable a single hook while keeping it configured; delete its entry.

### The `/hooks` menu

`/hooks` opens a **read-only** browser of configured hooks, labeled by source (user, project, local, plugin, session). Select a hook to see its full command and where it is defined; `All events` lists every event, including ones with no hooks. Skill frontmatter hooks appear only after the skill has been invoked in the session.

## Matchers

| Matcher value | Evaluated as | Example |
| :- | :- | :- |
| `"*"`, `""`, or omitted | Match all | Every occurrence |
| Only letters, digits, `_`, `-`, spaces, `,`, `\|` | Exact string, or list separated by `\|` or `,` | `Bash`, `Edit\|Write`, `Edit, Write` |
| Any other character | JavaScript regex, **unanchored** | `^Notebook`, `mcp__memory__.*` |

- Matchers are case-sensitive.
- An unanchored regex matches anywhere: `Edit.*` matches `NotebookEdit`; use `^Edit$` for an exact match.
- `FileChanged` and `StopFailure` use a narrower exact-match set (letters, digits, `_`, `|`); only `|` separates alternatives there.
- A `matcher` on an event without matcher support is **silently ignored**.

### What each event matches on

| Event | Matcher filters | Example values |
| :- | :- | :- |
| `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PermissionRequest`, `PermissionDenied` | Tool name | `Bash`, `Edit\|Write`, `mcp__.*` |
| `SessionStart` | How the session started | `startup`, `resume`, `clear`, `compact`, `fork` |
| `Setup` | CLI flag that triggered setup | `init`, `maintenance` |
| `SessionEnd` | Why the session ended | `clear`, `resume`, `logout`, `prompt_input_exit`, `other` |
| `Notification` | Notification type | `permission_prompt`, `idle_prompt`, `auth_success`, `auth_storage_failure`, `elicitation_dialog`, `elicitation_url_dialog`, `elicitation_complete`, `elicitation_response`, `agent_needs_input`, `agent_completed`, `quota_auto_resume_fired`, `quota_auto_resume_stale`, `quota_auto_resume_disabled`, `plugin_notification` |
| `SubagentStart`, `SubagentStop` | Agent type | `general-purpose`, `Explore`, `Plan`, custom names, `^my-plugin:reviewer$` |
| `PreCompact`, `PostCompact` | Compaction trigger | `manual`, `auto` |
| `PreModelSwitch`, `PostModelSwitch` | Canonical target model name | `claude-opus-5`, `.*opus.*` |
| `ConfigChange` | Configuration source | `user_settings`, `project_settings`, `local_settings`, `policy_settings`, `skills` |
| `DirectoryAdded` | How the directory was added | `slash_command`, `register_repo_root` |
| `FileChanged` | Literal filenames to watch | `.envrc\|.env` |
| `StopFailure` | Error type | `rate_limit`, `authentication_failed`, `oauth_org_not_allowed`, `account_on_hold`, `billing_error`, `invalid_request`, `model_not_found`, `server_error`, `max_output_tokens`, `cloud_credential_error`, `unknown` |
| `InstructionsLoaded` | Load reason | `session_start`, `nested_traversal`, `path_glob_match`, `include`, `compact` |
| `UserPromptExpansion` | Command name | your skill or command names |
| `PreSkillShellCommand` | Tool running the command | `Bash`, `PowerShell` |
| `Elicitation`, `ElicitationResult` | MCP server name | configured server names |
| `UserPromptSubmit`, `PostToolBatch`, `Stop`, `TeammateIdle`, `TaskCreated`, `TaskCompleted`, `WorktreeCreate`, `WorktreeRemove`, `MessageDisplay`, `CwdChanged` | No matcher support | always fires |

### MCP tools

MCP tools are named `mcp__<server>__<tool>`. To match all tools of a server you **must** append `.*` (`mcp__memory__.*`); `mcp__memory` alone is an exact string and matches nothing. Plugin-bundled servers use a scoped segment: `mcp__plugin_<plugin-name>_<server-name>__<tool>`.

### Monitor commands

A `PreToolUse` / `PermissionRequest` hook with a `Bash` matcher also runs on shell commands started by the Monitor tool (v2.1.314+), but its `allow` and `updatedInput` have no effect there. Use `Bash|Monitor`, `.*` or no matcher to get Monitor's own input and make `allow`/`updatedInput` apply.

### The `if` field

`if` holds exactly **one** permission rule (no `&&`, `||` or lists) and narrows a handler by tool name **and** arguments, for example `"Bash(git *)"` or `"Edit(*.ts)"`. It is evaluated only on `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PermissionRequest`, `PermissionDenied` and `PreSkillShellCommand`; **on other events a handler with `if` does not run at all**.

Bash matching is per subcommand: leading `VAR=value` assignments are stripped, each subcommand of `a && b` is checked, and commands inside `$()` and backticks are checked. When Claude Code cannot split a command, the hook runs regardless. `if` is best-effort; use permission rules for hard allow/deny. `Edit(src/**)` matches only `src` under the working directory; use `Edit(**/src/**)` for any depth.

## Handler types

When an event fires, all matching handlers run **in parallel** (at most 12 prompt/agent hooks concurrently).

| Type | What runs | Events supported |
| :- | :- | :- |
| `command` | Shell command or executable; JSON on stdin | All events |
| `http` | POST of the JSON input to a URL | All except `SessionStart`, `Setup` |
| `mcp_tool` | A tool on a configured MCP server | All except `Setup` (skipped on launch-time `SessionStart`) |
| `prompt` | Single-turn LLM evaluation returning `{ok, reason}` | `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PostToolBatch`, `PermissionRequest`, `PermissionDenied` (output discarded), `Stop`, `SubagentStop`, `TaskCreated`, `TaskCompleted`, `TeammateIdle`, `UserPromptSubmit`, `UserPromptExpansion` |
| `agent` | Subagent verifier with tools (Read, Grep, Glob...), up to 50 turns. **Experimental** | Same as `prompt` except `PermissionRequest` |

### Common fields (all types)

| Field | Required | Description |
| :- | :- | :- |
| `type` | Yes | `command`, `http`, `mcp_tool`, `prompt`, `agent` |
| `if` | No | One permission rule; see [The `if` field](#the-if-field) |
| `timeout` | No | Seconds. Defaults: 600 for `command`/`http`/`mcp_tool`, 30 for `prompt`, 60 for `agent`. Lowered to 30 on `UserPromptSubmit`, `PreModelSwitch`, `PostModelSwitch`; 10 on `MessageDisplay`. `SessionEnd` hooks share a 1.5-second budget (raised to the highest per-hook `timeout`, max 60). Not enforced for `async: true` |
| `statusMessage` | No | Custom spinner text while the hook runs |
| `once` | No | `true` removes the hook after its first successful run. **Only honored in skill frontmatter** |

### Command hook fields

| Field | Required | Description |
| :- | :- | :- |
| `command` | Yes | Shell command (shell form) or executable (exec form, with `args`) |
| `args` | No | Argument vector. When present, `command` is spawned directly with no shell |
| `async` | No | Run in the background without blocking |
| `asyncRewake` | No | Run in the background; on exit 2, wake Claude and show stderr (or stdout) as a system reminder |
| `shell` | No | `"bash"` (Git Bash on Windows, `sh` on macOS/Linux) or `"powershell"`. Ignored with `args` |
| `onFailure` | No | `"continue"` or `"block"` (v2.1.295+) |

**Exec form vs shell form.** With `args`, there is no shell: each element is one argument verbatim and placeholders like `${CLAUDE_PLUGIN_ROOT}` are substituted as plain strings (preferred whenever you reference a path). Without `args`, `command` goes to `sh -c` (or Git Bash / PowerShell on Windows) with pipes, `&&`, globs and expansion; wrap placeholders in double quotes.

```json
{ "type": "command", "command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/scripts/format.js", "--fix"] }
```

```json
{ "type": "command", "command": "node \"${CLAUDE_PLUGIN_ROOT}\"/scripts/format.js --fix" }
```

Plugin hooks substitute `${user_config.*}` only in exec form; a shell-form plugin hook referencing it fails. Read `$CLAUDE_PLUGIN_OPTION_<KEY>` instead.

### HTTP hook fields

| Field | Required | Description |
| :- | :- | :- |
| `url` | Yes | POST target; body is the JSON input with `Content-Type: application/json` |
| `headers` | No | Extra headers; values may use `$VAR` / `${VAR}` |
| `allowedEnvVars` | No | Variables allowed in header interpolation; others become empty strings. Required for any interpolation |
| `onFailure` | No | `"continue"` or `"block"` |

```json
{
  "type": "http",
  "url": "https://hooks.example.com/pre-tool-use",
  "timeout": 30,
  "headers": { "Authorization": "Bearer $MY_TOKEN" },
  "allowedEnvVars": ["MY_TOKEN"]
}
```

Responses: 2xx with empty body = success; 2xx with a JSON object = parsed like command stdout; 2xx with other text, non-2xx, connection failure = non-blocking error (unless `onFailure: "block"`).

### MCP tool hook fields

| Field | Required | Description |
| :- | :- | :- |
| `server` | Yes | Configured server name; for plugin servers `plugin:<plugin>:<server>` |
| `tool` | Yes | Tool name |
| `input` | No | Arguments; strings support `${path}` substitution from the hook input, such as `"${tool_input.file_path}"` |
| `onFailure` | No | `"continue"` or `"block"` (v2.1.328+ for `mcp_tool`) |

The tool's text result is parsed like command stdout. `isError: true` is a non-blocking error. `mcp_tool` hooks are skipped on launch-time `SessionStart` and on `Setup` (servers are not yet connected).

### Prompt and agent hook fields

| Field | Required | Description |
| :- | :- | :- |
| `prompt` | Yes | Prompt text. `$ARGUMENTS` is replaced by the hook input JSON (appended if absent). Escape a literal `$` as `\$` |
| `model` | No | Defaults to the background-functionality model |
| `continueOnBlock` | No | Prompt hooks only: on applicable events, feed an `ok: false` reason back to Claude and continue instead of ending the turn |

The model must answer `{"ok": true|false, "reason": "...", "impossible": true|false}`. `reason` is required when `ok` is false. `impossible: true` (prompt hooks on `Stop`/`SubagentStop`) lets the turn end. Effects of `ok: false`:

- `Stop` / `SubagentStop`: reason fed back, turn continues.
- `PreToolUse`: call denied; turn ends with a warning by default, or continues with `continueOnBlock: true`.
- `PostToolUse`: turn ends by default; `continueOnBlock: true` feeds back and continues.
- `PostToolBatch`, `UserPromptSubmit`, `UserPromptExpansion`: turn ends.
- `PostToolUseFailure`, `TaskCreated`: reason returned as tool error, turn continues.
- `PermissionRequest`: does **not** deny; use a command hook's `decision.behavior: "deny"`.
- `PermissionDenied`: no effect.

Agent hooks behave like prompt hooks with `continueOnBlock: true`.

## Input (stdin JSON)

### Common input fields

| Field | Description |
| :- | :- |
| `session_id` | Current session ID |
| `prompt_id` | UUID of the user prompt being processed (matches OpenTelemetry `prompt.id`); absent before first input |
| `transcript_path` | Conversation JSONL. Written asynchronously and may lag; use `last_assistant_message` on Stop/SubagentStop instead |
| `cwd` | Current working directory (follows `cd` and worktrees; `CLAUDE_PROJECT_DIR` does not) |
| `scratchpad_dir` | Session scratchpad directory (v2.1.257+), when available |
| `permission_mode` | `default`, `plan`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions` (Manual arrives as `default`). Not sent to every event |
| `effort` | Object `{ "level": "low"\|"medium"\|"high"\|"xhigh"\|"max" }` on events with tool-use context; also `$CLAUDE_EFFORT` |
| `hook_event_name` | Event name |
| `agent_id` | Subagent or in-process teammate the hook fires in |
| `agent_type` | Agent name; present inside subagents or with `--agent` |

Only `SessionStart` may carry `model`. There is no `$CLAUDE_MODEL` variable; use `PostModelSwitch` to track model changes.

```json
{
  "session_id": "abc123",
  "prompt_id": "550e8400-e29b-41d4-a716-446655440000",
  "transcript_path": "/home/user/.claude/projects/.../transcript.jsonl",
  "cwd": "/home/user/my-project",
  "permission_mode": "default",
  "hook_event_name": "PreToolUse",
  "tool_name": "Bash",
  "tool_input": { "command": "npm test", "description": "Run test suite", "timeout": 120000, "run_in_background": false },
  "tool_use_id": "toolu_01ABC123..."
}
```

## Exit codes

| Exit code | Meaning |
| :- | :- |
| `0` | Success. JSON on stdout (if any) is applied. Plain-text stdout is added to Claude's context on `UserPromptSubmit`, `UserPromptExpansion`, `SessionStart`, `PostModelSwitch`; on `PreCompact` it becomes compaction instructions. **stderr is never shown to Claude on exit 0** |
| `2` | Blocking error. On blocking events, the action is stopped and **stderr** is the reason (a JSON decision's reason wins if present). A `PreToolUse` call stays blocked even if the JSON says `allow` |
| Any other | Non-blocking error: action proceeds (unless `onFailure: "block"`); a `<hook> hook failed` notice shows stderr. Exception: valid JSON on stdout is still applied |

**Exit 1 does not block.** To enforce a policy, use `exit 2` (or JSON `deny`) and consider `onFailure: "block"`.

Stdout counts as JSON only if it is **one JSON object** with nothing but whitespace around it. Shell profile banners echoed to stdout break JSON parsing.

### Exit 2 per event

| Event | Can block? | Effect of exit 2 |
| :- | :- | :- |
| `PreToolUse` | Yes | Blocks the tool call |
| `PermissionRequest` | No | Ignored; use the `decision` object |
| `UserPromptSubmit` | Yes | Blocks the prompt |
| `UserPromptExpansion` | Yes | Blocks the expansion |
| `PreSkillShellCommand` | Yes | Blocks the command; skill loads without its output |
| `Stop` | Yes | Prevents stopping; conversation continues |
| `SubagentStop` | Yes | Prevents the subagent from stopping |
| `TeammateIdle` | Yes | Teammate keeps working |
| `TaskCreated` | Yes | Rolls back task creation |
| `TaskCompleted` | Yes | Task stays open |
| `ConfigChange` | Yes | Blocks the reload (not for `policy_settings`) |
| `PostToolBatch` | Yes | Stops the agentic loop before the next model call |
| `PreCompact` | Yes | Blocks compaction |
| `PreModelSwitch` | Yes | Blocks the switch |
| `Elicitation` | Yes | Declines; no dialog |
| `ElicitationResult` | Yes | Response becomes decline |
| `WorktreeCreate` | Yes | Any non-zero exit fails creation |
| `WorktreeRemove` | Yes | Any non-zero exit fails removal if the directory remains |
| `PostToolUse` / `PostToolUseFailure` | No | stderr shown to Claude (tool already ran/failed) |
| `PermissionDenied`, `Notification`, `Setup`, `InstructionsLoaded`, `StopFailure` | No | Ignored |
| `SessionStart`, `SubagentStart`, `SessionEnd`, `CwdChanged`, `FileChanged`, `PostCompact`, `PostModelSwitch` | No | stderr shown to the user only |
| `DirectoryAdded` | No | stderr to debug log |
| `MessageDisplay` | No | Original text displayed |

Special case: on `Stop`, `SubagentStop`, `TaskCompleted`, `TeammateIdle` (and a plugin's `UserPromptSubmit`), blank stdout plus stderr containing `No such file` / `can't open` is treated as a missing script, so exit 2 becomes non-blocking.

### Timeouts and failures

- A timed-out `command`/`http`/`mcp_tool` hook is cancelled and its output discarded; on `PreToolUse` the call **proceeds** through normal permissions. On `PreModelSwitch` a timeout blocks the switch.
- `onFailure: "block"` (v2.1.295+) makes failures (cannot start, exit code other than 0/2, HTTP error, MCP error, timeout, invalid JSON) act like exit 2; on `PermissionRequest` it denies. It has no effect on `Stop`, `SubagentStop`, `TaskCompleted`, `TeammateIdle`, or async hooks.
- A hook that starts a long-running background process must redirect its stdout/stderr (`cmd > log 2>&1 &`), otherwise the hook takes up to 10 extra seconds and an allow printed before an unredirected background process is refused (`stdio went quiet`).

## JSON output

Exit 0 and print exactly one JSON object. Three kinds of fields:

### Universal fields

| Field | Default | Description |
| :- | :- | :- |
| `continue` | `true` | `false` stops Claude entirely after the hook. Does not by itself block a `PreToolUse` call (also return `deny`) |
| `stopReason` | none | Message shown to the user when `continue` is false; stays in the conversation |
| `suppressOutput` | `false` | Documented as having no effect |
| `systemMessage` | none | Warning shown to the user (some events discard it) |
| `terminalSequence` | none | Escape sequence Claude Code emits for you (OSC 0/1/2/9/99/777 and BEL only): desktop notifications, window title, bell. Interactive sessions only; not from async hooks |

`additionalContext`, `systemMessage`, `initialUserMessage` and plain stdout are each capped at **10,000 characters**; longer output is saved to a file and replaced with its path plus a 2,000-character preview.

### Top-level `decision` / `reason`

Used by `UserPromptSubmit`, `UserPromptExpansion`, `PostToolUse`, `PostToolUseFailure`, `PostToolBatch`, `Stop`, `SubagentStop`, `ConfigChange`, `PreCompact`, `TeammateIdle`, `TaskCreated`, `TaskCompleted` (and accepted by `PreModelSwitch`, `PreSkillShellCommand`, `Elicitation*`). The only value is `"block"`; omit `decision` to allow.

```json
{ "decision": "block", "reason": "Test suite must pass before proceeding" }
```

### `hookSpecificOutput`

A nested object that must include `hookEventName`. Summary by event:

| Event | Key fields |
| :- | :- |
| `PreToolUse` | `permissionDecision` (`allow`/`deny`/`ask`/`defer`), `permissionDecisionReason`, `updatedInput`, `additionalContext` |
| `PermissionRequest` | `decision.behavior` (`allow`/`deny`), `decision.updatedInput`, `decision.updatedPermissions`, `decision.message`, `decision.interrupt` |
| `PostToolUse` | `additionalContext`, `updatedToolOutput`, `updatedMCPToolOutput`, `classifierContext` (plus top-level `decision`/`reason`) |
| `PostToolUseFailure`, `PostToolBatch`, `SubagentStart`, `PostModelSwitch` | `additionalContext` |
| `UserPromptSubmit` | `additionalContext`, `sessionTitle`, `suppressOriginalPrompt` |
| `UserPromptExpansion` | `additionalContext` |
| `SessionStart` | `additionalContext`, `initialUserMessage`, `sessionTitle`, `watchPaths`, `reloadSkills` |
| `Stop`, `SubagentStop` | `additionalContext` (non-error feedback that continues the conversation) |
| `PermissionDenied` | `retry` |
| `PreModelSwitch` | `permissionDecision` (`allow`/`deny`/`ask`), `permissionDecisionReason` |
| `PreSkillShellCommand` | PreToolUse format; can only block |
| `MessageDisplay` | `displayContent` |
| `CwdChanged`, `FileChanged` | `watchPaths` |
| `WorktreeCreate` (HTTP) | `worktreePath` |
| `Elicitation`, `ElicitationResult` | `action` (`accept`/`decline`/`cancel`), `content` |

### Adding context for Claude

`additionalContext` is wrapped in a system reminder at the point where the hook fired (session start, next to the prompt, next to the tool result, or at the end of the turn for Stop). Multiple hooks' values are all delivered. Write factual statements ("This repo uses `bun test`"), not imperative pseudo-system commands, which can trigger prompt-injection defenses. On `--resume`/`--continue`, mid-session context is replayed from the transcript (it can be stale); `SessionStart` re-runs with `source: "resume"`.

## Hook events

Cadence: per session (`SessionStart`, `SessionEnd`), per turn (`UserPromptSubmit`, `Stop`, `StopFailure`), per tool call (`PreToolUse`, `PostToolUse`), plus standalone events.

| Event | When it fires |
| :- | :- |
| `SessionStart` | Session begins or resumes |
| `Setup` | `--init-only`, or `-p` with `--init` / `--maintenance` |
| `InstructionsLoaded` | A CLAUDE.md or `.claude/rules/*.md` file is loaded |
| `UserPromptSubmit` | A prompt is submitted (also scheduled tasks, background subagent reports, cross-session messages) |
| `UserPromptExpansion` | A typed command (skill, custom command, MCP prompt) expands into a prompt |
| `PreSkillShellCommand` | Before a skill's injected `` !`cmd` `` runs (v2.1.332+) |
| `MessageDisplay` | While assistant text streams to the screen |
| `PreToolUse` | Before a tool call |
| `PermissionRequest` | When a permission dialog is about to appear |
| `PermissionDenied` | When auto mode denies a call |
| `PostToolUse` | After a tool call succeeds |
| `PostToolUseFailure` | After a tool call fails |
| `PostToolBatch` | After a batch of parallel tool calls resolves, before the next model call |
| `Notification` | Claude Code sends a notification |
| `SubagentStart` | A subagent is spawned or resumed |
| `SubagentStop` | A subagent finishes |
| `TaskCreated` | A task is being created via `TaskCreate` |
| `TaskCompleted` | A task is being marked completed |
| `Stop` | Main agent finishes responding (not on user interrupt) |
| `StopFailure` | Turn ends due to an API error |
| `TeammateIdle` | An agent-team teammate is about to go idle |
| `ConfigChange` | A settings, managed policy or skill file changes |
| `CwdChanged` | The working directory changes |
| `DirectoryAdded` | `/add-dir` or SDK `register_repo_root` |
| `FileChanged` | A watched file changes on disk |
| `WorktreeCreate` | A worktree is created (replaces git behavior) |
| `WorktreeRemove` | A hook-created worktree is removed |
| `PreCompact` / `PostCompact` | Before / after compaction |
| `PreModelSwitch` / `PostModelSwitch` | Before a requested switch / after any model change (v2.1.251+) |
| `Elicitation` / `ElicitationResult` | MCP server asks for user input / after the user responds |
| `SessionEnd` | Session terminates |

### SessionStart

Only `command` and `mcp_tool` handlers. Matchers: `startup`, `resume` (`--resume`, `--continue`, `/resume`), `clear`, `compact`, `fork`.

Input: `source`, optional `model`, `agent_type` (with `--agent`), `session_title`; on resume/fork with prior responses (v2.1.251+): `seconds_since_last_response`, `context_tokens`, `prompt_cache_likely_expired`, `estimated_cache_write_usd`.

Output: `additionalContext` (or plain stdout), `initialUserMessage` (`-p` only), `sessionTitle`, `watchPaths`, `reloadSkills` (re-scan skill/command directories after hooks finish). Cannot block.

**`CLAUDE_ENV_FILE`**: available to `SessionStart`, `Setup`, `CwdChanged`, `FileChanged` (not to PowerShell hooks). Append `export` lines to persist variables for later Bash commands:

```bash
#!/bin/bash
if [ -n "$CLAUDE_ENV_FILE" ]; then
  echo 'export NODE_ENV=production' >> "$CLAUDE_ENV_FILE"
  echo 'export PATH="$PATH:./node_modules/.bin"' >> "$CLAUDE_ENV_FILE"
fi
exit 0
```

### Setup

Fires only with `claude --init-only` (matcher `init`), `claude -p --init` (`init`), or `claude -p --maintenance` (`maintenance`). Input: `trigger`. Only `command` handlers; cannot block; JSON output discarded. Not a substitute for per-session setup (use `SessionStart`).

### InstructionsLoaded

Input: `file_path`, `memory_type` (`User`, `Project`, `Local`, `Managed`), `load_reason`, `globs` (for `path_glob_match`), `trigger_file_path`, `parent_file_path`. Observability only; output discarded.

### UserPromptSubmit

Input: `prompt` (pasted text expanded; slash commands as typed), optional `session_title`. Default timeout 30 s; a timed-out hook's context is discarded.

Output: plain stdout or `additionalContext` adds context; `decision: "block"` + `reason` (shown to the user, not added to context) rejects the prompt; `sessionTitle`; `suppressOriginalPrompt`. It **cannot rewrite** the prompt.

### UserPromptExpansion

Fires when a typed `/command` expands (typing `/skill` bypasses `PreToolUse` on the `Skill` tool). Input: `expansion_type` (`slash_command` or `mcp_prompt`), `command_name`, `command_args`, `command_source`, `prompt`. Output: `decision: "block"`, `reason`, `additionalContext`.

### PreSkillShellCommand

Before an injected skill shell command runs (`PreToolUse` does **not** fire for these). Recommended: matcher `Bash|PowerShell`, a non-async `command`/`http`/`mcp_tool` handler in settings or a plugin, `onFailure: "block"`. Input: `tool_name`, `tool_input.command`, `tool_use_id`, `command_name`, `command_source`, `invoked_by` (`user`, `claude`, `other`). It can only block (exit 2, `deny`, `decision: "block"`); `ask`, `defer` or `updatedInput` also block.

### MessageDisplay

Display-only transformation of streamed assistant text. Input: `turn_id`, `message_id`, `index`, `final`, `delta`. Output: `displayContent`. Default timeout 10 s; transcript and Claude's view keep the original text.

### PreToolUse

Matches tool names: `Bash`, `PowerShell`, `Edit`, `Write`, `Read`, `Glob`, `Grep`, `Agent`, `Workflow`, `WebFetch`, `WebSearch`, `AskUserQuestion`, `ExitPlanMode`, MCP tools. Does not fire for `EndConversation`, injected skill commands, or `@`-mentioned files (inserted without a tool call).

Input: `tool_name`, `tool_input`, `tool_use_id`; MCP tools also get `mcp_server` `{name, source}` (v2.1.274+). File paths for `Write`/`Edit`/`Read` are always absolute (backslashes on Windows; normalize before comparing).

Selected `tool_input` shapes:

| Tool | Fields |
| :- | :- |
| `Bash` | `command`, `description`, `timeout`, `run_in_background` |
| `Write` | `file_path`, `content` |
| `Edit` | `file_path`, `old_string`, `new_string`, `replace_all` |
| `Read` | `file_path`, `offset`, `limit` |
| `Glob` | `pattern`, `path` |
| `Grep` | `pattern`, `path`, `glob`, `output_mode`, `-i`, `multiline` |
| `WebFetch` | `url`, `prompt`, `offset` |
| `WebSearch` | `query`, `allowed_domains`, `blocked_domains`, `mode` |
| `Agent` | `prompt`, `description`, `subagent_type`, `model` |
| `AskUserQuestion` | `questions`, `answers` (supply via `updatedInput` to answer programmatically) |
| `ExitPlanMode` | `plan`, `planFilePath` (injected) |

Decision control (`hookSpecificOutput`):

| Field | Description |
| :- | :- |
| `permissionDecision` | `allow` skips the prompt (deny/ask rules still apply; some actions are never auto-approved), `deny` blocks, `ask` prompts the user, `defer` ends the turn for later resume (`-p` only, single tool call) |
| `permissionDecisionReason` | `ask`: shown to the user; `deny`: shown to Claude; `allow`/`defer`: debug log only |
| `updatedInput` | Replaces the **entire** input object (include unchanged fields). Permission rules are evaluated against it |
| `additionalContext` | Context next to the tool result |

Multiple hooks: precedence `deny` > `defer` > `ask` > `allow`. Do not have several hooks rewrite the same input (result undefined). The legacy top-level `decision: "approve"/"block"` is deprecated for this event. `ask` prompts are labeled with the hook source (`[settings]`, `[plugin:<name>]`, `[skill]`).

A hook `deny` holds in **every** permission mode, including `bypassPermissions`; a hook `allow` cannot loosen deny rules.

### PermissionRequest

Fires when a permission dialog is about to be shown (or a call would be auto-denied because nobody can answer in `-p`). Input: `tool_name`, `tool_input`, optional `permission_suggestions`, `mcp_server` (no `tool_use_id`). Exit 2 is ignored. Not run for sandbox network requests.

```json
{
  "hookSpecificOutput": {
    "hookEventName": "PermissionRequest",
    "decision": {
      "behavior": "allow",
      "updatedInput": { "command": "npm run lint" },
      "updatedPermissions": [
        { "type": "setMode", "mode": "acceptEdits", "destination": "session" }
      ]
    }
  }
}
```

Permission update entries (`updatedPermissions` / `permission_suggestions`):

| `type` | Fields |
| :- | :- |
| `addRules`, `replaceRules`, `removeRules` | `rules` (`[{toolName, ruleContent?}]`), `behavior` (`allow`/`deny`/`ask`), `destination` |
| `setMode` | `mode` (`default`, `auto`, `acceptEdits`, `dontAsk`, `bypassPermissions`, `plan`, `manual`), `destination` |
| `addDirectories`, `removeDirectories` | `directories`, `destination` |

`destination`: `session`, `localSettings`, `projectSettings`, `userSettings`. `setMode: bypassPermissions` only works if bypass was available at launch and is never persisted as `defaultMode`.

### PermissionDenied

Fires when **auto mode** denies a call (not for user denials, hook denials or deny rules). Input adds `reason`. Output: `hookSpecificOutput.retry: true` tells the model it may retry (ignored for no-verdict denials).

### PostToolUse

Input: `tool_input`, `tool_response` (tool-specific structure), `tool_use_id`, optional `duration_ms`, `mcp_server`. For `Agent`, `tool_response` includes `status`, `agentId`, `content`, `resolvedModel`, `totalTokens`, `totalDurationMs`, `totalToolUseCount`, `usage`. A Bash command may carry `tool_response.bashEditDiff` (public beta).

Output: `decision: "block"` + `reason` (added next to the result; original output still visible), `additionalContext`, `updatedToolOutput` (must match the tool's output shape; only changes what Claude sees), `updatedMCPToolOutput`, `classifierContext`. Cannot undo the action.

### PostToolUseFailure

Input adds `error` (string; Bash starts with `Exit code N`), `is_interrupt`, `duration_ms`. Not fired for validation errors or permission denials. Output: `additionalContext`.

### PostToolBatch

Once per batch of parallel calls. Input: `tool_calls[]` with `tool_name`, `tool_input`, `tool_use_id`, `tool_response` (serialized as the model sees it). Output: `additionalContext`; `decision: "block"` or `continue: false` stops the loop.

### Notification

Input: `message`, optional `title`, `notification_type`. Cannot block; `systemMessage`/`continue` discarded; `terminalSequence` honored. `permission_prompt` fires after about 6 s of inactivity; `idle_prompt` about 60 s after Claude finished. For an immediate signal on permission requests, use `PermissionRequest`.

### SubagentStart / SubagentStop

`SubagentStart` input: `agent_id`, `agent_type`. Output: `additionalContext` injected into the subagent. Cannot block.

`SubagentStop` input: `stop_hook_active`, `agent_id`, `agent_type`, `agent_transcript_path`, `last_assistant_message`, `background_tasks`, `session_crons`. Block with `decision: "block"` + `reason`, or continue with `additionalContext`. For `web-fetch`, only managed-settings hooks run. Internal agents (prompt suggestions, `/btw`) can fire `SubagentStop` with an empty `agent_type`.

### TaskCreated / TaskCompleted

Input: `task_id`, `task_subject`, optional `task_description`, `teammate_name`, `team_name` (deprecated). Exit 2 or `decision: "block"` cancels creation / keeps the task open. `continue: false` is ignored on TaskCreated.

### Stop

Fires when the main agent finishes responding (not on interrupt; API errors fire `StopFailure`). Input: `stop_hook_active`, `last_assistant_message`, `background_tasks[]`, `session_crons[]`. Block with `decision: "block"` and a **required** `reason`, or give one more instruction with `hookSpecificOutput.additionalContext`.

**Infinite-loop guard**: after 8 consecutive continuations Claude Code overrides the block (`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP` raises it). Check `stop_hook_active` and exit 0 when true. The built-in `/goal` command is a shortcut for a session-scoped prompt-based Stop hook.

### StopFailure

Input: `error` (matcher value), `error_details`, `last_assistant_message` (the API error text). Output and exit code ignored except `terminalSequence`.

### TeammateIdle

Input: `teammate_name`, `team_name`. Exit 2 / `decision: "block"` keeps the teammate working; `continue: false` lets it go idle.

### ConfigChange

Input: `source`, `file_path`. Exit 2 / `decision: "block"` skips the reload (never for `policy_settings`). Not fired for changes saved through the UI in the same session.

### CwdChanged / FileChanged / DirectoryAdded

- `CwdChanged`: input `old_cwd`, `new_cwd`; output `watchPaths`; has `CLAUDE_ENV_FILE` (cleared on the next change). Useful with direnv.
- `FileChanged`: the matcher is split on `|` into **literal filenames** to watch (regex is useless here). Input `file_path`, `event` (`change`, `add`, `unlink`). Output `watchPaths`. Fires regardless of what changed the file (Edit, Bash, external process). Beware of loops when the hook rewrites the file.
- `DirectoryAdded`: input `directory`, `source`. Runs in the background; not for `--add-dir` at startup.

### WorktreeCreate / WorktreeRemove

`WorktreeCreate` **replaces** git worktree creation (for `--worktree`, `EnterWorktree`, subagent `isolation: worktree`, background sessions...). Input: `name`. A command hook prints the absolute path as the **last non-empty stdout line** (send everything else to stderr); an HTTP hook returns `hookSpecificOutput.worktreePath`. `.worktreeinclude` is not processed.

`WorktreeRemove` input: `worktree_path`. Not run when a subagent's worktree is kept. Without it, Claude Code falls back to `git worktree remove --force`-like behavior.

### PreCompact / PostCompact

`PreCompact` input: `trigger`, `custom_instructions`. Exit 2 / `decision: "block"` blocks compaction. Plain stdout on exit 0 becomes **instructions for the compaction summary**. `PostCompact` input: `trigger`, `compact_summary`; no control.

### PreModelSwitch / PostModelSwitch

`PreModelSwitch` input: `from_model`, `to_model`, `requested_model`, `source` (`command`, `picker`, `sdk`), `context_tokens`, `prompt_cache_warm`, `cache_ttl`, `estimated_cache_write_usd`, `pricing`. Output: `permissionDecision` `allow`/`deny`/`ask` (precedence deny > ask > allow); exit 2 or timeout blocks. `PostModelSwitch` adds `source` values `auto` and `resume`; output `additionalContext` delivered with the next request.

### SessionEnd

Input: `reason` (`clear`, `resume`, `logout`, `prompt_input_exit`, `other`). No decision control. Default budget 1.5 s; raise with a per-hook `timeout` (up to 60 s) or `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS`.

### Elicitation / ElicitationResult

`Elicitation` input: `mcp_server_name`, `message`, optional `mode` (`form`/`url`), `url`, `elicitation_id`, `requested_schema`. Output `action` (`accept` with `content`, `decline`, `cancel`); no output leaves the dialog to the user. `ElicitationResult` input: `mcp_server_name`, `action`, optional `mode`, `elicitation_id`, `content`; can modify or block (decline) the response.

## Async hooks

`"async": true` (command hooks only) runs in the background; decision fields have no effect. When the process exits, `additionalContext` and `systemMessage` are delivered to Claude on the next turn. `timeout` is not enforced. In `-p` mode, async hooks still running at teardown are killed. `asyncRewake: true` additionally wakes Claude immediately on exit 2. Completion notices show only in verbose mode (`Ctrl+O`).

## Environment variables and placeholders

| Name | Meaning |
| :- | :- |
| `${CLAUDE_PROJECT_DIR}` | Project root where the session started (does **not** follow worktrees or `cd`; read `cwd` for that) |
| `${CLAUDE_PLUGIN_ROOT}` | Plugin installation directory |
| `${CLAUDE_PLUGIN_DATA}` | Plugin persistent data directory |
| `CLAUDE_ENV_FILE` | File for persisting env vars (SessionStart, Setup, CwdChanged, FileChanged) |
| `CLAUDE_EFFORT` | Current effort level |
| `CLAUDE_CODE_REMOTE` | `"true"` in remote web environments |
| `CLAUDE_PLUGIN_OPTION_<KEY>` | Plugin user-config values for shell-form plugin hooks |
| `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP` | Raises the 8-continuation Stop cap |
| `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS` | SessionEnd budget |
| `CLAUDE_CODE_DEBUG_LOG_LEVEL=verbose` | More hook matching detail in the debug log |

The placeholders are also exported as environment variables to the spawned process. Hooks inherit the parent environment (minus `OTEL_*` exporter variables and, with `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1`, scrubbed variables). Hook processes have no controlling terminal: they cannot write to `/dev/tty` (use `terminalSequence`).

## Security

- Command hooks run with **your full user permissions**. Review every hook before adding it.
- **Workspace trust**: interactive sessions hold back all settings-file hooks until the folder's trust dialog is accepted. `-p` and SDK sessions treat the folder as trusted, so a repository's committed `.claude/settings.json` hooks run. Before scripting `claude -p` over an untrusted repo, review `.claude/`, use `--bare`, or pass `--settings '{"disableAllHooks": true}'`.
- Project **subagent** frontmatter hooks need explicit folder trust (a `-p` session does not count).
- Best practices: validate input, quote variables (`"$VAR"`), reject `..` path traversal, use absolute paths (`${CLAUDE_PROJECT_DIR}`), skip sensitive files (`.env`, `.git/`, keys).
- `if` and matchers are best-effort filters; enforce hard limits with permission rules and the sandbox.
- A blocking `UserPromptSubmit` hook does not keep a secret off disk (the prompt still lands in local history/transcripts).

## Debugging

- `claude --debug` writes to `~/.claude/debug/<session-id>.txt`; `claude --debug-file <path>` picks the path. Search for `Hooks:` duration lines.
- Test a script manually: `echo '{"tool_name":"Bash","tool_input":{"command":"ls"}}' | ./my-hook.sh; echo $?`
- `command not found`: use absolute paths or exec form (`"args": []`). Make scripts executable (`chmod +x`).
- JSON ignored: check that nothing else (shell profile banners) prints to stdout, and that fields are at the right level (`hookSpecificOutput` vs top level).

## Examples

### Desktop notification when Claude needs input (macOS)

```json
{
  "hooks": {
    "Notification": [
      {
        "matcher": "",
        "hooks": [
          { "type": "command", "command": "osascript -e 'display notification \"Claude Code needs your attention\" with title \"Claude Code\"'" }
        ]
      }
    ]
  }
}
```

### Auto-format after edits

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          { "type": "command", "command": "f=$(jq -r '.tool_input.file_path') && npx prettier --write --ignore-unknown \"$f\"" }
        ]
      }
    ]
  }
}
```

### Protect files

```bash
#!/bin/bash
# .claude/hooks/protect-files.sh
INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty')
FILE_PATH="${FILE_PATH//\\//}"   # normalize Windows separators
for pattern in ".env" "package-lock.json" ".git/"; do
  if [[ "$FILE_PATH" == *"$pattern"* ]]; then
    echo "Blocked: $FILE_PATH matches protected pattern '$pattern'" >&2
    exit 2
  fi
done
exit 0
```

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/protect-files.sh" }] }
    ]
  }
}
```

Note that Bash can still modify these files; add `Edit(...)` deny rules and sandboxing for stronger guarantees.

### Deny destructive commands with JSON

```bash
#!/bin/bash
COMMAND=$(jq -r '.tool_input.command')
if echo "$COMMAND" | grep -q 'rm -rf'; then
  jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse",
    permissionDecision: "deny",
    permissionDecisionReason: "Destructive command blocked by hook"}}'
else
  exit 0   # no decision: normal permission flow
fi
```

### Fail closed when the guard script is missing

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Bash",
        "hooks": [{ "type": "command", "command": "node",
                    "args": ["${CLAUDE_PROJECT_DIR}/.claude/hooks/check-command.js"],
                    "onFailure": "block" }] }
    ]
  }
}
```

### Re-inject context after compaction

```json
{
  "hooks": {
    "SessionStart": [
      { "matcher": "compact",
        "hooks": [{ "type": "command", "command": "echo 'Reminder: use Bun, not npm. Run bun test before committing.'" }] }
    ]
  }
}
```

### Auto-approve ExitPlanMode

```json
{
  "hooks": {
    "PermissionRequest": [
      { "matcher": "ExitPlanMode",
        "hooks": [{ "type": "command",
          "command": "jq -c '{hookSpecificOutput: {hookEventName: \"PermissionRequest\", decision: {behavior: \"allow\", updatedInput: .tool_input}}}'" }] }
    ]
  }
}
```

Keep the matcher narrow: an empty matcher would auto-approve every prompt.

### Stop gate with a prompt hook

```json
{
  "hooks": {
    "Stop": [
      { "hooks": [{ "type": "prompt",
          "prompt": "Evaluate if Claude should stop: $ARGUMENTS. Check if all tasks are complete. Respond {\"ok\": true} or {\"ok\": false, \"reason\": \"...\"}.",
          "timeout": 30 }] }
    ]
  }
}
```

### Stop gate with an agent hook (experimental)

```json
{
  "hooks": {
    "Stop": [
      { "hooks": [{ "type": "agent",
          "prompt": "Verify that all unit tests pass. Run the test suite and check the results. $ARGUMENTS",
          "timeout": 120 }] }
    ]
  }
}
```

### Stop hook loop guard

```bash
#!/bin/bash
INPUT=$(cat)
if [ "$(echo "$INPUT" | jq -r '.stop_hook_active')" = "true" ]; then
  exit 0   # already continued once; allow stop
fi
if ! npm test >/dev/null 2>&1; then
  echo "Tests are failing; fix them before finishing." >&2
  exit 2
fi
exit 0
```

### Async tests after edits

```bash
#!/bin/bash
INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty')
[[ "$FILE_PATH" != *.ts && "$FILE_PATH" != *.js ]] && exit 0
if RESULT=$(npm test 2>&1); then MSG="Tests passed after editing $FILE_PATH"
else MSG="Tests failed after editing $FILE_PATH: $RESULT"; fi
jq -nc --arg msg "$MSG" '{hookSpecificOutput: {hookEventName: "PostToolUse", additionalContext: $msg}}'
```

```json
{ "type": "command", "command": "${CLAUDE_PROJECT_DIR}/.claude/hooks/run-tests-async.sh", "args": [], "async": true }
```

### MCP tool hook

```json
{
  "hooks": {
    "PostToolUse": [
      { "matcher": "Write|Edit",
        "hooks": [{ "type": "mcp_tool", "server": "my_server", "tool": "security_scan",
                    "input": { "file_path": "${tool_input.file_path}" } }] }
    ]
  }
}
```

### Hooks in skill frontmatter

```yaml
---
name: secure-operations
description: Perform operations with security checks
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: '"${CLAUDE_PROJECT_DIR}"/scripts/security-check.sh'
---
```

Each skill source (project, personal folder, each plugin) may register at most 1,024 hooks with matchers totalling 16,384 characters per session (v2.1.304+).

## Related

- [subagents.md](./subagents.md) - frontmatter hooks, `SubagentStart`/`SubagentStop`
- [skills.md](./skills.md) - skill frontmatter hooks, injected commands, `PreSkillShellCommand`
- [slash-commands.md](./slash-commands.md) - `/hooks`, `/goal`
- [settings.md](./settings.md) - settings files and precedence
- [../plugins/components.md](../plugins/components.md) - `hooks/hooks.json` in plugins

## Sources

- https://code.claude.com/docs/en/hooks (redirect target of https://docs.claude.com/en/docs/claude-code/hooks)
- https://code.claude.com/docs/en/hooks-guide
- https://code.claude.com/docs/en/sub-agents
