# MCP servers in Claude Code

Claude Code is a Model Context Protocol (MCP) client. MCP servers add tools, resources (`@` mentions), prompts (slash commands), skills, elicitation dialogs and push "channels" to a session. Claude Code can also run as an MCP server itself (`claude mcp serve`).

Related: [permissions.md](./permissions.md#mcp) (permission rules for `mcp__*` tools), [settings.md](./settings.md) (MCP settings keys and env vars), [hooks.md](./hooks.md) (`Elicitation`, MCP tool matchers), [../plugins/components.md](../plugins/components.md) (bundling servers in a plugin).

> Source snapshot: official docs at `code.claude.com/docs/en/mcp` and `/managed-mcp` fetched 2026-12-07. Version numbers are quoted from the docs.

## Transports

| Transport | `type` value | Add with | Notes |
| :- | :- | :- | :- |
| Streamable HTTP | `http` (alias `streamable-http`) | `claude mcp add --transport http <name> <url>` | Recommended for remote servers. Supports OAuth and headers |
| Server-Sent Events | `sse` | `claude mcp add --transport sse <name> <url>` | **Deprecated.** Recent versions try HTTP first and fall back to SSE automatically |
| stdio | `stdio` (default when `type` is absent) | `claude mcp add [opts] <name> -- <command> [args...]` | Local process. Receives `CLAUDE_PROJECT_DIR` in its environment |
| WebSocket | `ws` | `claude mcp add-json` or `.mcp.json` only | Header-only auth (`headers`, `headersHelper`); no OAuth, no `--transport ws` |
| SDK in-process | `sdk` | Agent SDK / host apps only | Skipped in `.mcp.json` and `~/.claude.json` |

Gotchas:

- A JSON entry with `url` but no `type` is an error (Claude Code reads it as stdio and skips it with `MCP server "<name>" has a "url" but no "type"`).
- For stdio, everything after `--` is passed to the server untouched. Place at least one other option (for example `--transport stdio`) between `--env KEY=value` and the server name, otherwise the name is parsed as another env pair.
- Server names added via `claude mcp` may contain only letters, digits, `-` and `_`. Reserved names (skipped with a warning): `workspace`, `claude-in-chrome`, `computer-use`, `Claude Preview`, `Claude Browser`. Prompts from a server named `anthropic-skills` are hidden.
- Stdio shutdown: macOS/Linux send `SIGINT`, then `SIGTERM` after 100 ms, then `SIGKILL` after 400 ms more; Windows closes stdin, then kills the process tree after 300 ms.

```bash
# HTTP with a bearer header
claude mcp add --transport http secure-api https://api.example.com/mcp \
  --header "Authorization: Bearer your-token"

# stdio with an environment variable
claude mcp add --env AIRTABLE_API_KEY=YOUR_KEY --transport stdio airtable \
  -- npx -y airtable-mcp-server

# WebSocket via JSON
claude mcp add-json events-server \
  '{"type":"ws","url":"wss://mcp.example.com/socket","headers":{"Authorization":"Bearer YOUR_TOKEN"}}'
```

## Scopes

| Scope | Loads in | Shared | Stored in | Flag |
| :- | :- | :- | :- | :- |
| Local (default) | Current project only | No | `~/.claude.json` under `projects["<path>"].mcpServers` | `--scope local` |
| Project | Current project | Yes, via git | `.mcp.json` at project root | `--scope project` |
| User | All your projects | No | `~/.claude.json` top-level `mcpServers` | `--scope user` |

"Local" MCP scope is unrelated to `.claude/settings.local.json`.

**Precedence** when the same server is defined more than once (whole entry from the winner; no field merging): `managedMcpServers` (v2.1.259+) > local > project > user > plugin-provided > claude.ai connectors (in `claude -p`, SDK and VS Code sessions connectors rank above plugins). Scopes match duplicates by name; plugins and connectors are matched by endpoint (URL case, default port and trailing slash are normalised).

### `.mcp.json` format and approval

```json
{
  "mcpServers": {
    "shared-server": {
      "type": "http",
      "url": "https://example.com/mcp"
    },
    "local-tool": {
      "type": "stdio",
      "command": "/path/to/tool",
      "args": ["--flag"],
      "env": { "CACHE_DIR": "/tmp" }
    }
  }
}
```

Per-server fields seen in the docs: `type`, `url`, `headers`, `headersHelper`, `command`, `args`, `env`, `timeout` (ms per tool call), `alwaysLoad`, `oauth` (`clientId`, `callbackPort`, `authServerMetadataUrl`, `scopes`). This list is assembled from examples across the page; there is no single schema table in the docs.

- Interactive sessions prompt to approve project servers from `.mcp.json`. Reset choices with `claude mcp reset-project-choices`. Settings keys: `enableAllProjectMcpServers`, `enabledMcpjsonServers`, `disabledMcpjsonServers` (rejects a server in every session type).
- A cloned repo cannot approve its own servers: approvals in committed project settings count only after workspace trust. Approvals from user settings, managed settings and `--settings` apply even in untrusted folders.
- `claude -p`, SDK sessions and cloud sessions cannot show the prompt and connect `.mcp.json` servers without asking. Protect with `disabledMcpjsonServers`, `--setting-sources`, or `--strict-mcp-config`.

### Environment variable expansion

Supported in `command`, `args`, `env`, `url` and `headers`:

- `${VAR}`: value of `VAR`.
- `${VAR:-default}`: value of `VAR`, or `default` if unset. An empty string counts as set.

```json
{
  "mcpServers": {
    "api-server": {
      "type": "http",
      "url": "${API_BASE_URL:-https://api.example.com}/mcp",
      "headers": { "Authorization": "Bearer ${API_KEY}" }
    }
  }
}
```

- An unset variable without a default produces a warning and the literal `${VAR}` text is used.
- **Credential variables read as empty** in a remote server's `url`/`headers` (for example `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `AWS_BEARER_TOKEN_BEDROCK`, `HTTPS_PROXY`, `NPM_TOKEN`), even with a default. Copy the value into a variable with your own name instead. `ANTHROPIC_BASE_URL` still expands.
- `CLAUDE_PROJECT_DIR` is set in the stdio server's environment, not in Claude Code's, so referencing it in config needs a default: `${CLAUDE_PROJECT_DIR:-.}`.
- `/mcp`, `claude mcp list` and `claude mcp get` show `${VAR}` references by name, not resolved.

## `claude mcp` CLI

| Command | Purpose |
| :- | :- |
| `claude mcp add [--transport http\|sse\|stdio] [--scope local\|project\|user] [--env K=V] [--header "K: V"] <name> <url>` / `-- <cmd> [args]` | Add a server |
| `claude mcp add ... --client-id <id> [--client-secret] [--callback-port <port>]` | Add with pre-registered OAuth client (secret prompted, or from `MCP_CLIENT_SECRET`) |
| `claude mcp add --web <name> <https-url>` | Add a remote server to your claude.ai account as a connector (v2.1.330+) |
| `claude mcp add-json <name> '<json>' [--scope ...] [--client-secret]` | Add from a JSON object (pass `-` to read stdin, v2.1.327+) |
| `claude mcp add-from-claude-desktop [--scope user]` | Import servers from Claude Desktop (macOS and WSL only); name clashes get `_1` suffixes |
| `claude mcp list` | List servers with health (`✔ Connected`, `! Needs authentication`, `✘ Failed to connect`, `⏸ Pending approval`, `⊘ Disabled for this project`, `✘ Blocked by enterprise managed policy`) |
| `claude mcp get <name>` | Details for one server (plugin stdio/ws values are redacted) |
| `claude mcp remove <name>` | Remove a server (also deletes stored OAuth tokens locally, without revoking them) |
| `claude mcp login <name> [--no-browser]` | Run OAuth from the shell (prints the URL when no browser is available) |
| `claude mcp logout <name>` | Clear stored credentials (revokes where supported) |
| `claude mcp reset-project-choices` | Reset `.mcp.json` approvals |
| `claude mcp serve` | Run Claude Code as a stdio MCP server |

In-session: `/mcp` shows status, tool counts, authentication, enable/disable toggles (stored per project in `~/.claude.json` as `disabledMcpServers` / `enabledMcpServers`), reconnect and "Clear authentication".

Relevant launch flags: `--mcp-config <files-or-json...>`, `--strict-mcp-config` (ignore all other MCP configuration), `--permission-prompt-tool mcp__<server>__<tool>`.

## Authentication

- **OAuth 2.0** for remote HTTP/SSE servers. A `401`/`403` marks the server as needing authentication; run `/mcp` and sign in from the server menu, or `claude mcp login <name>`. Tokens are stored securely and refreshed automatically. A startup notice lists servers needing sign-in. `claude -p` cannot run OAuth: sign in interactively first.
- **Fixed callback port**: `--callback-port 8080` (redirect URI `http://localhost:PORT/callback`) or `MCP_OAUTH_CALLBACK_PORT`.
- **Pre-configured client** (no dynamic client registration): `--client-id`, `--client-secret` (masked prompt, stored in keychain or credentials file, set only at add time), or `"oauth": {"clientId": "...", "callbackPort": 8080}` with `add-json`.
- **Metadata override**: `"oauth": {"authServerMetadataUrl": "https://auth.example.com/.well-known/openid-configuration"}` (HTTPS only).
- **Scope pinning**: `"oauth": {"scopes": "channels:read chat:write"}` (space-separated; wins over discovery; `offline_access` is appended when advertised).
- **Static headers**: `--header` / `headers`. If `Authorization` is configured, Claude Code never falls back to OAuth.
- **Dynamic headers**: `headersHelper` command printing a JSON object of string headers to stdout, 10 s timeout, re-run on every connection and on 401/403 retries; overrides static headers of the same name. Environment provided: `CLAUDE_CODE_MCP_SERVER_NAME`, `CLAUDE_CODE_MCP_SERVER_URL`, `CLAUDE_PLUGIN_ROOT` (plugin servers). Project/local helpers run only after workspace trust; repo- or plugin-supplied helpers run without your credential env vars.

```json
{
  "mcpServers": {
    "internal-api": {
      "type": "http",
      "url": "https://mcp.internal.example.com",
      "headersHelper": "/opt/bin/get-mcp-auth-headers.sh"
    }
  }
}
```

## claude.ai connectors

When signed in with a claude.ai subscription, connectors added at claude.ai (`claude.ai/customize/connectors`) appear automatically in `/mcp`, with tool names `mcp__claude_ai_<server>__<tool>`. They are not loaded when `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `apiKeyHelper`, a third-party provider, an Anthropic profile, or `CLAUDE_CODE_OAUTH_TOKEN` is active. Disable with `"disableClaudeAiConnectors": true` (any-source-true) or `ENABLE_CLAUDEAI_MCP_SERVERS=false`. Block individual connectors with `deniedMcpServers` entries such as `{"serverName": "claude.ai Slack"}`. A locally added server with the same URL hides the connector.

## Tool naming

| Source | Tool name |
| :- | :- |
| Configured server | `mcp__<server>__<tool>` |
| Plugin server | `mcp__plugin_<plugin>_<server>__<tool>` (server registers as `plugin:<plugin>:<server>`) |
| claude.ai connector | `mcp__claude_ai_<server>__<tool>` |

Characters outside `A-Z a-z 0-9 _ -` become `_`. Full names over 128 characters are left out of the tool list. Use these names in permission rules, a skill's `allowed-tools`, a subagent's `tools`, and hook matchers.

## Tool search, timeouts and output limits

- **Tool search** (default on supported models): only tool names and server instructions load at start; definitions are discovered on demand. `ENABLE_TOOL_SEARCH` = unset/`true` (deferred), `auto` (load upfront under 10% of context), `auto:N`, `false` (load all upfront). Per server: `"alwaysLoad": true` (always loaded; startup waits up to 5 s) or `false` (force deferral). Denying `ToolSearch` loads tools upfront.
- **Timeouts**: per-server `timeout` (ms, values < 1000 ignored) or `MCP_TOOL_TIMEOUT` (default about 28 hours); idle timeout `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT` (default 5 minutes for remote servers; `0` disables); startup `MCP_TIMEOUT` (default 30 s); `MCP_CONNECT_TIMEOUT_MS` (5 s).
- **Auto-backgrounding**: main-conversation calls still running after 2 minutes move to `/tasks` (`CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS`, `0` disables). Not applied to subagents, IDE servers, or non-interactive runs (unless `CLAUDE_AUTO_BACKGROUND_TASKS=1`).
- **Output limits**: warning above 10,000 tokens; `MAX_MCP_OUTPUT_TOKENS` default 25,000; text results over 50,000 characters are saved to a file and replaced by a path reference; error text over ~11,000 characters is trimmed to first/last 5,000; HTTP/SSE responses and WebSocket messages over 16 MiB fail. Server authors can raise the per-tool threshold with `_meta["anthropic/maxResultSizeChars"]`.
- Images (PNG, JPEG, GIF, WebP) are shown inline and saved to the session directory (v2.1.283+).

## Server-author metadata honoured by Claude Code

| Field in `tools/list` | Effect |
| :- | :- |
| `_meta["anthropic/maxResultSizeChars"]` | Raise the persist-to-disk threshold for that tool's text output |
| `_meta["anthropic/requiresUserInteraction"]: true` | Prompt on every call, in every permission mode; denied in `dontAsk` |
| `annotations.idempotentHint` / `readOnlyHint` | Safe to retry after a dropped connection; read-only tools may run in parallel |
| `_meta.ui.visibility` containing `model` | Tool is exposed to Claude (otherwise UI-only) |

Root-level `anyOf`/`oneOf`/`allOf` input schemas are flattened. Tools with invalid schemas (property names must be 1-64 chars of `[A-Za-z0-9_.-]`; valid JSON Schema 2020-12) are excluded.

## Resources (`@` mentions)

Type `@` to list resources from connected servers alongside files. Reference one as `@server:protocol://resource/path`, for example `@github:issue://123` or `@docs:file://api/authentication`. Referenced resources are fetched and attached; Claude also gets tools to list and read resources. In `claude -p`, resource mentions stay plain text. MCP Apps UI resources (`ui://`, `text/html;profile=mcp-app`) are not listed.

## Prompts as slash commands

Server prompts appear in the `/` menu as `/servername:promptname (MCP)` and can be run as `/mcp__<server>__<prompt> [args...]` (arguments space-separated). Results are injected into the conversation.

## Elicitation

Servers can ask for input mid-task in **form** mode (dialog with fields) or **URL** mode (open a link). Auto-respond with the `Elicitation` hook ([hooks.md](./hooks.md)).

## Other capabilities (summary)

- **Dynamic tool updates** via `list_changed` notifications; automatic reconnection for dropped remote servers.
- **Channels**: a server can push messages into a running session (see the channels docs).
- **MCP tasks**: servers implementing the MCP tasks extension can run long jobs server-side.
- **Skills over MCP**: servers can provide skills (requires feature-flag fetching; organisations control with `disableDirectMcpSkills`).
- **Client runtimes**: v1 (TypeScript SDK 1.x) and v2 (SDK 2.0, protocol revision 2026-07-28); pin with `MCP_SDK_GENERATION`.
- **Discovery cache** for remote servers: `MCP_DISCOVERY_CACHE`.

## Plugin-provided MCP servers

Plugins declare servers in `.mcp.json` at the plugin root or inline under `mcpServers` in `plugin.json`. They start automatically when the plugin is enabled, cannot be added/removed with `claude mcp` (only toggled off in `/mcp`), and support all transports.

```json
{
  "mcpServers": {
    "database-tools": {
      "command": "${CLAUDE_PLUGIN_ROOT}/servers/db-server",
      "args": ["--config", "${CLAUDE_PLUGIN_ROOT}/config.json"],
      "env": { "DB_URL": "${DB_URL}" }
    }
  }
}
```

Placeholders: `${CLAUDE_PLUGIN_ROOT}` (install dir), `${CLAUDE_PLUGIN_DATA}` (persistent data dir), `${CLAUDE_PROJECT_DIR}`. Substituted in `command`/`args`/`env` (stdio) and `url`/`headers`/`headersHelper` (remote). See [../plugins/components.md](../plugins/components.md).

## Claude Code as an MCP server

```bash
claude mcp serve
```

Exposes Claude Code's tools over stdio. Example Claude Desktop config (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "claude-code": {
      "type": "stdio",
      "command": "claude",
      "args": ["mcp", "serve"],
      "env": {}
    }
  }
}
```

Use the full path from `which claude` if `claude` is not on the client's `PATH` (otherwise `spawn claude ENOENT`). The client is responsible for confirming individual tool calls. Background Bash results include a `backgroundOutputPath` (v2.1.295+).

## Managed MCP

| Pattern | Configure |
| :- | :- |
| Disable MCP | `managed-mcp.json` with an empty server map |
| Fixed deployment (exclusive) | `managed-mcp.json` listing servers; user, project, plugin and `--mcp-config` servers stop loading |
| Provided servers (additive) | `managedMcpServers` in managed settings (remote `http`/`sse` with `https://` URL) |
| Approved catalog | `allowedMcpServers` + `allowManagedMcpServersOnly: true` |
| Soft allowlist | `allowedMcpServers` alone (merges with user allowlists) |
| Denylist | `deniedMcpServers` (merges from every scope) |

