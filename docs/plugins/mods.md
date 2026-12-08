# Mods: changing Claude Code's own interface and behaviour

## What it is

A **mod** is an officially documented kind of plugin whose code runs **inside** Claude Code. It is a plugin whose `hooks/hooks.json` lists a JavaScript or TypeScript **hooks module** under a `modules` key. The module exports `register(on, options)`, which registers event handlers (called "hooks" on the mods pages; the shell-command kind in settings files is called a "settings hook").

With a mod you can:

- **Draw interface**: a pane beside the transcript or above the prompt, a band row above the prompt, toasts, a status line under the prompt, rows placed in the transcript, a backdrop (Desktop/mobile).
- **Redraw Claude Code's own interface**: replace or restyle the spinner, tool-call rows, messages, the question dialog, and other render sites.
- **Step into actions**: hold, rewrite, answer, or refuse a tool call; rewrite or stop a prompt; follow a turn; send a request to a different model; choose a subagent's model.
- **Add commands and tools**: `$.command.register` (a `/command` handled by your function, no Claude turn) and `$.tool.register` (a tool Claude can call).
- **Share state between hooks**: module-level variables, `$.state`, and a persistent `$.store`.
- **Change colors and sound**: `$.theme.set` for the Desktop app's colors; theme sounds.

Minimum versions: terminal v2.1.287+, Desktop app v2.1.286+. Mods are on by default.

All statements on this page come from the official mods pages unless marked **unverified**.

## Where mods run

| Where | Hooks run | Drawing appears |
| :- | :- | :- |
| `claude` in a terminal (incl. editor terminals, JetBrains plugin) | Yes | Yes |
| Desktop app Code tab (not WSL/SSH) | Yes | Yes, except terminal-only elements |
| Desktop WSL session | No | No |
| Desktop SSH session (mod installed only locally) | No | No |
| VS Code extension chat panel | Yes | Yes (extension v2.1.299+) |
| `claude -p`, Agent SDK | Yes | No |
| Remote Control | Yes, on your machine | In the local terminal |
| Cloud sessions | Yes, if the plugin reaches the session | Not in every session |

## Files

```text
first-mod/
├── .claude-plugin/
│   └── plugin.json        # required; mods add no required fields
├── hooks/
│   ├── hooks.json         # required; "modules": ["./register.js"]
│   └── register.js        # the hooks module (entry point)
├── types/
│   └── index.d.ts         # when using $.state or adding a $ namespace
└── tests/
    └── first-mod.test.ts  # optional; run by `claude plugin test`
```

| File | Required | Contents |
| :- | :- | :- |
| `.claude-plugin/plugin.json` | Yes | Standard manifest. `types` may point at a non-default `.d.ts` |
| `hooks/hooks.json` | Yes | `modules`: an array with **one** path relative to this file. May also hold settings hooks under `hooks` and a `description` |
| Hooks module | Yes | ES module exporting `register(on, options)`. Extensions: `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts`, `.tsx` |
| `types/index.d.ts` | When using `$.state` or adding a namespace | Declares `PluginState` and added namespaces (default path needs v2.1.299+) |
| `*.test.ts`, `*.test.tsx` | No | Tests |

`register` receives `on` and `options`; `options` holds the plugin's `userConfig` values with defaults filled in.

```json
{
  "description": "The first-mod hooks module",
  "modules": ["./register.js"]
}
```

### Runtime environment

The hooks module has **no** Node.js APIs, no timer globals (`setTimeout`), and no direct file or network access. Standard JS and web APIs (`URL`, `TextEncoder`, `AbortController`, `crypto.subtle`) are available. Everything outside your own code goes through the mods API `$`, which is why Claude Code can list what a mod does before it runs.

## The hook function

```javascript
on(eventName, [matcher], async ($, e, next) => { ... })
```

