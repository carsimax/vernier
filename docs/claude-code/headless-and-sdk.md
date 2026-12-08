# Headless mode and the Claude Agent SDK

Claude Code can run without the interactive UI in two ways: the CLI in **print mode** (`claude -p`), and the **Claude Agent SDK** (TypeScript and Python libraries that run the Claude Code binary as a subprocess). Both share the same agent loop, tools, permissions, hooks, subagents, MCP, sessions, and settings. Snapshot of the official docs fetched 2026-12-07.

Related: [CLI reference](./cli-reference.md), [hooks](./hooks.md), [subagents](./subagents.md), [permissions](./permissions.md), [MCP](./mcp.md), [plugins](../plugins/README.md), [integrations](./integrations.md) (GitHub Actions, GitLab CI).

---

## 1. Which tool to use

| You want to | Use |
| :- | :- |
| Script Claude from shell, CI, or any language | `claude -p` with `--output-format json` / `stream-json` |
| Embed Claude Code's agent in a Python/TypeScript app you operate | Agent SDK |
| Call the Claude API directly and write your own tool loop | Client SDK (Anthropic API) |
| Have Anthropic host the agent loop and sandbox | Managed Agents (Claude API) |

---

## 2. Headless mode (`claude -p`)

### 2.1 Basics

```bash
claude -p "What does the auth module do?"
cat build-error.txt | claude -p 'concisely explain the root cause' > output.txt
```

- Exit code `0` on success, non-zero on failure (script-friendly).
- Piped stdin is capped at **10 MB**; write larger content to a file and reference it.
- `--bg` and `--cloud <task>` are rejected with `-p`.
- Print mode supports user-invoked skills/custom commands (start the prompt with `/skill-name`); terminal-only built-ins like `/login` are unavailable. `/model`, `/effort`, `/fast`, `/color`, `/rename` accept a value argument; `/config key=value` changes settings.

### 2.2 Bare mode (recommended for scripts)

`--bare` skips auto-discovery of hooks, skills, commands, subagents, MCP servers, auto memory, and CLAUDE.md. It sets `CLAUDE_CODE_SIMPLE`. Official note: `--bare` "will become the default for `-p` in a future release".

```bash
ANTHROPIC_API_KEY=... claude --bare -p "Summarize README.md" --allowedTools "Read"
```

- Bare mode never reads OAuth credentials or the keychain: use `ANTHROPIC_API_KEY`, an `apiKeyHelper` in `--settings`, or third-party provider env vars.
- Only Bash, file read and file edit tools are available by default. Load extras explicitly: `--append-system-prompt[-file]`, `--settings`, `--mcp-config`, `--agents`, `--plugin-dir`/`--plugin-url`.
- Hooks do not run in bare mode, even when passed via `--settings` or a plugin.
- No background commands or background subagents; no system reminders.

Security gotcha: **without** `--bare`, `claude -p` runs the project's `.claude/settings.json` hooks and connects its `.mcp.json` servers even in an untrusted folder, with no trust dialog.

### 2.3 Output formats

| `--output-format` | Content |
| :- | :- |
| `text` (default) | Plain text. |
| `json` | Single JSON object: `result`, `session_id`, usage, `total_cost_usd`, per-model cost, and `structured_output` when `--json-schema` is used. |
| `stream-json` | Newline-delimited JSON events (requires `--verbose`). |

```bash
# Text result
claude -p "Summarize this project" --output-format json | jq -r '.result'

# Structured output validated against a schema
claude -p "Extract the main function names from auth.py" \
  --output-format json \
  --json-schema '{"type":"object","properties":{"functions":{"type":"array","items":{"type":"string"}}},"required":["functions"]}' \
  | jq '.structured_output'

# Token streaming
claude -p "Write a poem" --output-format stream-json --verbose --include-partial-messages | \
  jq -rj 'select(.type == "stream_event" and .event.delta.type? == "text_delta") | .event.delta.text'
```

Gotchas:
- If Claude declines or fails, `structured_output` is absent: check before use. An invalid schema exits with `Error: --json-schema is not a valid JSON Schema`; `format` keywords are annotations only.
- In `stream-json`, locate `result` messages by `type`; a task notification can follow a result and start another turn.
- Other stream flags: `--include-hook-events`, `--forward-subagent-text`, `--replay-user-messages`, `--prompt-suggestions`, `--input-format stream-json` (multi-turn input over stdin).
- Denials appear as `permission_denied` system messages and in the result's `permission_denials`.

