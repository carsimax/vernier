# Status line

The status line is a customisable row at the bottom of the Claude Code terminal UI. Claude Code runs a shell command you configure, passes it JSON session data on **stdin**, and displays whatever the command prints to **stdout**. It runs locally and consumes no API tokens. It renders above the built-in footer badges (it does not replace them) and hides temporarily during the help menu and permission prompts.

Related: [settings.md](./settings.md) (`statusLine` key), [keybindings.md](./keybindings.md) (vim mode), [permissions.md](./permissions.md#workspace-trust) (trust), [output-styles.md](./output-styles.md).

> Source snapshot: <https://code.claude.com/docs/en/statusline> fetched 2026-12-07.

## Configuration

Generate one interactively:

```text
/statusline show model name and context percentage with a progress bar
```

Claude Code writes a script in `~/.claude/` and updates your settings. Remove it with `/statusline delete` (or `clear`, `remove it`), or delete the key.

Manual configuration in `~/.claude/settings.json` (or project settings):

```json
{
  "statusLine": {
    "type": "command",
    "command": "~/.claude/statusline.sh",
    "padding": 2,
    "refreshInterval": 5
  }
}
```

| Field | Type | Default | Description |
| :- | :- | :- | :- |
| `type` | `"command"` | required | Run a shell command |
| `command` | string | required | Script path or inline shell command (runs in a shell) |
| `padding` | number (characters) | `0` | Extra horizontal indentation on top of built-in spacing |
| `refreshInterval` | number (seconds, min `1`) | unset | Also re-run on a timer (clocks, external state, idle sessions) |
| `hideVimModeIndicator` | Boolean | `false` | Hide the built-in `-- INSERT --` text when your script renders `vim.mode` |

Inline example:

```json
{
  "statusLine": {
    "type": "command",
    "command": "jq -r '\"[\\(.model.display_name)] \\(.context_window.used_percentage // 0)% context\"'"
  }
}
```

## Execution model

- Runs at session start/resume, and again when: a new assistant message arrives, `/compact` finishes, the permission mode changes, vim mode toggles, the `command` changes, a `refreshInterval` elapses, a `rate_limits.*.resets_at` time passes, or a warm prompt cache reaches `expires_at`.
- Updates are debounced at **300 ms**; a new trigger cancels an in-flight run.
- Output is shown only after the script exits with code **0**; non-zero exit or empty output blanks the line.
- Each `echo`/`print` line becomes a row (multi-line supported). ANSI colours and OSC 8 hyperlinks are supported if the terminal supports them (`FORCE_HYPERLINK=1` overrides detection; Terminal.app has no clickable links).
- Terminal size is passed in `COLUMNS` and `LINES` (`stty size` may fail). Keep lines at least 4 columns narrower than `COLUMNS` (minus `2 * padding`) to avoid `…` truncation; emoji count as 2 columns.
- Subject to **workspace trust** like hooks: blank until the folder is trusted (`claude --debug` logs `Status line command skipped: workspace trust not accepted`).
- `disableAllHooks: true` (non-managed) disables a non-managed status line; managed `allowManagedHooksOnly` allows only a managed `statusLine`.
- Windows: runs through Git Bash when installed, else PowerShell. Use forward slashes in paths; for PowerShell use `powershell -NoProfile -File C:/Users/<you>/.claude/statusline.ps1`.
- Outside fullscreen rendering, notifications (MCP errors, auto-update, context-low warnings, verbose token counter) share the row.

## JSON input schema

| Field | Description |
| :- | :- |
| `model.id`, `model.display_name` | Current model ID and display name |
| `cwd`, `workspace.current_dir` | Current working directory (same value; prefer `workspace.current_dir`) |
| `workspace.project_dir` | Directory Claude Code was launched in |
| `workspace.added_dirs` | Directories added via `/add-dir` or `--add-dir` (empty array if none) |
| `workspace.git_worktree` | Linked git worktree name (absent in the main working tree) |
| `workspace.repo.host` / `.owner` / `.name` | Parsed from the `origin` remote (absent without one) |
| `cost.total_cost_usd` | Estimated session cost in USD (client-side, list price unless `modelPricing` applies; resets on `/clear`) |
| `cost.total_duration_ms` | Wall-clock session time (accumulates across resumes) |
| `cost.total_api_duration_ms` | Time waiting for API responses |
| `cost.total_lines_added`, `cost.total_lines_removed` | Lines changed |
| `context_window.total_input_tokens`, `.total_output_tokens` | Tokens in context from the last API response (input includes cache reads/writes) |
| `context_window.context_window_size` | Maximum context window in tokens |
| `context_window.used_percentage` / `.remaining_percentage` | Percentage of the auto-compact window used (or of `context_window_size` with auto-compact off); may be `null` early |
| `context_window.current_usage` | `{input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens}`; `null` before the first response and after `/compact` |
| `exceeds_200k_tokens` | Whether last response total exceeded a fixed 200k threshold |
| `fast_mode` | Fast mode enabled |
| `effort.level` | `low` / `medium` / `high` / `xhigh` / `max` (absent if the model has no effort parameter) |
| `thinking.enabled` | Extended thinking enabled |
| `rate_limits.five_hour.*`, `rate_limits.seven_day.*` | `used_percentage` (0-100), `resets_at` (epoch seconds); Pro/Max/Ultra only, after the first response |
| `rate_limits.spend_limit.*` | Gateway spend limit: `used_percentage`, `resets_at`, optional `used_usd`, `limit_usd`, `period` (`daily`/`weekly`/`monthly`) |
| `prompt_cache.*` | Main-conversation cache stats: `warm`, `caching_observed`, `ttl` (`"5m"`/`"1h"`), `expires_at`, `requests`, `misses`, `expected_rebuilds`, `hit_ratio`, `cache_write_tokens`, `miss_recache_tokens`, `last_miss_at`, `last_miss_cause`, `miss_causes`, `recache_tokens_if_cold` (v2.1.251+) |
| `session_id` | Session ID |
| `session_name` | Custom (`--name`, `/rename`) or AI-generated title (absent otherwise) |
| `prompt_id` | UUID of the prompt being processed (matches OpenTelemetry `prompt.id`) |
| `transcript_path` | Transcript file path |
| `version` | Claude Code version |
| `output_style.name` | Current output style |
| `vim.mode` | `NORMAL`, `INSERT`, `VISUAL`, `VISUAL LINE` (only when vim mode is on) |
| `agent.name` | Agent name with `--agent` or `agent` setting |
| `pr.number`, `pr.url`, `pr.review_state`, `pr.kind` | Open PR (or GitLab MR, `kind: "mr"`) for the branch; `review_state`: `approved`/`pending`/`changes_requested`/`draft` |
| `worktree.name` / `.path` / `.branch` / `.original_cwd` / `.original_branch` | Present only in a worktree session |

Example payload (abridged from the official schema):

```json
{
  "cwd": "/current/working/directory",
  "session_id": "abc123...",
  "session_name": "my-session",
  "transcript_path": "/path/to/transcript.jsonl",
  "model": { "id": "claude-opus-5-5", "display_name": "Opus" },
  "workspace": {
    "current_dir": "/current/working/directory",
    "project_dir": "/original/project/directory",
    "added_dirs": [],
    "repo": { "host": "github.com", "owner": "anthropics", "name": "claude-code" }
  },
  "version": "2.1.90",
  "output_style": { "name": "default" },
  "cost": {
    "total_cost_usd": 0.01234,
    "total_duration_ms": 45000,
    "total_api_duration_ms": 2300,
    "total_lines_added": 156,
    "total_lines_removed": 23
  },
  "context_window": {
    "total_input_tokens": 15500,
    "total_output_tokens": 1200,
    "context_window_size": 200000,
    "used_percentage": 8,
    "remaining_percentage": 92,
    "current_usage": {
      "input_tokens": 8500,
      "output_tokens": 1200,
      "cache_creation_input_tokens": 5000,
      "cache_read_input_tokens": 2000
    }
  },
  "exceeds_200k_tokens": false,
  "fast_mode": false,
  "effort": { "level": "high" },
  "thinking": { "enabled": true },
  "rate_limits": {
    "five_hour": { "used_percentage": 23.5, "resets_at": 1738425600 },
    "seven_day": { "used_percentage": 41.2, "resets_at": 1738857600 }
  },
  "vim": { "mode": "NORMAL" }
}
```

Fields that may be absent: `session_name`, `prompt_id`, `workspace.git_worktree`, `workspace.repo`, `effort`, `vim`, `agent`, `pr`, `worktree`, `rate_limits` (and each window independently), `prompt_cache`. Always use fallbacks (`// 0`, `// empty` in jq).

## Examples

### Minimal (Bash + jq)

```bash
#!/bin/bash
input=$(cat)
MODEL=$(echo "$input" | jq -r '.model.display_name')
DIR=$(echo "$input" | jq -r '.workspace.current_dir')
PCT=$(echo "$input" | jq -r '.context_window.used_percentage // 0' | cut -d. -f1)
echo "[$MODEL] 📁 ${DIR##*/} | ${PCT}% context"
```

Then `chmod +x ~/.claude/statusline.sh`.

### Git status with colours

```bash
#!/bin/bash
input=$(cat)
MODEL=$(echo "$input" | jq -r '.model.display_name')
DIR=$(echo "$input" | jq -r '.workspace.current_dir')
GREEN='\033[32m'; YELLOW='\033[33m'; RESET='\033[0m'

if git rev-parse --git-dir > /dev/null 2>&1; then
  BRANCH=$(git branch --show-current 2>/dev/null)
  STAGED=$(git diff --cached --numstat 2>/dev/null | wc -l | tr -d ' ')
  MODIFIED=$(git diff --numstat 2>/dev/null | wc -l | tr -d ' ')
  GIT_STATUS=""
  [ "$STAGED" -gt 0 ] && GIT_STATUS="${GREEN}+${STAGED}${RESET}"
  [ "$MODIFIED" -gt 0 ] && GIT_STATUS="${GIT_STATUS}${YELLOW}~${MODIFIED}${RESET}"
  echo -e "[$MODEL] 📁 ${DIR##*/} | 🌿 $BRANCH $GIT_STATUS"
else
  echo "[$MODEL] 📁 ${DIR##*/}"
fi
```

### Caching slow commands

The script runs often; cache expensive work (for example `git`) in a file keyed by `session_id` (not `$$`, which changes every run) and refresh it every few seconds:

```bash
#!/bin/bash
input=$(cat)
SESSION_ID=$(echo "$input" | jq -r '.session_id')
CACHE_FILE="/tmp/statusline-git-cache-$SESSION_ID"
CACHE_MAX_AGE=5
cache_is_stale() {
  [ ! -f "$CACHE_FILE" ] || \
  [ $(($(date +%s) - $(stat -c %Y "$CACHE_FILE" 2>/dev/null || stat -f %m "$CACHE_FILE" 2>/dev/null || echo 0))) -gt $CACHE_MAX_AGE ]
}
if cache_is_stale; then
  BRANCH=$(git branch --show-current 2>/dev/null)
  echo "$BRANCH" > "$CACHE_FILE"
fi
echo "🌿 $(cat "$CACHE_FILE")"
```

### Rate limit usage

```bash
FIVE=$(echo "$input" | jq -r '.rate_limits.five_hour.used_percentage // empty')
[ -n "$FIVE" ] && echo "5h: ${FIVE}%"
```

The official page also has Python and Node.js variants, multi-line progress bars, cost/duration tracking, OSC 8 clickable links, and Windows PowerShell examples.

## Testing and troubleshooting

- Test with mock input: `echo '{"model":{"display_name":"Opus"},"workspace":{"current_dir":"/home/user/project"},"context_window":{"used_percentage":25},"session_id":"test"}' | ./statusline.sh`
- Not appearing: check `chmod +x`, stdout (not stderr), exit code 0, workspace trust, `disableAllHooks` / `allowManagedHooksOnly`, Windows backslashes. `claude --debug` logs the script's stderr and first exit code.
- `--` or empty values: fields are `null` before the first API response; add fallbacks.
- `/context` can read higher than `used_percentage` because it estimates messages since the last response.
- Escape sequences printed literally: use `printf '%b'` instead of `echo -e`.
- Community projects mentioned by the docs: `ccstatusline`, `starship-claude`.

## Sources

- Customize your status line: <https://code.claude.com/docs/en/statusline> (formerly <https://docs.claude.com/en/docs/claude-code/statusline>)
- All settings (`statusLine`): <https://code.claude.com/docs/en/settings-reference.md>
