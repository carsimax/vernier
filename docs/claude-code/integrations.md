# Integrations

Claude Code runs on many surfaces (terminal, IDEs, desktop app, web/mobile), inside CI (GitHub Actions, GitLab CI/CD), in containers, against third-party model providers (Amazon Bedrock, Google Cloud's Agent Platform / Vertex AI, Microsoft Foundry) or LLM gateways, and exports telemetry via OpenTelemetry. This page summarizes each integration. Snapshot of the official docs fetched 2026-12-07.

Related: [CLI reference](./cli-reference.md), [headless and SDK](./headless-and-sdk.md), [scheduling](./scheduling.md), [worktrees and parallelism](./worktrees-and-parallelism.md), [MCP](./mcp.md), [settings](./settings.md), [permissions](./permissions.md).

Naming note: the current docs call Google Vertex AI "Google Cloud's Agent Platform"; the URL and env vars still use `vertex`.

---

## Surface overview

| Surface | Runs where | Entry point |
| :- | :- | :- |
| Terminal CLI | Your machine | `claude` |
| VS Code (and forks such as Cursor) | Your machine | Extension `anthropic.claude-code` |
| JetBrains IDEs | Your machine | JetBrains Marketplace plugin + CLI |
| Desktop app (Code tab) | Your machine, SSH, or cloud | Claude Desktop |
| Web / mobile (cloud sessions) | Anthropic-managed VM (or self-hosted environment) | `claude.ai/code`, Claude app, `claude --cloud` |
| Remote Control | Your machine, steered from claude.ai / app | `claude remote-control`, `--rc` |
| Chrome | Your browser, driven from CLI/VS Code | `claude --chrome`, `/chrome` |
| GitHub Actions / GitLab CI | CI runners | `anthropics/claude-code-action@v1`, `.gitlab-ci.yml` job |
| Slack | Retired; replaced by Claude Tag | see below |

---

## VS Code

The VS Code extension is a native graphical panel and the recommended way to use Claude Code in VS Code.

- Requirements: VS Code 1.94.0+; any paid Claude plan or a Console account.
- Install: `vscode:extension/anthropic.claude-code`, search "Claude Code" in Extensions, or Open VSX for forks (Cursor, Kiro, etc.).
- The extension **bundles its own CLI** for the panel; it does not put `claude` on `PATH`. Install the standalone CLI to use `claude` in the integrated terminal. The extension version equals the bundled Claude Code version.
- Extension and CLI share conversation history: `claude --resume` in the terminal can pick up an extension conversation.

Key shortcuts:

| Command | Shortcut |
| :- | :- |
| Focus input (toggle editor/Claude) | `Cmd+Esc` (Mac) / `Alt+Y` (Windows) / `Ctrl+Esc` (Linux) |
| Open in new tab | `Cmd+Shift+Esc` / `Shift+Alt+Y` / `Ctrl+Shift+Esc` |
| Insert @-mention of file + selection | `Option+K` / `Alt+K` |
| New session | `Cmd+N` / `Ctrl+N` (needs `enableNewConversationShortcut: true`) |
| Toggle focus view | `Ctrl+Option+F` / `Ctrl+Alt+F` |

Other features: inline diffs with per-change accept/reject, plan review, plugin manager, Chrome automation, Jupyter cells, "Run in background" for long commands/subagents, `/tasks` agent map.

Extension vs CLI: commands/skills are a subset in the extension; the `!` bash shortcut is CLI-only; checkpoints and MCP (`/mcp`) work in both.

**Built-in IDE MCP server**: when the extension is active it runs a hidden local MCP server named `ide` that the CLI connects to automatically. It opens diffs in the native viewer, shares the current selection and active file path as context, and executes Jupyter cells. Gotchas: `PreToolUse` hooks that allowlist MCP tools must account for `ide`; use a `Read` deny rule to keep sensitive files (e.g. `.env`) out of selection context.

Connecting the CLI: in the integrated terminal it connects automatically (if the extension is installed); from an external terminal run `/ide` (also installs the extension unless `autoInstallIdeExtension` is off). `claude --ide` auto-connects on startup.

---

## JetBrains IDEs

Plugin for IntelliJ IDEA, PyCharm, Android Studio, WebStorm, PhpStorm, GoLand, and more.

- The plugin **does not bundle the CLI**: install the CLI first, then the "Claude Code" plugin from the JetBrains Marketplace, and restart the IDE. If `claude` is not on `PATH`, set it in the plugin's "Claude command" setting.
- Features: quick launch (`Cmd+Esc` / `Ctrl+Esc`), diffs in the IDE diff viewer (toggle "Diff tool" in `/config`), selection/tab context sharing, file references (`Cmd+Option+K` / `Alt+Ctrl+K`, e.g. `@src/auth.ts#L1-99`), diagnostics via the `getDiagnostics` tool.
- External terminal: run `claude`, then `/ide` (expect `Connected to IntelliJ IDEA.`). Start from the project root so file access matches the IDE.

---

## Desktop app

In the Claude Desktop app, Claude Code is the **Code** tab (alongside Chat and Cowork).

- Each session chooses environment (Local, SSH, Cloud, saved environments), project folder, permission mode, and model.
- Parallel sessions (`+ New`, `Cmd/Ctrl+N`), split view, each session optionally in its own git worktree; diff review, app preview, PR monitoring, integrated terminal and file editor, side questions, background tasks, notifications.
- Computer use (macOS and Windows; not Linux beta), iOS Simulator pane, Dispatch sessions from your phone.
- Connectors UI for MCP, plugin manager UI, file attachments (images, PDFs).
- Local and cloud **scheduled tasks** ([scheduling](./scheduling.md#5-desktop-scheduled-tasks)).

CLI handoff: `/desktop` (moves the current session and exits), `claude --desktop [--continue | --resume <id>]` (v2.1.285+). Not available with API-key auth or on Bedrock/Vertex/Foundry; on Linux not in Docker/SSH/background sessions. Inside Desktop, `/resume` picks up a CLI session.

Not available in Desktop: `dontAsk` mode, agent teams, Code Mode, `--print`/SDK scripting, inline completions, terminal-dialog commands (e.g. `/permissions` replies "isn't available in this environment"). Third-party providers require gateway configuration. CLI and Desktop share `CLAUDE.md` and auto memory.

---

## Claude Code on the web

Cloud sessions run Claude Code in an isolated Anthropic-managed VM (or your self-hosted environment). They keep running after you close your laptop and count toward plan usage (no separate VM charge). Available on Pro, Max, Ultra, Team, and eligible Enterprise seats.

Start from: `claude.ai/code`, the Claude mobile app's Code tab, the Desktop app (Cloud environment), the terminal, or cloud scheduled tasks.

| Action | How |
| :- | :- |
| New cloud session from terminal | `claude --cloud "Fix the authentication bug in src/auth/login.ts"` (clones your GitHub remote at the current branch; push local commits first) |
| Send a follow-up to a cloud session | `claude -p --cloud <session_id\|url> "message"` |
| Pull a cloud session to the terminal | `claude --teleport` or `/teleport` |
| Connect GitHub for cloud sessions | `/web-setup` (does not install the GitHub App) |
| Default cloud environment | `/remote-env` |
| Auto-fix a PR | `/autofix-pr` on the PR branch, the Changes card's Auto-fix toggle, or ask in a session |

Handoff is one-way from the CLI: you can pull cloud sessions locally, but not push an existing terminal session to the cloud (the Desktop app has "Continue in cloud").

Cloud environments control network access (Default environment: Limited access), environment variables, and setup scripts. Credentials and network secrets stay outside the sandbox behind a proxy.

Auto-fix (requires the Claude GitHub App): Claude reacts to CI failures and review comments, pushes clear fixes, asks on ambiguous ones, and may reply to review threads **under your GitHub account** (labeled as Claude Code). Gotcha: replies can trigger comment-driven automation such as Atlantis or `issue_comment` workflows. Merge conflicts from base branch moves are not detected automatically.

`--cloud` (create cloud sessions) is unrelated to `--remote-control` (steer a local session remotely).

---

## Slack

The earlier "Claude Code in Slack" is **retired**. In a workspace not connected to Claude Tag, `@Claude` replies that the workspace is not set up.

- Team and Enterprise: use **Claude Tag** (set up by admins; migration guide on claude.com docs).
- Pro, Max, Ultra: Claude Tag is not available; use Projects or cloud sessions.
- `/install-slack-app` still exists in the command list (opens the Slack app OAuth flow); its relationship to Claude Tag is not described on the Slack page (unverified).

---

## Chrome extension

`claude --chrome` (or enable by default; `/chrome` for status, permissions, reconnect, browser choice) connects to the **Claude in Chrome** extension (v1.0.36+). Works with Chrome, Edge, and other Chromium browsers (Brave, Arc, Vivaldi, Opera); not supported in WSL.

- Claude opens tabs in a visible window, grouped per session, and shares your logged-in state; it pauses at logins/CAPTCHAs.
- Uses: live debugging with console logs and DOM, design verification, web app testing, authenticated apps without API connectors, data extraction, form automation, file uploads, GIF recording, screenshots.
- Site-level permission prompts ("Claude in Chrome wants to ..."), with an option to allow all actions on a site for the session.
- `--no-chrome` disables it for a session.

---

## GitHub Actions

`anthropics/claude-code-action@v1` runs Claude Code in GitHub workflows.

Setup: run `/install-github-app` in `claude` inside the repo (github.com only; requires `gh auth login`); it installs the Claude GitHub App and opens a PR with the workflow. Manual setup: install the app, add `ANTHROPIC_API_KEY` (or `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token`) as a secret, add a workflow.

Modes (auto-detected):
- **Interactive**: no `prompt` input; responds to the trigger phrase (`@claude` by default) in issue/PR comments, reviews, or new issue title/body.
- **Automation**: `prompt` given; runs immediately; results go to the workflow log by default.

Safety checks: on issue/PR events the actor needs write access (`allowed_non_write_users` + your own `github_token` to relax); bots are rejected unless listed in `allowed_bots`.

```yaml
name: Claude Code
on:
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]
jobs:
  claude:
    if: contains(github.event.comment.body, '@claude')
    runs-on: ubuntu-latest
    permissions:
      contents: write
      pull-requests: write
      issues: write
      id-token: write
      actions: read
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 1
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
```

Scheduled automation with CLI args:

```yaml
on:
  schedule:
    - cron: "0 9 * * *"
jobs:
  report:
    runs-on: ubuntu-latest
    permissions: { contents: read, issues: read, id-token: write }
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Generate a summary of yesterday's commits and open issues"
          claude_args: |
            --model claude-opus-5-5
            --allowedTools "mcp__github__list_commits,mcp__github__list_issues"
```

Plugins in CI: `plugin_marketplaces: "https://github.com/anthropics/claude-plugins-official.git"` and `plugins: "code-review@claude-plugins-official"`, with `prompt: "/code-review:code-review --comment ..."`.

| Input | Purpose |
| :- | :- |
| `prompt` | Instructions or a skill invocation; omit for interactive mode |
| `claude_args` | Any CLI flags (`--max-turns`, `--model`, `--mcp-config`, `--allowedTools`, `--debug`, ...) |
| `anthropic_api_key` / `claude_code_oauth_token` | Auth for the Claude API / subscription |
| `github_token` | Defaults to the Claude GitHub App identity |
| `plugin_marketplaces`, `plugins` | Install plugins before running |
| `settings` | Settings JSON string or file path |
| `trigger_phrase` | Default `@claude` |
| `use_bedrock`, `use_vertex`, `use_foundry` | Route through a cloud provider via OIDC (no static keys) |

Upgrading from `@beta`: switch to `@v1`, drop `mode`, rename `direct_prompt` to `prompt`, move `max_turns`/`model` into `claude_args`, convert `custom_instructions` to `--append-system-prompt`.

Costs: Actions minutes plus API tokens. Cap with `--max-turns`, workflow timeouts, concurrency controls, concise `CLAUDE.md`. Never commit keys; use secrets.

---

## GitLab CI/CD

Beta, **maintained by GitLab**. Built on the CLI / Agent SDK running `claude -p` in a job.

```yaml
stages: [ai]

claude:
  stage: ai
  image: node:24-alpine3.21
  rules:
    - if: '$CI_PIPELINE_SOURCE == "web"'
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
  variables:
    GIT_STRATEGY: fetch
  before_script:
    - apk update
    - apk add --no-cache git curl bash
    - curl -fsSL https://claude.ai/install.sh | bash
    - export PATH="$HOME/.local/bin:$PATH"
  script:
    - /bin/gitlab-mcp-server || true
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Review this MR and implement the requested changes'}"
      --permission-mode acceptEdits
      --allowedTools "Bash Read Edit Write mcp__gitlab"
      --debug
```

Add `ANTHROPIC_API_KEY` as a masked CI/CD variable. `AI_FLOW_INPUT`, `AI_FLOW_CONTEXT`, `AI_FLOW_EVENT` carry context for web/API-triggered runs. Bedrock (OIDC) and Agent Platform (Workload Identity Federation) job examples are on the official page.

---

## Devcontainers

Install via the Dev Container Feature:

```json
{
  "image": "mcr.microsoft.com/devcontainers/base:ubuntu",
  "features": {
    "ghcr.io/anthropics/devcontainer-features/claude-code:1.0": {}
  }
}
```

- The `:1.0` tag pins the install script, not Claude Code; Claude Code installs latest and auto-updates (pin/disable via managed settings).
- The feature installs Node.js if needed and adds the VS Code extension in VS Code/Codespaces.
- Rebuild, run `claude`, sign in. For cloud providers, pass credentials via `containerEnv`, Codespaces secrets, or workload identity; do not mount host credential files.
- Topics on the official page: persisting auth across rebuilds (volumes), enforcing organization policy, restricting egress.
- `--dangerously-skip-permissions` is reasonable inside a non-root container (the CLI rejects it as root), but Claude can still modify the bind-mounted workspace and reach whatever the network policy allows. Auto mode is the safer alternative.
- Reference container: `anthropics/claude-code/.devcontainer` (`devcontainer.json`, `Dockerfile`, `init-firewall.sh` egress firewall).

---

## Cloud providers

| Provider | Enable | Key variables |
| :- | :- | :- |
| Amazon Bedrock | `CLAUDE_CODE_USE_BEDROCK=1` | `AWS_REGION` (falls back to `AWS_DEFAULT_REGION`, profile region, `us-east-1`), `AWS_PROFILE`, `AWS_BEARER_TOKEN_BEDROCK` (Bedrock API key), `ANTHROPIC_BEDROCK_BASE_URL`, `ANTHROPIC_SMALL_FAST_MODEL_AWS_REGION`; Mantle endpoint via `CLAUDE_CODE_USE_MANTLE=1` |
| Google Cloud's Agent Platform (Vertex AI) | `CLAUDE_CODE_USE_VERTEX=1` | `CLOUD_ML_REGION` (e.g. `global`; fallback `us-east5`), `ANTHROPIC_VERTEX_PROJECT_ID`, `ANTHROPIC_VERTEX_BASE_URL`, per-model `VERTEX_REGION_CLAUDE_*` |
| Microsoft Foundry | `CLAUDE_CODE_USE_FOUNDRY=1` | `ANTHROPIC_FOUNDRY_RESOURCE` (resource name only, not a URL) or `ANTHROPIC_FOUNDRY_BASE_URL`; auth via `ANTHROPIC_FOUNDRY_API_KEY`, Entra ID, or `ANTHROPIC_FOUNDRY_AUTH_TOKEN` |

Common points:
- Interactive setup helpers: `/setup-bedrock`, `/setup-vertex`.
- Pin model versions with `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_HAIKU_MODEL` (aliases may resolve to older models on these providers).
- `/logout` is unavailable (cloud credentials are used). WebSearch is not available on Bedrock.
- Some features are unavailable or version-gated without feature-flag fetching (e.g. `claude import`, `/desktop`).
- Bedrock prerequisites include submitting use-case details and IAM permissions; Vertex requires enabling the API and model access; Foundry requires provisioning a resource and Azure RBAC.

---

## LLM gateways

A gateway centralizes credentials, usage attribution, budgets/rate limits, audit logs, and provider switching. Any gateway exposing a supported API format works (Anthropic does not endorse third-party gateways). Anthropic also ships a self-hosted **Claude apps gateway** (`claude gateway --config gateway.yaml`) with SSO and OTLP telemetry.

Developer connection:

```bash
export ANTHROPIC_BASE_URL=https://gateway.example.com
export ANTHROPIC_AUTH_TOKEN=sk-gateway-key   # bearer / Authorization header
# or ANTHROPIC_API_KEY for x-api-key gateways, or apiKeyHelper for rotating credentials
```

- `ANTHROPIC_BASE_URL` alone (without a gateway credential) does not replace the claude.ai subscription credential.
- While a gateway credential or `apiKeyHelper` is active, requests carry it instead of the subscription.
- Admin rollout: deploy gateway, issue per-developer credentials, distribute config via managed settings; set `allowedProviders: ["customEndpoint"]` to force the gateway.
- Gateways must forward newer Claude Code capabilities (headers, betas), or the corresponding features break. Unrecognized model IDs may need `CLAUDE_CODE_MAX_CONTEXT_TOKENS` for correct compaction.

---

## OpenTelemetry and monitoring

```bash
export CLAUDE_CODE_ENABLE_TELEMETRY=1
export OTEL_METRICS_EXPORTER=otlp        # otlp, prometheus, console, none
export OTEL_LOGS_EXPORTER=otlp           # otlp, console, none
export OTEL_EXPORTER_OTLP_PROTOCOL=grpc
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317
export OTEL_EXPORTER_OTLP_HEADERS="Authorization=Bearer your-token"
export OTEL_METRIC_EXPORT_INTERVAL=10000 # default 60000 ms (debug only)
claude
```

Verify with the `claude_code.session.count` metric; debug exporter errors via `claude --debug-file <path>` (`[3P telemetry]` lines).

Metrics:

| Metric | Unit |
| :- | :- |
| `claude_code.session.count` | |
| `claude_code.lines_of_code.count` | |
| `claude_code.pull_request.count` | |
| `claude_code.commit.count` | |
| `claude_code.cost.usage` | USD |
| `claude_code.token.usage` | tokens |
| `claude_code.code_edit_tool.decision` | |
| `claude_code.active_time.total` | s |

Events (logs) include: user prompt, assistant response, tool result, API request/error/refusal, API request/response bodies (opt-in), tool decision, safety, permission mode changed, auth, MCP server connection, plugin installed/loaded, skill activated, at mention, hook execution, compaction, subagent completed, managed settings resolved.

Privacy toggles (all off by default): `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_ASSISTANT_RESPONSES`, `OTEL_LOG_TOOL_DETAILS`, `OTEL_LOG_TOOL_CONTENT`, `OTEL_LOG_RAW_API_BODIES`, `OTEL_RESOURCE_INCLUDE_HOST`.

Traces (beta): `CLAUDE_CODE_ENABLE_TELEMETRY=1` + `CLAUDE_CODE_ENHANCED_TELEMETRY_BETA=1` + `OTEL_TRACES_EXPORTER`.

Administrators can set these in managed settings (which can lock the OTLP destination), use dynamic headers via a helper script, mTLS, and multi-team attributes. Cloud sessions and Claude Tag can also export telemetry. For cost tracking without OTel see [interactive features: cost](./interactive-features.md#10-cost-and-usage-tracking) and the official analytics dashboard.

---

## Sources

- https://code.claude.com/docs/en/overview
- https://code.claude.com/docs/en/vs-code
- https://code.claude.com/docs/en/jetbrains
- https://code.claude.com/docs/en/desktop
- https://code.claude.com/docs/en/claude-code-on-the-web
- https://code.claude.com/docs/en/slack
- https://code.claude.com/docs/en/chrome
- https://code.claude.com/docs/en/github-actions
- https://code.claude.com/docs/en/gitlab-ci-cd
- https://code.claude.com/docs/en/devcontainer
- https://code.claude.com/docs/en/amazon-bedrock
- https://code.claude.com/docs/en/google-vertex-ai
- https://code.claude.com/docs/en/microsoft-foundry
- https://code.claude.com/docs/en/llm-gateway
- https://code.claude.com/docs/en/llm-gateway-connect
- https://code.claude.com/docs/en/monitoring-usage