### 2.4 Permissions in unattended runs

```bash
# Allow specific tools (permission rule syntax; note the space before *)
claude -p "Look at my staged changes and create an appropriate commit" \
  --allowedTools "Bash(git diff *),Bash(git log *),Bash(git status *),Bash(git commit *)"

# Baseline mode
claude -p "Apply the lint fixes" --permission-mode acceptEdits

# Nobody can answer prompts: deny instead of waiting
claude -p "Update the dependency pins and run the tests" --permission-mode auto --permission-prompts none
```

- In Manual (`default`) mode under `-p`, a call that needs approval is denied unless a rule, a `PermissionRequest` hook, `--permission-prompt-tool`, or an SDK `canUseTool` approves it.
- `dontAsk` denies anything that would prompt (good for locked-down CI).
- `--permission-prompts none` (v2.1.259+) also removes tools that need a human, like `AskUserQuestion`. Persistent equivalent: `permissions.denyInsteadOfPrompting: true`.

### 2.5 Sessions and limits

```bash
claude -p "Review this codebase for performance issues"
claude -p "Now focus on the database queries" --continue

session_id=$(claude -p "Start a review" --output-format json | jq -r '.session_id')
claude -p "Continue that review" --resume "$session_id"
```

- `--resume` also accepts the absolute path to a `.jsonl` transcript and finds IDs across projects.
- Limits: `--max-turns`, `--max-budget-usd` (client-side estimate; can overshoot), `--no-session-persistence`.
- Auto-compaction in `-p` and SDK sessions defaults to `auto` (tuned per model); override with `--autocompact` or `CLAUDE_CODE_AUTO_COMPACT_WINDOW`.
- Background tasks still running at exit are handled per the "Background tasks at exit" section of the official page; SIGTERM stops a run.
- Monitor watches are capped at 10 minutes in single-prompt `-p` runs.

### 2.6 Script recipes

```json
{
  "scripts": {
    "lint:claude": "git diff main | claude -p \"you are a typo linter. for each typo in this diff, report filename:line on one line and the issue on the next. return nothing else.\""
  }
}
```

```bash
# Security review of a PR diff
gh pr diff "$1" | claude -p \
  --append-system-prompt "You are a security engineer. Review for vulnerabilities." \
  --output-format json
```

---

## 3. Claude Agent SDK

### 3.1 Install and authenticate

```bash
npm install @anthropic-ai/claude-agent-sdk     # TypeScript (bundles a native Claude Code binary)
pip install claude-agent-sdk                   # Python (or: uv add claude-agent-sdk)
export ANTHROPIC_API_KEY=your-api-key
```

Third-party providers: `CLAUDE_CODE_USE_BEDROCK=1`, `CLAUDE_CODE_USE_VERTEX=1`, `CLAUDE_CODE_USE_FOUNDRY=1` with the provider's credentials (see [integrations](./integrations.md#cloud-providers)).

Policy: unless previously approved, third-party developers may not offer claude.ai login or subscription rate limits in products built on the SDK; use API-key authentication. Branding: "Claude Agent" or "{YourAgent} Powered by Claude" are allowed; "Claude Code" naming or look-alike visuals are not.

The SDK was previously called the "Claude Code SDK"; a migration guide exists.

### 3.2 `query()`

TypeScript:

```typescript
import { query } from "@anthropic-ai/claude-agent-sdk";

for await (const message of query({
  prompt: "Review utils.py for bugs that would cause crashes. Fix any issues you find.",
  options: {
    allowedTools: ["Read", "Glob"],   // auto-approve these tools
    permissionMode: "acceptEdits"     // auto-approve file edits
  }
})) {
  if (message.type === "assistant" && message.message?.content) {
    for (const block of message.message.content) {
      if ("text" in block) console.log(block.text);
      else if ("name" in block) console.log(`Tool: ${block.name}`);
    }
  } else if (message.type === "result") {
    console.log(`Done: ${message.subtype}`);
  }
}
```

Python:

