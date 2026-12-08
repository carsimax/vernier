# Decision: registered tools, name prefix and subagent reach (M0.2)

Status: accepted (2026-12-07). Measured on Claude Code 2.1.339, `claude -p --plugin-dir`, Haiku 5.5.

## Question

Does a tool registered with `$.tool.register` reach the main thread **and** subagents, and what is its real name? The docs gave `mcp__<plugin>__<name>`, but the built-in easel mod showed a different prefix, so the rule was marked unverified.

## Result

- **Name:** `mcp__vernier__<name>`, with the plugin id from `plugin.json`. A tool registered as `ping` was offered as `mcp__vernier__ping`.
- **Main thread:** called and answered.
- **Subagent:** a `general-purpose` subagent called the same tool by the same name, and the handler answered it. No extra configuration was needed.
- **Telling callers apart:** the event carries `agentId` only when a subagent makes the call. Keys seen were `{tool, tool_use_id, from}` from the main thread and `{tool, tool_use_id, from, agentId}` from a subagent. M1's per-agent rules (writer admission, verifier admission) can key on `agentId`.
- **Gating hooks run for a user-tier mod.** In the same setup, `tool.call` on `Bash` refused a command, and `agent.spawn` refused one launch and rewrote another's `model` from `sonnet` to `haiku` (the resolved model was `claude-haiku-5-5`). `tool.check` fires. The [agent models](./agent-models.md) guard and the M1.8 admission hooks are therefore feasible as designed.

## Decision

- Vernier's tools are named `mcp__vernier__<name>`. Tests, evals and allow-rule docs use that form.
- A tool's body is a `tool.run` hook, not `tool.call` (see [runtime limits](./m0-runtime-limits.md)). `tool.run` fires after the permission check, so the user's allow and deny rules apply to Vernier's tools like any other.
- Every tool-body hook gets a `.catch` that returns a `{ deny }` with a reason. Without it, a failing body falls through to `vernier registered the tool … but no hook answered this call`.
- `$.tool.register` is called with literal arguments, never from a loop over a table, so `claude plugin validate` can list each tool by name (otherwise it warns `may register what it does not spell`).