- `$`: the mods API.
- `e`: the event (e.g. for `tool.call`, `e.tool` plus the tool's arguments such as `e.command`).
- `next(e)`: pass the (possibly changed) event to the next mod and eventually to Claude Code's own behaviour.
- A matcher filters events: `{ tool: 'Bash' }`, `{ tool: ['Edit', 'Write'] }`, `{ component: 'Pane' }`, `{ command: 'standup' }`.

A hook can:

- **Observe**: do something, `return next(e)`.
- **Rewrite**: `return next({ ...e, ... })`.
- **Answer**: return without calling `next`, e.g. `{ deny: reason }`, `{ result }`, `{ text }`, `{ value }`.

If a hook throws or times out it is skipped, and the event continues as if the mod weren't there. Add a `.catch` handler to fail closed for gating hooks (`claude plugin validate --json` reports `gatingHooks` with `hasCatch`).

## Events

Events seen in the official docs (the full list is in the type declarations, https://github.com/anthropics/claude-code/blob/main/mods/types/claude-code.d.ts):

| Event | Fires when |
| :- | :- |
| `session.start` | Before the first prompt and after a reload; register commands and tools here |
| `plugin.register` | Mod registration |
| `tool.call` | Claude is about to run a tool (incl. subagents and MCP tools) |
| `tool.check` | Permission decision point, after `PreToolUse` settings hooks |
| `tool.run` | An allowed call is about to run (after `tool.call`, `PreToolUse`, `tool.check`); the body of a registered tool (from the type declarations) |
| `tool.offer`, `tool.describe` | Tool list and tool descriptions sent to the model |
| `prompt.submit`, `prompt.edit` | A prompt is submitted / being edited |
| `prompt.section` | An existing named system prompt section; rewrite or drop it only |
| `prompt.compose` | The whole system prompt as `{ id, text, scope }` sections; a plugin adds its own here (from the type declarations) |
| `prompt.context` | The context blocks of the first user message (`claudeMd`, `currentDate`, …) (from the type declarations) |
| `command.run`, `command.register` | A slash command runs / is registered |
| `turn.step`, `turn.complete` | Turn progress and end |
| `agent.spawn` | A subagent or teammate is about to start (or resume) |
| `model.complete` | A model call |
| `ui.render` | Claude Code draws a render site |
| `ui.key`, `ui.pointer` | Key press (v2.1.333+), pointer click |
| `settings.read` | Settings are read |
| `telemetry.log` | A telemetry record (requires `{ to: 'collector' }` filter) |
| `session.end` | Session ends |
| `classic.<SettingsHookEvent>` | Settings-hook events, e.g. `classic.Stop`, `classic.PreToolUse`, `classic.SessionStart` |
| `<namespace>.<method>` | Every mods API call is also an event (`fs.read`, `http.fetch`, `ui.toast`, `store.set`, ...) so earlier mods can observe or refuse it |

### Guard a tool call

```javascript
on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
  if (/git push .*--force/.test(e.command)) {
    return { deny: 'Force pushes are not allowed in this repository. Push to a new branch instead.' }
  }
  return next(e)
})
```

Act after a tool ran:

```javascript
on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
  const result = await next(e)
  if (!result.deny && !result.isError && e.file_path.endsWith('.mdx')) $.ui.log('Claude changed ' + e.file_path)
  return result
})
```

Order: managed-settings `PreToolUse` hooks run before any mod; other `PreToolUse` hooks (settings files and plugin `hooks/hooks.json`) run after the last mod calls `next`.

## Mods API (`$`)

| Namespace | Selected methods |
| :- | :- |
| `$.ui` | `open`, `close`, `focus`, `invalidate`, `resolve`, `toast`, `status`, `log`, `notify`, `ask`, `place`, `mount`, `backdrop`, `blit`, `copy` |
| `$.command` | `register`, `run` |
| `$.tool` | `register`, `call` |
| `$.agent` | `register`, `spawn`, `list` |
| `$.model` | `complete`, `fork` |
| `$.prompt` | `submit`, `fill`, `read`, `suggest` |
| `$.session` | `messages`, `id`, `usage`, `append`, `send`, `receive`, `redact`, `start` |
| `$.fs` | `read`, `write`, `exists`, `stat`, `list` |
| `$.process` | `run`, `spawn`, `open` (v2.1.336+) |
| `$.http` | `fetch` |
| `$.store` | `get`, `set`, `delete` (persistent JSON, 4 MiB) |
| `$.state` | `get`, `set` (typed via `types/index.d.ts`) |
| `$.env` | `get`, `set` |
| `$.settings` | `read({ source?, key? })` |
| `$.clock` | `every`, `after`, `now`, `sleep` |
| `$.mcp` | `call` |
| `$.wasm` | `compile` (v2.1.326+) |
| `$.theme` | `set`, `clear` |
| `$.audio` | `play` |
| `$.plugin` | `name` |

The table is compiled from method names appearing in the docs pages; it is not exhaustive. The type declarations are authoritative.

### Register a slash command

```javascript
on('session.start', async ($, e, next) => {
  await $.command.register({ name: 'standup', description: 'Summarize what changed today', argumentHint: '[days]' })
  return next(e)
})

on('command.run', { command: 'standup' }, async ($, e) => {
  return { text: 'Summary for the last ' + (e.args || '1') + ' day(s): ...' }
})
```

- `immediate: true` lets the command run while Claude is working.
- `{ text, isTextDisplayOnly: true }` hides the text from Claude (v2.1.326+). Return `{}` to print nothing.
- `exitCode` (0 to 255) sets the exit code of `claude -p "/standup"`.
- `$.command.register` throws for a name a built-in command uses (e.g. `"/focus" refused: it is the built-in /focus`); register last or wrap in `try`.

### Register a tool (`$.tool.register`)

```javascript
on('session.start', async ($, e, next) => {
  await $.tool.register({
    name: 'ticket',
    description: 'Look up a ticket by its id and return its title and status',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  })
  return next(e)
})

on('tool.run', { tool: 'mcp__my-mod__ticket' }, async ($, e) => {
  const response = await $.http.fetch('https://tickets.example.com/api/' + encodeURIComponent(e.id))
  return { result: response.ok ? response.text : 'Lookup failed with status ' + response.status }
})
```

- Claude sees the tool as `mcp__<plugin-name>__<name>` (verified for a `--plugin-dir` plugin on 2.1.339; subagents can call it too, and their calls carry `agentId`: [M0.2](../decisions/m0-tool-registration.md)).
- Write the tool's body as a **`tool.run`** hook filtered to that full name. `tool.run` fires after the permission check. The official example uses `tool.call`, which also works, but it answers before permissions are checked. When no hook answers, the engine itself suggests `tool.run` ([M0.3](../decisions/m0-runtime-limits.md)).
- `isDeferred: false` loads the full tool upfront instead of deferring it behind tool search (v2.1.293+).

**Example in the wild: easel.** The built-in `cc-plugin-easel` mod gives Claude a chart-drawing tool and auto-draws charts under time-series MCP results (requirements: claude.ai subscription, v2.1.321+ (Team/Enterprise v2.1.326+), macOS or Linux outside WSL; toggle **Auto charts** in `/config`). In a live session the tool appears as `mcp__easel__chart`, and its server description reads "Tools registered by the cc-plugin-easel plugin through $.tool.register". The prefix there is `easel`, not the plugin id `cc-plugin-easel`; how built-in mods derive the tool prefix is **unverified** (observed in a session, not documented).

### Show something without starting a turn

| Call | Result |
| :- | :- |
| `$.ui.status(text)` | One persistent line under the prompt, prefixed `⚠ <mod-name>:` |
| `$.ui.toast(text, { timeoutMs })` | Toast for 4 s (top right in fullscreen; one line under the prompt in classic) |
| `$.ui.log(text)` | Dim transcript line; Claude doesn't read it |
| `$.ui.notify(text, { title })` | Terminal notification via `preferredNotifChannel`; resolves `{ isSent, channel }` or `{ isSent: false, reason }` |

### Background work

```javascript
on('session.start', async ($, e, next) => {
  $.clock.every(60_000, async () => {
    const status = await $.process.run(['gh', 'pr', 'checks', '--json', 'state'])
    $.ui.status('checks: ' + summarize(status.stdout))
  })
  return next(e)
})
```

`$.process.run` takes an argv array (no shell), resolves `{ exitCode, stdout, stderr }`, and rejects on start failure or timeout (30 s default, 10 min max).

## Drawing in the interface

A `ui.render` hook runs when Claude Code draws a render site; filter with `{ component: '<Site>' }`. Get elements with `$.ui.resolve(e)` and return a tree. Redraw with `$.ui.invalidate('ui.render')` (throttled to 10/s, 30/s in the terminal for visible sites).

### Render sites

| Site | Rendered on |
| :- | :- |
| `Pane` | Terminal, Desktop, VS Code |
| `AbovePrompt` (band row) | Terminal, Desktop, VS Code |
| `AbovePromptList` | Terminal, Desktop, VS Code (v2.1.323+) |
| `BesidePrompt`, `BesidePromptList` | Fullscreen terminal, Desktop (v2.1.331+) |
| `Underlay`, `UnderlayList` | Fullscreen terminal (v2.1.331+) |
| `Placed` (transcript rows via `$.ui.place`) | Terminal |
| `Backdrop` | Desktop and mobile |
| `UserMessage`, `AssistantMessage` | Terminal, Desktop, VS Code |
| `ToolUse`, `ToolResult`, `ToolGroup` | Terminal, Desktop, VS Code |
| `CommandOutput` | Terminal, Desktop, VS Code (extension v2.1.333+) |
| `AskUserQuestion` | Terminal, Desktop, VS Code |
| `Spinner` | Terminal, Desktop, VS Code |
| `ToolProgress`, `TurnDuration`, `InfoNotice` | Terminal |
| `SessionMode`, `PromptHint` | Terminal, Desktop |
| `AgentRow` | Terminal, VS Code Focus view (v2.1.326+) |

### Elements

`Box`, `Text`, `Markdown`, `Link`, `Code` (incl. `format: 'diff'`), `Button`, `Input`, `Select`, `Raster`, `Svg`, `Image`, `Client`, `Shader`. Each is a function taking props; nested content goes in `children`. `Box.borderStyle`: `single`, `double`, `round`, `bold`, `singleDouble`, `doubleSingle`, `classic`, `arrow`, `dashed`, `quote`.

### Panes

```javascript
await $.ui.open({ id: 'hello-tabs', title: 'Hello tabs', focus: true, closeOnEscape: true })
await $.ui.close({ id: 'hello-tabs' })
```

`$.ui.open` fields: `id` (required), `title`, `focus`, `closeOnEscape`, `holdToasts` (each accepts only `true`; omit instead of `false`), `rows`, `columns` (at most 45% of width). A pane is a sidebar in a wide fullscreen terminal, otherwise a framed region above the prompt. Draw in it with `{ component: 'Pane' }` and check `e.requestId === id`.

### Band above the prompt

```javascript
on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
  const { Text } = $.ui.resolve(e)
  return Text({ children: ['branch: main'] })
})
```

Each mod gets its own row (v2.1.323+); return `next(e)` to draw nothing.

### Redraw an existing element: spinner suffix

```javascript
let calls = 0
export function register(on) {
  on('tool.call', async ($, e, next) => {
    calls += 1
    $.ui.invalidate('ui.render')
    return next(e)
  })
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    return next({ ...e, props: { ...e.props, suffix: ' · tool calls: ' + calls + '…' } })
  })
}
```

### Themes and colors

- **Terminal color themes** are a separate, declarative plugin component (`themes/*.json`; see [components.md](components.md#themes)).
- **Desktop app colors**: a mod can recolor the Code tab with `$.theme.set` (v2.1.324+). The `plugin-authoring` skill ships `make-colors.js` / `make-colors.d.ts` helpers (`makeColors` builds a theme from a few hex colors). The terminal keeps its own colors.
- Mods can also style messages in the Desktop app, set a backdrop (`Svg` or `Shader`), and add sounds to a theme.

### Keep state

- Module-level variables: shared by the module's hooks for the session.
- `$.state`: typed values declared in `types/index.d.ts` (`PluginState`), referenced from `plugin.json` `types` when not at the default path.
- `$.store`: JSON key-value store per plugin, kept between local sessions on the machine (4 MiB total). Use it for data several sessions change (`$.fs.write` isn't atomic).

## Status line, toasts, slash commands: mod vs. other mechanisms

| Goal | Mod | Non-mod alternative |
| :- | :- | :- |
| Status line | `$.ui.status` (line under the prompt) | `statusLine` setting with a script ([statusline.md](../claude-code/statusline.md)); not a plugin component |
| Toast | `$.ui.toast` | None |
| Slash command | `$.command.register` + `command.run` (runs code, no Claude turn) | Skill or `commands/*.md` (prompt for Claude) |
| Tool | `$.tool.register` | MCP server |
| Hook on tool calls | `tool.call` / `tool.check` in-process | `PreToolUse`/`PostToolUse` settings hooks in `hooks/hooks.json` ([hooks.md](../claude-code/hooks.md)) |
| Panel / pane / band | `$.ui.open`, `ui.render` | None |
| Color theme | `$.theme.set` (Desktop) | `themes/*.json` (terminal) |

## Creating a mod

### Ask Claude (the `plugin-authoring` skill)

Claude Code ships a built-in mod, `cc-plugin-plugin-authoring`, that provides the `plugin-authoring` skill. It tells Claude where to write the mod, which events and methods your version has, and how the mod loads. Load it by asking for a mod ("make a mod that shows the current git branch above the prompt") or run `/plugin-authoring`.

1. Claude writes the mod under `~/.claude/dev-mods/<session-id>/<mod-name>/` (a protected path; in `default`/`acceptEdits` you approve each file).
2. Claude Code asks whether to enable **hot reloading** for the session. "Turn them on" loads the mods at the end of the turn and reloads them after each turn that changes code. `auto` and `bypassPermissions` modes enable it without asking.
3. Check `/plugin` -> Installed.
4. To keep the mod, copy its directory elsewhere (session mods folders are cleaned after `cleanupPeriodDays`) and load it with `--plugin-dir` or publish it in a marketplace.

Mods Claude writes cannot load in `dontAsk` mode, a `claude -p` run in `default`/`acceptEdits`, an untrusted workspace, or when mods are disabled.

### Write one yourself

1. Create `first-mod/.claude-plugin/plugin.json` (standard manifest).
2. Create `first-mod/hooks/hooks.json` with `"modules": ["./register.js"]`.
3. Write `register.js` exporting `register(on)`.
4. Load: `claude --plugin-dir ./first-mod`, or put it under `~/.claude/skills/first-mod/` to load every session.
5. Claude Code writes the type declarations for your build into the mod's directory; use them as the reference for your version.
6. `claude plugin validate ./first-mod` prints `hooks:` and `calls:` lines listing the events handled and API calls made.

## Testing

```typescript
import { expect, test } from 'claude-code/testing'

test('/tally reports the tool calls the mod has seen', async ($, on) => {
  on('tool.call', () => ({ result: 'ok' }))            // stub Claude Code's answer
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Read', file_path: 'README.md' })
  const answer = await $.command.run({ command: 'tally', args: '' })
  expect(answer.text).toBe('Claude has made 2 tool calls since this mod loaded')
})
```

```bash
claude plugin test ./first-mod   # runs every *.test.ts / *.test.tsx; exit 1 on failure
```

No session, sign-in, or network needed. Each test times out after 5 s unless it sets `timeoutMs`. The kit can also test timers, drawings, and policy mods.

## Debugging

- `/plugin` shows `N mods active · <names>` under the tabs.
- `claude --debug` or `claude --debug-file ./mod-debug.log --plugin-dir ./first-mod`; the log has a line for every module loaded or refused, every hook that fails, and every refused result. Filter for your mod's name.
- A transcript line saying a mod's change didn't load: paste it to Claude when asking for a fix.

## Turning mods off

| Scope | How |
| :- | :- |
| One mod | Disable or uninstall its plugin in `/plugin` |
| All installed mods, one session | `claude --safe-mode` (also `--bare`) |
| All installed mods, every session | `"disableAllHooks": true` in `~/.claude/settings.json` (also stops settings hooks and the custom status line) |
| Organization | `pluginConfigs["cc-plugin-sec-default@builtin"].options.allowManagedModsOnly = true` in managed settings |

These stop installed mods but not built-in mods. `CLAUDE_CODE_ENABLE_FUNCTION_HOOKS` from early access is ignored from v2.1.287.

## Built-in mods

| Name | Purpose |
| :- | :- |
| `cc-plugin-agents-md` | Loads `AGENTS.md` as project instructions |
| `cc-plugin-diff` | Takes over `/diff` and draws its pane |
| `cc-plugin-plugin-authoring` | Provides the `plugin-authoring` skill |
| `cc-plugin-sec-default` | Built-in guard protecting what the organization manages from user mods; cannot be disabled by users |
| `cc-plugin-telemetry` | Sends analytics records some mods log |
| `cc-plugin-you-should-know` | Side agent that shows notes above the prompt (off until enabled) |
| `cc-plugin-easel` | Chart tool and automatic charts under time-series MCP results |

See them in `/plugin` -> **Built-in** tab (v2.1.333+; earlier, the Installed tab). Source for `diff`, `agents-md`, `sec-default`, `telemetry` is public at https://github.com/anthropics/claude-code/tree/main/mods. Sample mods (`token-weather`, `blast-radius`, `replay-theater`) are in https://github.com/anthropics/claude-code-playground/tree/main/claude-code/mods.

## Security

A mod is unsandboxed code running with your permissions. Once loaded it can read and write files, start processes, make network requests, read environment variables and settings (including secrets), see every prompt and tool call, rewrite prompts and tool calls, approve tool calls before you are asked, and spend model usage. Where the built-in guard loads, a user's mod cannot override the organization's `deny`/`ask` rules and some of its hooks (e.g. `classic.*`, engine `http.fetch` events) don't run.

Organization ordering of mods in the middleware chain:

1. `sec-default@builtin`, then `prependPlugins` mods, then other organization mods
2. Mods the user installed (a mod runs before mods it lists in `dependencies`)
3. `appendPlugins` mods
4. Other built-in mods

## Limits (selected)

| Limit | Value |
| :- | :- |
| Hook execution time per event | 10 s, or 40 s in a build without JIT (50 ms for `prompt.edit`). Only the hook's own time counts: the clock stops during `next(e)` and `$` calls, `$.clock` waits excepted. Measured: [M0.3](../decisions/m0-runtime-limits.md) |
| All `ui.key` hooks per key press | 50 ms |
| `.catch` handler | 1 s |
| `$.process.run` timeout | 30 s default, 10 min max; 4 MiB stdout/stderr each |
| `$.fs.read` / `$.fs.write` | 4 MiB per file |
| `$.http.fetch` | 4 MiB body each way; 30 s; 5 redirects |
| `$.model.complete` `maxTokens` | 1024 default, up to 64,000 |
| `$.store` | 4 MiB JSON |
| Tree nesting / elements | 32 levels / 20,000 elements |
| Text drawn per tree | 100,000 characters |
| Command, tool, pane names | Letters, digits, `_`, `-`; up to 64 characters |
| Placed rows per mod | 500 |

## Gotchas

- `hooks.json` `modules` takes exactly one path, relative to `hooks.json`.
- `$.ui.open` boolean options throw when passed `false`.
- A `telemetry.log` hook without `{ to: 'collector' }` fails validation.
- Register commands last in `session.start`, since a throw skips the rest of the hook.
- Drawings don't appear in `claude -p` or the Agent SDK; fall back to text.
- Tool names from `$.tool.register` use `mcp__<plugin>__<name>`, not the `mcp__plugin_<plugin>_<server>__<tool>` form used by plugin MCP servers.
- `$.clock.now()` returns a `Promise<number>`: await it.
- **User-tier mods cannot touch the system prompt.** The built-in `cc-plugin-sec-default` passes `prompt.compose`, `prompt.section` and `prompt.context` on past them (`bypassed by cc-plugin-sec-default (tier user)`). Measured on 2.1.339 on a managed account: [M0.4](../decisions/m0-instruction-delivery.md). `tool.call`, `tool.check`, `tool.run` and `agent.spawn` do run for them. The same guard skips their `classic.*` hooks (`classic.Stop`, `classic.UserPromptSubmit`: "its classic.Stop hook was skipped"), while `prompt.submit`, `turn.step`, `turn.complete` and `agent.report` run: [M1.9](../decisions/m1-notices.md). A user-tier `tool.check` `deny` is enforced even though the log also says the hook "was skipped": [M1.12](../decisions/m1-commands-guard.md).
- In `claude plugin test`, `$` is the engine and has no `$.fs`. A mod's `$.fs.read` is an `fs.read` event, which the test answers with `on('fs.read', () => ({ value: text }))`. Test files import only code files, not `.json` or `.md`.

## Sources

- Mods overview: https://code.claude.com/docs/en/plugins/mods/overview
- Create a mod: https://code.claude.com/docs/en/plugins/mods/create
- Mods reference: https://code.claude.com/docs/en/plugins/mods/reference
- Draw in the interface: https://code.claude.com/docs/en/plugins/mods/interface
- Interface gallery: https://code.claude.com/docs/en/plugins/mods/gallery
- React to events: https://code.claude.com/docs/en/plugins/mods/events
- Use the mods API: https://code.claude.com/docs/en/plugins/mods/api
- Test a mod: https://code.claude.com/docs/en/plugins/mods/test
- Troubleshoot a mod: https://code.claude.com/docs/en/plugins/mods/troubleshoot
- Manage mods for your organization: https://code.claude.com/docs/en/plugins/mods/admin
- Type declarations: https://github.com/anthropics/claude-code/blob/main/mods/types/claude-code.d.ts
