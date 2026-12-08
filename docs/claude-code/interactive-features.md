# Interactive features

This page covers what you do inside an interactive `claude` session: input modes, plan mode, checkpoints and rewind, context management and compaction, task lists, background commands and the Monitor tool, `@` mentions and images, model/effort/thinking/fast mode, cost tracking, memory editing, and session resume/branching. Snapshot of the official docs fetched 2026-12-07.

Related: [CLI reference](./cli-reference.md), [worktrees and parallelism](./worktrees-and-parallelism.md), [scheduling](./scheduling.md), [memory](./memory-and-rules.md), [permissions](./permissions.md), [subagents](./subagents.md), [hooks](./hooks.md), [slash commands](./slash-commands.md).

---

## 1. Input prefixes and keyboard shortcuts

### 1.1 Prefixes

| Prefix | Effect |
| :- | :- |
| `/` at start | Slash command or skill. |
| `!` at start | Shell mode: run the command directly, add command and output to the context, and Claude responds to the output. |
| `@` | File/directory path autocomplete; also MCP resources (`@server:resource`) and, with cross-session messaging (v2.1.232+), other live sessions. |
| `:` | Emoji shortcode. |
| `?` on empty input | Toggle the shortcut help panel. |

### 1.2 Most-used shortcuts

| Shortcut | Action |
| :- | :- |
| `Esc` | Interrupt Claude mid-turn (work so far is kept); close dialogs. |
| `Esc Esc` | With text: clear the draft (recall with `Up`). With empty input: open the rewind menu. |
| `Shift+Tab` (`Alt+M` on some Windows setups) | Cycle permission modes: `default` (shown as Manual) -> `acceptEdits` -> `plan` -> `bypassPermissions`/`auto` where available. |
| `Ctrl+C` | Interrupt; on empty input first press clears, second exits. |
| `Ctrl+D` | Exit (press twice within 800 ms). |
| `Ctrl+B` | Background the running Bash command or agent (tmux: press twice). |
| `Ctrl+T` | Toggle Claude's task checklist. |
| `Ctrl+O` | Toggle transcript viewer (tool details, thinking, timestamps, model per message). |
| `Ctrl+R` | Reverse search history. |
| `Ctrl+G` / `Ctrl+X Ctrl+E` | Edit the prompt (or a plan) in `$EDITOR`. |
| `Ctrl+S` | Stash / restore the prompt draft. |
| `Ctrl+V` (`Cmd+V` iTerm2, `Alt+V` Windows/WSL) | Paste an image as an `[Image #N]` chip. |
| `Ctrl+Enter` / `Ctrl+X Ctrl+S` | Send queued messages now. |
| `Ctrl+X Ctrl+K` | Stop all background subagents (press twice within 3 s). |
| `Option+P` / `Alt+P` | Switch model without clearing the prompt. |
| `Option+T` / `Alt+T` | Toggle extended thinking (no effect on models where thinking is always on). |
| `Option+O` / `Alt+O` | Toggle fast mode. |
| `Ctrl+L` | Redraw the screen. |
| `Ctrl+Z` | Suspend (Unix); `fg` to resume. |

Multiline input: `\` + `Enter` (all terminals), `Ctrl+J` (all terminals), `Shift+Enter` (native in iTerm2, WezTerm, Ghostty, Kitty, Warp, Windows Terminal 1.25+; otherwise run `/terminal-setup`), `Option+Enter` (macOS with Option as Meta). Vim editing mode is toggled via `/config` -> Editor mode (`/vim` was removed in v2.1.92). Custom bindings live in `~/.claude/keybindings.json` (`/keybindings`).

### 1.3 Queued messages

Typing and pressing `Enter` while Claude works queues the message without interrupting; Claude receives it when current tool calls finish (or at turn end). `Up` from the first row takes queued messages back.

### 1.4 Side questions: `/btw`

`/btw <question>` asks a side question about the current session without derailing the main thread.

---

## 2. Shell mode (`!`)

```text
! npm test
! git status
```

- Command and output are added to the conversation; Claude responds automatically (same cost as a normal prompt). Set `respondToBashCommands: false` in settings to add output without a response.
- Does not require Claude's interpretation or permission approval.
- Supports `Ctrl+B` backgrounding, history autocomplete (`Tab`), and path autocomplete after `/`.
- Exit with `Esc`, `Backspace`, or `Ctrl+U` on an empty prompt.
- Gotcha: shell-mode commands run **outside the sandbox** even when sandboxing is on (the sandbox applies to commands Claude runs), except in strict sandbox mode sessions.

---

## 3. Plan mode

Plan mode makes Claude research and propose changes without editing source files.

| How to enter | |
| :- | :- |
| `Shift+Tab` (cycle) | Interactive toggle. |
| `/plan [description]` | Enter plan mode for this prompt and optionally start the task. |
| `claude --permission-mode plan` | Start a session in plan mode. |
| `"defaultMode": "plan"` in `.claude/settings.json` | Project default for terminal sessions. |

Shell commands during planning: if auto mode is available and `useAutoModeDuringPlan` is on (default), a classifier reviews commands; otherwise commands outside the built-in read-only set prompt.

When the plan is ready, Claude asks how to proceed:

- **Yes, and use auto mode** (or **Yes, auto-accept edits** when auto mode is unavailable)
- **Yes, manually approve edits**
- **No, keep planning**

`Ctrl+G` opens the plan in your editor before approval. With `showClearContextOnPlanAccept` enabled there is an extra option to approve and clear the planning context. Approving names the session after the plan if it has no name.

Gotchas:
- At the approval prompt, `Shift+Tab` **approves** the plan; press `Esc` first to leave plan mode.
- The `opusplan` model alias uses Opus while in plan mode and Sonnet for execution.
- `/ultraplan` was removed; use plan mode.

See [permissions](./permissions.md) for the other modes (`default`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions`).

