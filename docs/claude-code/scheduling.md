# Scheduling

Claude Code can run prompts later or repeatedly in three places: inside an open session (`/loop` and the `CronCreate` tools), on your machine through the Desktop app, and in the cloud ("cloud scheduled tasks", formerly **routines**, managed with `/schedule`). Cloud tasks can also be started by API calls and GitHub events. This page also covers push notifications and related event-driven options. Snapshot of the official docs fetched 2026-12-07.

Related: [interactive features](./interactive-features.md) (Monitor tool, background commands), [worktrees and parallelism](./worktrees-and-parallelism.md) (background sessions), [integrations](./integrations.md) (desktop app, web, GitHub Actions), [hooks](./hooks.md).

---

## 1. Compare the options

| | Cloud scheduled task | Desktop scheduled task | `/loop` / session cron |
| :- | :- | :- | :- |
| Runs on | Cloud (Anthropic-managed by default) | Your machine | Your machine |
| Machine must be on | No | Yes | Yes |
| Session must be open | No | No (app must be open) | Yes |
| Survives restarts | Yes | Yes | Restored on `--resume`/`--continue`, with exceptions |
| Local files | No (fresh clone) | Yes | Yes |
| MCP | Connectors per task | Config files and connectors | Inherits from the session |
| Permission prompts | Auto mode by default | Configurable per task | Inherits from the session |
| Minimum interval | 1 hour | 1 minute when Claude sets it, 1 hour in the forms | 1 minute |