```python
import asyncio
from claude_agent_sdk import query, ClaudeAgentOptions, AssistantMessage, ResultMessage

async def main():
    async for message in query(
        prompt="Review utils.py for bugs that would cause crashes. Fix any issues you find.",
        options=ClaudeAgentOptions(allowed_tools=["Read", "Glob"], permission_mode="acceptEdits"),
    ):
        if isinstance(message, AssistantMessage):
            for block in message.content:
                if hasattr(block, "text"):
                    print(block.text)
        elif isinstance(message, ResultMessage):
            print(f"Done: {message.subtype}")

asyncio.run(main())
```

Python offers two entry points:

| | `query()` | `ClaudeSDKClient` |
| :- | :- | :- |
| Session | New per call by default | Reused across calls |
| Interrupts | No | Yes |
| Continue chat | Manual (`continue_conversation`, `resume`) | Automatic |
| Use case | One-off tasks | Chat UIs, multi-turn flows |

TypeScript additional functions (reference): `startup()`, `prewarm()`, `tool()`, `createSdkMcpServer()`, `listSessions()`, `getSessionMessages()`, `getSessionInfo()`, `renameSession()`, `tagSession()`, `forkSession()`, `resolveSettings()`. Python mirrors the session helpers in snake_case (`list_sessions`, `get_session_messages`, `fork_session`, ...).

### 3.3 Key options

TypeScript names (Python uses snake_case in `ClaudeAgentOptions`, e.g. `allowed_tools`, `permission_mode`, `setting_sources`, `system_prompt`, `mcp_servers`).

| Option | Purpose |
| :- | :- |
| `model`, `fallbackModel`, `effort`, `thinking` | Model and reasoning. `thinking` defaults to adaptive on supported models; `maxThinkingTokens` is deprecated. |
| `systemPrompt` | String, or `{ type: 'preset', preset: 'claude_code', append?, excludeDynamicSections? }`, or `{ type: 'custom', prompt }`. |
| `tools` | Array of tool names or `{ type: 'preset', preset: 'claude_code' }`. |
| `allowedTools` / `disallowedTools` | Allow rules (do not restrict availability) / deny rules (bare names remove tools). |
| `permissionMode`, `canUseTool`, `permissionPromptToolName`, `permissionPrompts` | Permission control (see 3.6). |
| `allowDangerouslySkipPermissions` | Required to switch to `bypassPermissions` via `setPermissionMode()`. |
| `hooks` | Callback hooks per event (see 3.5). |
| `agents`, `agent` | Programmatic subagents; main-thread agent name. |
| `mcpServers`, `strictMcpConfig` | MCP servers (stdio, HTTP/SSE, or in-process SDK servers). |
| `settingSources` | `user`, `project`, `local`. **Default: all sources, same as the CLI**; pass `[]` to load none. |
| `settings`, `managedSettings` | Inline settings layer / policy-tier settings from the host. |
| `cwd`, `additionalDirectories`, `env` | Working directories; `env` **replaces** the subprocess env (spread `process.env` to keep it). |
| `continue`, `resume`, `forkSession`, `resumeSessionAt`, `sessionId`, `persistSession`, `sessionStore` | Sessions. |
| `maxTurns`, `maxBudgetUsd`, `taskBudget` (alpha) | Limits. |
| `outputFormat` | `{ type: 'json_schema', schema }` structured output. |
| `includePartialMessages`, `includeHookEvents`, `forwardSubagentText`, `promptSuggestions` | Stream contents. |
| `plugins` | Load local plugins by path. |
| `skills` | Limit main-agent skills (`'all'` or names). |
| `enableFileCheckpointing` | Track file changes for rewind. |
| `sandbox` | Programmatic sandbox settings. |
| `spawnClaudeCodeProcess`, `pathToClaudeCodeExecutable`, `executable` | Process control (containers/VMs, custom binary, `node`/`bun`/`deno`). |
| `toolAliases` | Map built-ins to MCP implementations, e.g. `{ Bash: 'mcp__workspace__bash' }`. |
| `planModeInstructions` | Replace the plan-mode workflow body. |

Gotcha: `outputStyle` is not an option; set it inside `settings`.

### 3.4 Custom tools (in-process MCP)