---

## 4. Checkpoints and rewind

A checkpoint is a restore point for files Claude edits with its file-editing tools.

- Every prompt that starts a turn creates a checkpoint. Snapshots are kept for the 100 most recent checkpoints per session.
- Checkpoints persist with the conversation, so `/rewind` works after `--resume`. Snapshots are removed by a retention sweep (default about 30 days).

Open the rewind menu with `/rewind` or `Esc Esc` on an empty prompt, pick a prompt, then choose:

| Action | Effect |
| :- | :- |
| Restore code and conversation | Revert both to that point. |
| Restore conversation | Rewind messages, keep current code. |
| Restore code | Revert files, keep the conversation. |
| Summarize from here | Compress the conversation from this point forward (targeted compaction). |
| Summarize up to here | Compress everything before this point. |
| Never mind | Cancel. |

You can type focus instructions into the "add context (optional)" field of a Summarize option. After `/clear` in the same process, the menu also offers `/resume <session-id> (previous session)`.

Limitations (official):
- Files changed **only by Bash** are not tracked. Once Claude edited a file with its edit tools, later Bash changes to it are undone too.
- **Subagent edits** are generally not restored (exception: foreground forked skills). Background forked skills and background `/code-review --fix` edits are not restored.
- Restoring can discard changes you or another session made to a tracked file after the checkpoint.
- Messages queued mid-turn have no checkpoint of their own ("No code restore").
- Symlinked and hard-linked paths are skipped.
- Rewound messages can reappear if you exit before sending another prompt.
- Not a replacement for git.

To explore an alternative while keeping the original intact, branch instead (`/branch` or `--fork-session`, see section 12).

---

## 5. Context management and compaction

| Command | Purpose |
| :- | :- |
| `/context [all]` | Colored grid of context usage plus optimization suggestions. |
| `/compact [instructions]` | Replace history with a summary, optionally focused. Costs a large request itself. |
| `/clear [name]` | New conversation with empty context (previous one stays resumable). Free; resets `/usage` session totals. |
| `/autocompact [auto\|<tokens>]` | Set the auto-compact window for the current model (saved to user settings under `modelSettings`). |

Auto-compaction window sources (highest wins): `CLAUDE_CODE_AUTO_COMPACT_WINDOW` env var > `--autocompact` flag > `/autocompact` per-model setting > `autoCompactWindow` setting > default. Accepted forms for the command/flag: `200000`, `500k`, `1M`, or a bare 100-1000 meaning thousands. Minimum 100K; capped at the model's window.

Gotcha: the env var reads a bare number as tokens (`200` = 200 tokens, raised to the 100K minimum), while `/autocompact 200` means 200,000.

Default thresholds: compaction at the model's context limit, except models with native 1M windows compact near 400K by default; 4.6-generation models without extended context compact at 200K; `CLAUDE_CODE_DISABLE_1M_CONTEXT=1` forces the 200K boundary. See also the `idleCompaction` setting. Hooks `PreCompact`/`PostCompact` fire around compaction ([hooks](./hooks.md)).

Practical tips: `/clear` between unrelated tasks, delegate verbose investigations to [subagents](./subagents.md), move rarely needed CLAUDE.md content into skills, and reduce MCP server overhead.

---

## 6. Task list (todos)

The task list is Claude's own to-do checklist (pending / in progress / complete), distinct from `/tasks` (running shells and subagents).

- `Ctrl+T` toggles it (shows up to five items).
- Persists across compactions; ask "show me all tasks" or "clear all tasks".
- Share a list across sessions: `CLAUDE_CODE_TASK_LIST_ID=my-project claude` (stored under `~/.claude/tasks/`).
- Availability: on by default for Opus 4.7, Sonnet 4.6, Haiku 4.5 and earlier. On other models (including newer ones and unrecognized IDs), opt in with `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`, or by naming a task tool in `--tools`/`--allowedTools`.

