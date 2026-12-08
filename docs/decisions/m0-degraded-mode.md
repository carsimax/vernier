# Decision: behaviour where mods do not run (M0.5)

Status: accepted (2026-12-07). Measured on Claude Code 2.1.339 for `-p` and `--safe-mode`. The WSL and SSH rows come from the official mods docs and were **not** measured (no such environment was available).

## Where Vernier's parts run

| Where | Mod hooks (tools, guards) | `SessionStart` core | Source |
|---|---|---|---|
| Terminal, Desktop Code tab, VS Code panel | Yes | Yes | docs |
| `claude -p`, Agent SDK | **Yes** (measured: tools and `agent.spawn`/`tool.call` guards work) | Yes (measured) | measured |
| `claude plugin eval` | Yes (measured: the `about-tool` case calls the tool) | Yes | measured |
| Desktop WSL session | No | Yes (settings hooks are not mods) | docs; unverified |
| Desktop SSH session, plugin installed only locally | No | Unverified | docs |
| `--safe-mode` / `--bare` | No | **No** (measured: the whole plugin is off) | measured |
| `disableAllHooks: true` | No | No | docs |

Drawings (panes, bands, status line) never appear in `-p` or the SDK, even though the hooks run.

## Degraded mode

Where mods do not run but plugin settings hooks do, Vernier is in **degraded mode**:

- **Instructions:** delivered, because the core goes through the `SessionStart` command hook, not the mod ([instruction delivery](./m0-instruction-delivery.md)).
- **Tools:** absent. No `mcp__vernier__*` tool is registered.
- **Guards:** absent. No `agent.spawn`, `tool.call` or `tool.check` enforcement runs, so writer admission, the model guard and the deny-only guard are all off.

The core tells the model how to recognise this: if the `mcp__vernier__*` tools are missing, the mod runtime is off and only the instructions apply. Starting in M1, each feature that depends on a tool needs a stated fallback in the core or its card. Examples: `risk_assess` missing → assess risk from `git diff` by hand using the high-risk list; memory tools missing → say that memory is unavailable and do not pretend to save.

Where the plugin is off entirely (`--safe-mode`, `--bare`, `disableAllHooks`), Vernier does nothing, and that is the user's choice.

## Open

- Measure WSL and SSH desktop sessions when such an environment is available. Check whether the `SessionStart` hook runs for a locally installed plugin in an SSH session.