```typescript
import { query, tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

const getTemperature = tool(
  "get_temperature",
  "Get the current temperature at a location",
  { latitude: z.number().describe("Latitude"), longitude: z.number().describe("Longitude") },
  async (args) => {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${args.latitude}&longitude=${args.longitude}&current=temperature_2m`);
    const data: any = await r.json();
    return { content: [{ type: "text", text: `Temperature: ${data.current.temperature_2m}` }] };
  }
);

const weatherServer = createSdkMcpServer({ name: "weather", version: "1.0.0", tools: [getTemperature] });

for await (const m of query({
  prompt: "What's the temperature in San Francisco?",
  options: { mcpServers: { weather: weatherServer }, allowedTools: ["mcp__weather__get_temperature"] }
})) {
  if (m.type === "result" && m.subtype === "success") console.log(m.result);
}
```

Python uses the `@tool(name, description, schema)` decorator (schema values like `Annotated[float, "Latitude"]`) and `create_sdk_mcp_server(...)`. Tool names follow `mcp__<server>__<tool>`; allow them explicitly.

### 3.5 Hooks (callbacks)

```typescript
import { query, HookCallback, PreToolUseHookInput } from "@anthropic-ai/claude-agent-sdk";

const protectEnvFiles: HookCallback = async (input) => {
  const pre = input as PreToolUseHookInput;
  const filePath = (pre.tool_input as Record<string, unknown>)?.file_path as string;
  if (filePath?.split("/").pop()?.toLowerCase() === ".env") {
    return { hookSpecificOutput: { hookEventName: pre.hook_event_name,
      permissionDecision: "deny", permissionDecisionReason: "Cannot modify .env files" } };
  }
  return {}; // no decision
};

query({ prompt: "...", options: { hooks: { PreToolUse: [{ matcher: "Write|Edit", hooks: [protectEnvFiles] }] } } });
```

SDK hook callbacks use the same events and output schema as shell hooks ([hooks](./hooks.md)). Filesystem hooks in settings also run when those setting sources load.

### 3.6 Permissions

Evaluation order for each tool call:

1. Hooks (can deny or pass; an `allow` does not skip deny/ask rules)
2. Deny rules
3. Ask rules
4. Permission mode
5. Allow rules
6. `canUseTool` callback

Modes: `default`, `acceptEdits`, `plan`, `auto`, `dontAsk`, `bypassPermissions`. Change mid-session with `setPermissionMode()` on the `Query` object.

### 3.7 Subagents

```typescript
query({
  prompt: "Review the authentication module for security issues",
  options: {
    allowedTools: ["Read", "Grep", "Glob", "Agent", "Bash(npm test *)"],
    agents: {
      "code-reviewer": {
        description: "Expert code review specialist. Use for quality, security, and maintainability reviews.",
        prompt: "You are a code review specialist...",
        tools: ["Read", "Grep", "Glob"],
        model: "sonnet"
      }
    }
  }
});
```

`AgentDefinition` fields: `description` (required), `prompt` (required), `tools`, `disallowedTools`, `model` (`inherit` or alias/ID), `skills`, `memory` (`user`/`project`/`local`), `mcpServers`, `initialPrompt`, `maxTurns`, `autoCompactWindow`, `background`, `omitClaudeMd`, `effort`, `permissionMode`. Python keeps camelCase for these multi-word fields. Filesystem agents in `.claude/agents/` also load via setting sources. Subagents are invoked through the `Agent` tool; include it in allowed tools. See [subagents](./subagents.md).

### 3.8 Sessions

- Capture the session ID from the init/result message; resume with `resume: id`; fork with `forkSession: true`; TypeScript `continue: true` continues the latest; Python `ClaudeSDKClient` handles IDs automatically.
- `sessionStore` mirrors transcripts to an external backend to resume on another host.
- `persistSession: false` disables disk persistence.

---

## Sources

- https://code.claude.com/docs/en/headless
- https://code.claude.com/docs/en/agent-sdk/overview
- https://code.claude.com/docs/en/agent-sdk/quickstart
- https://code.claude.com/docs/en/agent-sdk/typescript
- https://code.claude.com/docs/en/agent-sdk/python
- https://code.claude.com/docs/en/agent-sdk/custom-tools
- https://code.claude.com/docs/en/agent-sdk/hooks
- https://code.claude.com/docs/en/agent-sdk/permissions
- https://code.claude.com/docs/en/agent-sdk/subagents
- https://code.claude.com/docs/en/agent-sdk/sessions