---

## 7. Background Bash and the Monitor tool

### 7.1 Background commands

Ask Claude to run something in the background, or press `Ctrl+B` during a Bash call. A command that hits its timeout is moved to the background automatically (unless it starts with `sleep`).

- Output goes to a file Claude can read; each task has an ID. `/tasks` (alias `/bashes`) lists and stops them.
- Cleaned up when Claude Code exits; if you background the whole session they keep running there.
- Killed if output exceeds 5 GB. May be stopped under critical memory pressure after 30 min idle (`CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1` to disable).
- No time limit in attended local sessions; unattended runs (`-p`, cloud) enforce a limit.
- A background command started by a foreground subagent ends when that subagent ends.
- Disable entirely with `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1` (also disables `Ctrl+B` and background skills).

### 7.2 Monitor tool

`Monitor` runs a command in the background and feeds **each output line** back to Claude as an event, so Claude can react mid-conversation (tail logs, poll CI/PR status, watch directories). It can also open a WebSocket (`ws` input instead of `command`; text messages become events, binary frames become placeholders, >1 MiB messages end the watch).

- Deadline per watch: 5 min default, 30 min max, 10 min max in single-prompt `-p` runs. Claude gets one notice at the deadline and may restart it.
- Uses Bash permission rules (`Bash(...)` allow/deny patterns apply). WebSocket connections prompt unless a `Monitor` allow rule exists.
- Plugins can declare monitors that start automatically ([plugins](../plugins/README.md)).
- On Bedrock/Vertex/Foundry or with telemetry disabled, requires v2.1.310+.

---

## 8. `@` mentions and images

- `@src/utils/auth.js` includes the file content (if within the Read tool limit, 25,000 tokens by default; text files over 256 KB are not included).
- `@src/components` includes a directory listing.
- `@github:repos/owner/repo/issues` references an MCP resource ([MCP](./mcp.md)).

Images: drag and drop into the terminal, paste with `Ctrl+V` (`Alt+V` on Windows/WSL), or give a path ("Analyze this image: /path/to/image.png"). Multiple images per conversation are fine; `Cmd/Ctrl+Click` on `[Image #N]` opens it.

---

## 9. Models, effort, thinking, fast mode

### 9.1 Choosing a model

Priority (highest first): `/model` in session > `--model` > `ANTHROPIC_MODEL` > `model` in settings > `ANTHROPIC_DEFAULT_MODEL`.

`/model <name>` switches and **saves as default** (writes `model` to user settings). In the picker, `Enter` switches and saves; `s` switches for this session only.

| Alias | Meaning |
| :- | :- |
| `default` | Account's runtime default. |
| `best` | Same as `opus`. |
| `opus` / `sonnet` / `haiku` | Latest of each family for your provider (on the Anthropic API at fetch time: Opus 5.5, Sonnet 5.5, Haiku 5.5; older on some third-party providers). |
| `fable` | Fable model for hardest/longest tasks (requires access). |
| `sonnet[1m]` / `opus[1m]` | 1M-token context variants (no effect where the model is natively 1M). |
| `opusplan` | Opus in plan mode, Sonnet for execution. |

Pin a version with a full ID (e.g. `claude-opus-5-5`) or `ANTHROPIC_DEFAULT_OPUS_MODEL` / `_SONNET_` / `_HAIKU_` / `_FABLE_`. `--fallback-model` / `fallbackModel` define fallback chains.

### 9.2 Effort

Effort controls adaptive reasoning. Levels: `low`, `medium`, `high`, `xhigh`, `max` (4.6-generation models lack `xhigh`). An unsupported level falls back to the highest supported one below it.

Resolution order: `CLAUDE_CODE_EFFORT_LEVEL` > in-session pick (`/effort`, `/model` slider) > `--effort` > settings (`modelSettings`, `effortLevel`) > model default (`medium` on Fable 5.2 / Opus 5.5 / Sonnet 5.5 / Haiku 5.5; `xhigh` on Opus 4.7; `high` on others).