`managed-mcp.json` locations: macOS `/Library/Application Support/ClaudeCode/managed-mcp.json`, Linux/WSL `/etc/claude-code/managed-mcp.json`, Windows `C:\Program Files\ClaudeCode\managed-mcp.json`. It uses the `.mcp.json` format and cannot be delivered through server-managed settings.

Allow/deny entries have exactly one key: `serverUrl` (wildcards allowed), `serverCommand` (exact command and args), or `serverName` (exact label; **not a security control**, since users choose names). Unset `allowedMcpServers` blocks nothing; `[]` allows nothing. Related keys: `allowAllClaudeAiMcps`, `allowClaudeInChromeWithManagedMcp`, `disableDirectMcpSkills`.

## Environment variables (MCP-specific)

`MCP_TIMEOUT`, `MCP_TOOL_TIMEOUT`, `MCP_CONNECT_TIMEOUT_MS`, `MCP_CONNECTION_NONBLOCKING`, `MCP_SERVER_CONNECTION_BATCH_SIZE` (stdio, default 3), `MCP_REMOTE_SERVER_CONNECTION_BATCH_SIZE` (default 20), `MAX_MCP_OUTPUT_TOKENS`, `ENABLE_TOOL_SEARCH`, `ENABLE_CLAUDEAI_MCP_SERVERS`, `MCP_CLIENT_SECRET`, `MCP_OAUTH_CALLBACK_PORT`, `MCP_DISCOVERY_CACHE*`, `MCP_SDK_GENERATION`, `MCP_PROTOCOL_NEGOTIATION`, `CLAUDE_CODE_MCP_ALLOWLIST_ENV` (spawn stdio servers with a minimal environment), `CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS`, `CLAUDE_CODE_MCP_STARTUP_WAIT_MS`, `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT`. Descriptions: [settings.md](./settings.md#environment-variables-reference).

## Security

Verify you trust each server before connecting it: servers that fetch external content expose you to prompt injection. Prefer `serverUrl`/`serverCommand` over `serverName` in policies. Use `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` or `CLAUDE_CODE_MCP_ALLOWLIST_ENV=1` to keep secrets out of stdio server environments. Local MCP servers are not covered by the Bash sandbox.

## Sources

- Connect Claude Code to tools via MCP: <https://code.claude.com/docs/en/mcp.md> (formerly <https://docs.claude.com/en/docs/claude-code/mcp>)
- Control MCP server access for your organization: <https://code.claude.com/docs/en/managed-mcp.md>
- CLI reference: <https://code.claude.com/docs/en/cli-reference.md>
- Environment variables: <https://code.claude.com/docs/en/env-vars.md>
- All settings (MCP keys): <https://code.claude.com/docs/en/settings-reference.md>