Rule of thumb from the docs: cloud tasks for reliable unattended work, Desktop tasks when local files and tools are needed, `/loop` for quick polling during a session. For CI-driven schedules, use a GitHub Actions `schedule` trigger ([integrations](./integrations.md#github-actions)).

Event-driven alternatives:
- **Monitor tool**: stream a background script's output lines (or WebSocket messages) to Claude instead of polling ([interactive features](./interactive-features.md#72-monitor-tool)).
- **Channels** (research preview): an MCP server pushes messages/webhooks into a running session (`--channels`).
- **`/goal [condition|clear]`**: keep Claude working turn after turn until a condition is met.

---

## 2. `/loop` (session-scoped)

`/loop` is a bundled skill. Both arguments are optional:

| Input | Example | Behavior |
| :- | :- | :- |
| Interval + prompt | `/loop 5m check the deploy` | Fixed cron schedule. |
| Prompt only | `/loop check whether CI passed and address any review comments` | Claude picks a delay of 1 min to 1 h after each iteration (self-paced). |
| Interval only / nothing | `/loop`, `/loop 15m` | Runs `loop.md` if present, otherwise the built-in maintenance prompt. |
| Skill as prompt | `/loop 20m /review-pr 1234` | Re-runs the skill (only skills Claude may invoke itself). |

Interval syntax: leading token (`30m`) or trailing clause (`every 2 hours`); units `s`, `m`, `h`, `d`. Seconds round up to a minute; intervals that do not map to a clean cron step (e.g. `7m`, `90m`) are rounded and Claude reports the choice.

Built-in maintenance prompt (each iteration): continue unfinished work; tend to the branch's PR (review comments, failed CI, merge conflicts); run cleanup passes when idle. Pushes and deletes still go through permission checks.

Custom default prompt `loop.md`:

| Path | Scope |
| :- | :- |
| `.claude/loop.md` | Project (takes precedence) |
| `~/.claude/loop.md` | User |

Edits apply on the next iteration; content beyond 25,000 bytes is truncated. Ignored when you pass a prompt.

Stopping:
- Self-paced loop: `Esc` on an empty prompt while it waits (or `Ctrl+C` when idle). Claude can also stop it by calling `ScheduleWakeup` with `stop: true`.
- Fixed-interval loop: ask Claude to cancel it ("cancel the deploy check loop"); `Esc`/`Ctrl+C` do not stop it.
- In an attached background session, `Ctrl+C` twice on an empty prompt detaches without stopping the loop.

Gotchas: commands not invocable by the model (`/permissions`, `/model`, `/clear`, skills with `disable-model-invocation: true` such as `/verify`, MCP prompts) cannot be run by a scheduled fire. `claude -c` (interactive) skips sessions whose first prompt was `/loop`.

---

## 3. One-time reminders and the cron tools

Natural language creates a one-shot task that deletes itself after firing:

```text
remind me at 3pm to push the release branch
in 45 minutes, check whether the integration tests passed
```

Underlying tools:

| Tool | Purpose |
| :- | :- |
| `CronCreate` | Schedule a task: 5-field cron expression, prompt, recurring or one-shot. |
| `CronList` | List tasks with IDs, schedules, next run times, prompts. |
| `CronDelete` | Cancel by 8-character ID. |
| `ScheduleWakeup` | Used by self-paced loops to schedule (or with `stop: true`, cancel) the next wakeup. |

Limits and behavior:
- Up to 50 scheduled tasks per session.
- The scheduler checks every second; prompts fire **between turns** at low priority, never mid-response.
- Times are in the **local timezone**.
- Recurring tasks expire **30 days** after creation (fire once more, then delete). Before v2.1.330 the limit was 7 days.
- No catch-up: a missed fire runs once when idle, not once per missed interval.
- Tasks fire only while Claude Code is running and idle. Backgrounding the session carries `/loop` tasks over.
- On resume, unexpired recurring tasks and future one-shots are restored; background Bash commands and monitors are not restarted.
- Disable entirely with `CLAUDE_CODE_DISABLE_CRON=1`.
- With feature-flag fetching off, persistent tasks are stored in `.claude/scheduled_tasks.json`.

### Jitter

| Schedule | Actual start |
| :- | :- |
| `*/5 * * * *` (what `/loop 5m` creates) | 4 min 45 s after the previous run (no delay, slightly early to stay within the 5-minute cache) |
| Every 10 min | 0-5 min late |
| Every 30 min | 0-15 min late |
| Hourly or less often | 0-30 min late |
| One-shot at `:00` or `:30` | Up to 90 s early |

Tip: schedule time-sensitive one-shots off the hour/half hour (`3 9 * * *` instead of `0 9 * * *`).

### Cron syntax

`minute hour day-of-month month day-of-week`; supports `*`, values, steps (`*/15`), ranges (`1-5`), lists (`1,15,30`). Sunday is `0` or `7`. Not supported: `L`, `W`, `?`, names (`MON`, `JAN`). If both day fields are constrained, either matching fires (vixie-cron semantics).

| Expression | Meaning |
| :- | :- |
| `*/5 * * * *` | Every 5 minutes |
| `0 * * * *` | Hourly on the hour |
| `0 9 * * 1-5` | Weekdays 9am local |
| `30 14 15 3 *` | March 15, 2:30pm local |

Cost note: a session-scoped task sends the full conversation context each time it fires, even while you are idle.

---

## 4. Cloud scheduled tasks (`/schedule`, formerly routines)

Research preview. A cloud scheduled task is a saved configuration (prompt + one or more repositories + connectors) run on Anthropic cloud infrastructure (or a self-hosted environment). Available on Pro, Max, Ultra, Team, and Enterprise. Managed at `claude.ai/code/routines` or with `/schedule` in the CLI. On Team/Enterprise an Owner must enable scheduled tasks under Organization settings > Capabilities > Remote sessions.

### 4.1 CLI usage

```text
/schedule daily PR review at 9am
/schedule tomorrow at 9am, summarize yesterday's merged PRs
/schedule in 2 weeks, open a cleanup PR that removes the feature flag
/schedule list
/schedule update
/schedule run
/schedule why did my nightly review do nothing this morning?
/schedule add a GitHub trigger to my nightly review for pull requests opened in acme/webapp
```

Claude asks follow-up questions (schedule, repositories, prompt) before saving. If it says you must authenticate, nothing was created. Adding a GitHub trigger from the CLI requires v2.1.225+; API triggers can only be managed on the web.

### 4.2 Triggers

A task can combine several triggers, and none is mandatory.

| Trigger | Notes |
| :- | :- |
| Schedule | Presets (hourly, daily, weekly) in local time, or **Custom** cron. A bare 5-field cron in the web form is **UTC** unless prefixed with `CRON_TZ=`. On-the-hour runs can start minutes late; prefer e.g. `9:07`. One-off runs turn the task off after running. |
| API | Dedicated `/fire` endpoint with a per-task bearer token (shown once; regenerate or delete on the web). Optional `text` body field is delivered wrapped in a `<routine-fire-payload>` block marked untrusted: the saved prompt must explicitly opt in to acting on it. |
| GitHub | Requires the Claude GitHub App on the repo (`/web-setup` does not install it). Events: pull request, release, issue (specific actions or all), with PR filters. Each event starts an independent session. Hourly caps apply; excess events are dropped. |

API trigger example (placeholders):

```bash
curl -X POST https://api.anthropic.com/v1/claude_code/routines/trig_XXXX/fire \
  -H "Authorization: Bearer sk-ant-oat01-xxxxx" \
  -H "anthropic-beta: experimental-cc-routine-2026-04-01" \
  -H "anthropic-version: 2023-06-01" \
  -H "Content-Type: application/json" \
  -d '{"text": "Sentry alert SEN-4521 fired in prod."}'
```

Response: `{"type":"routine_fire","claude_code_session_id":"session_...","claude_code_session_url":"https://claude.ai/code/session_..."}`. The beta header is dated and may change.

### 4.3 Runtime behavior

- Each run starts a cloud session in **auto mode** (classifier approves/blocks actions) when available. Runs still pause for ask-rule matches and after repeated blocks; answer from the run's page.
- Runs use a fresh clone; repository branch permissions and environment network access are configured per task.
- Runs draw subscription usage like interactive sessions; with usage credits enabled, runs may continue on metered overage.

| Hourly limit | Value |
| :- | :- |
| Scheduled runs (incl. one-off) | 100/hour per account (waits) |
| Run now + API fires + re-arming one-offs | 30/hour per task (fails) |
| Run now + re-arming | 100/hour per account |
| API fires | 100/hour per account |

---

## 5. Desktop scheduled tasks

The Desktop app's **Scheduled tasks** page lists both local and cloud tasks. Local tasks run on your machine with file/tool access but only while the app is open and the computer awake. See the official desktop scheduled tasks page and [integrations](./integrations.md#desktop-app).

---

## 6. Remote triggers and notifications

- **API trigger** on a cloud task (section 4.2) is the documented "remote trigger" mechanism for alerting systems and deploy pipelines.
- **Remote Control** (`claude remote-control`, `--rc`, `/remote-control`) lets you drive a local session from claude.ai or the Claude mobile app.
- **Mobile push notifications** (requires Remote Control active): install the Claude mobile app, sign in with the same account, allow notifications, then in `/config` enable **Push when Claude decides** (proactive, e.g. long task finished, or when you ask "notify me when the tests finish") and/or **Push when actions required** (permission prompts and questions). There is no per-event configuration beyond these two toggles.
- **Local notifications**: use the `Notification` hook event to run a command (e.g. a desktop notifier) when Claude needs input ([hooks](./hooks.md)).

Unverified: a dedicated "push notifications" page was not found at `code.claude.com/docs/en/push-notifications` (404); the information above comes from the Remote Control page.

---

## Sources

- https://code.claude.com/docs/en/scheduled-tasks
- https://code.claude.com/docs/en/routines
- https://code.claude.com/docs/en/desktop-scheduled-tasks
- https://code.claude.com/docs/en/remote-control
- https://code.claude.com/docs/en/tools-reference