- `/effort [level|auto|status|ultracode [on|off]]`; `/effort auto` clears the saved level.
- `effortLevel` in settings accepts `low`..`xhigh` (not `max`).
- Skills and subagents can set `effort` in frontmatter.
- `ultrathink` anywhere in a prompt requests deeper reasoning for that turn (and raises it to `xhigh` on supported surfaces/versions). Other phrases like "think hard" are plain text. Disable with `CLAUDE_CODE_DISABLE_ULTRATHINK=1`.
- `ultracode` is a Claude Code setting (not an effort level) that plans a dynamic workflow per substantive task (see [worktrees and parallelism](./worktrees-and-parallelism.md#5-dynamic-workflows)).
- `CLAUDE_CODE_EFFORT_LEVEL=auto` sends no effort level (API default applies).

### 9.3 Extended thinking

| Control | How |
| :- | :- |
| Session toggle | `Option+T` / `Alt+T` |
| Global default | `/config` -> thinking (saved as `alwaysThinkingEnabled`) |
| Disable via env | `MAX_THINKING_TOKENS=0` |
| View thinking | `Ctrl+O` (verbose); `showThinkingSummaries: true` to receive summaries |

Thinking cannot be turned off on Opus 5.5, Sonnet 5.5, Haiku 5.5, or Fable models; lower the effort instead. On Opus 4.6 / Sonnet 4.6, `CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING=1` reverts to fixed `MAX_THINKING_TOKENS` budgets.

### 9.4 Fast mode

Fast mode is a higher-speed API configuration of the same model (up to about 2.5x faster, higher price per token). Toggle with `/fast [on|off]`, `Option+O`/`Alt+O`, or `"fastMode": true` in user settings. A `↯` icon shows next to the prompt when active.

| Model (Anthropic API) | Fast input / output per MTok |
| :- | :- |
| Fable 5.2 | $16 / $80 |
| Opus 5.5 | $8 / $40 |
| Opus 5 (research preview) | $10 / $50 |

- On subscription plans, fast mode is billed via usage credits only (not included in plan limits). Team/Enterprise need an Owner to enable it.
- Enabling mid-conversation charges the whole context at the uncached fast rate once; enable at session start.
- If the current model does not support it, `/fast` switches to Opus (Anthropic API).
- Fast mode vs lower effort: fast keeps quality and costs more; lower effort thinks less. They can be combined.

---

## 10. Cost and usage tracking

- `/usage` (aliases `/cost`, `/stats`): session token usage and estimated cost (local estimate at list price unless an admin sets `modelPricing`), plan usage bars for subscribers, prompt-cache statistics, activity stats, and a breakdown with recommendations for behaviors above 10% of usage. Session totals reset on `/clear` (v2.1.211+).
- The spinner shows a live approximate output-token count for the current turn.
- `/insights` generates an HTML report analyzing recent sessions.
- Status line can show cost ([statusline](./statusline.md)).
- Why usage climbs in long sessions: long context resent each request, cache misses after breaks, session-scoped scheduled tasks firing while idle, background command check-ins, cross-session messages, goal check-ins, subagents/workflows, agent teammates, and compaction itself.
- For organization-level monitoring see [integrations: OpenTelemetry](./integrations.md#opentelemetry-and-monitoring).

---

## 11. Memory edits

- `/memory`: open and edit `CLAUDE.md` files (user, project, local), toggle auto memory (saved as `autoMemoryEnabled`), and browse auto-memory entries.
- Auto memory lives in `~/.claude/projects/<project>/memory/` (shared by all worktrees of the repo) as plain Markdown you can edit or delete.
- `/init` creates a project `CLAUDE.md`.
- Unverified: older versions supported a `#` prefix to append a line to memory; the current interactive-mode quick-commands table does not list it.

Details: [memory](./memory-and-rules.md).

---

## 12. Sessions: resume, name, branch, recap

| Action | How |
| :- | :- |
| Continue latest in this directory | `claude -c` |
| Resume by ID/name or picker | `claude -r [id\|name]`, `/resume [session]` |
| Name a session | `claude -n <name>`, `/rename [name]` |
| Branch the conversation | `/branch [name]`, or `claude --continue --fork-session` |
| Copy into a new background session | `/fork [prompt]` |
| Find sessions tied to a PR | `claude --from-pr <n\|url>` |
| Export | `/export [filename]` |
| One-line recap | `/recap` (automatic recap appears after you return to an unfocused terminal; toggle in `/config`) |

`/branch` keeps "allow for this session" grants (same process); `--fork-session` starts a new process without them. Running the same session in two terminals writes to one transcript and can lose messages on later resume; use `--fork-session` for each.

Transcripts are stored as `.jsonl` files under `~/.claude/projects/` (see the official sessions page for the exact layout). `claude purge` deletes local state.

---

## Sources

- https://code.claude.com/docs/en/interactive-mode
- https://code.claude.com/docs/en/checkpointing
- https://code.claude.com/docs/en/common-workflows
- https://code.claude.com/docs/en/permission-modes
- https://code.claude.com/docs/en/model-config
- https://code.claude.com/docs/en/fast-mode
- https://code.claude.com/docs/en/costs
- https://code.claude.com/docs/en/sessions
- https://code.claude.com/docs/en/tools-reference
- https://code.claude.com/docs/en/memory
- https://code.claude.com/docs/en/commands
