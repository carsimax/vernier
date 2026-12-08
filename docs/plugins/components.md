# Plugin components

## What it is

A component is something a plugin adds to Claude Code. Each component type has a default location, an optional manifest key that replaces or adds to that location, and a user-visible name namespaced under the plugin. None is required; add only what you use.

After adding a component, run `/reload-plugins` in a running session (or start a new one). Check files first with `claude plugin validate .`.

## Summary

| Component | Default location | Manifest key | User-visible name | Capability page |
| :- | :- | :- | :- | :- |
| [Skills](#skills) | `skills/<name>/SKILL.md` | `skills` (adds) | `/<plugin>:<name>` | [skills.md](../claude-code/skills.md) |
| [Commands](#commands-legacy) | `commands/*.md` | `commands` (replaces) | `/<plugin>:<file>` | [slash-commands.md](../claude-code/slash-commands.md) |
| [Agents](#agents-subagents) | `agents/*.md` | `agents` (replaces) | `<plugin>:<name>` | [subagents.md](../claude-code/subagents.md) |
| [Hooks](#hooks) | `hooks/hooks.json` | `hooks` (merges) | n/a | [hooks.md](../claude-code/hooks.md) |
| [Mods (hooks module)](#mods-hooks-module) | `hooks/hooks.json` -> `modules` | n/a | `N mods active · <name>` | [mods.md](mods.md) |
| [MCP servers](#mcp-servers) | `.mcp.json` | `mcpServers` (merges) | `plugin:<plugin>:<server>` | [mcp.md](../claude-code/mcp.md) |
| [LSP servers](#lsp-servers) | `.lsp.json` | `lspServers` (merges) | n/a | (code intelligence; no dedicated page here) |
| [Output styles](#output-styles) | `output-styles/*.md` | `outputStyles` (replaces) | `<plugin>:<name>` in `/output-style` | [output-styles.md](../claude-code/output-styles.md) |
| [Themes](#themes) | `themes/*.json` | `experimental.themes` (replaces) | theme `name` in `/theme` | [settings.md](../claude-code/settings.md) |
| [Monitors](#monitors) | `monitors/monitors.json` | `experimental.monitors` (replaces) | task panel entry | n/a |
| [Workflows](#workflows) | `workflows/*.js` | `workflows` (replaces) | `/<plugin>:<name>` | n/a |
| [Channels](#channels) | (manifest only) | `channels` | dialog title | [mcp.md](../claude-code/mcp.md) |
| [Executables](#executables) | `bin/` | none | bare command on Bash `PATH` | n/a |
| [User configuration](#user-configuration) | (manifest only) | `userConfig` | `/plugin configure`, `/config` rows | [settings.md](../claude-code/settings.md) |
| [Status line](#status-line) | not a plugin component | none | | [statusline.md](../claude-code/statusline.md) |
| [Memory / CLAUDE.md](#memory-and-rules) | not loaded from plugins | none | | [memory-and-rules.md](../claude-code/memory-and-rules.md) |

---

## Skills

A skill is a `SKILL.md` file Claude loads when its `description` matches the task. The user can also invoke it as a command.

```text
my-plugin/
└── skills/
    └── review/
        └── SKILL.md
```

```markdown
---
description: Reviews a pull request for style and test coverage. Use when asked to review code.
---

Review the changed files. Report style problems first, then missing tests.
```

- **Name**: `/<plugin>:<directory>` (`/my-plugin:review`). A frontmatter `name` replaces the last segment; the plugin prefix stays.
- **Who invokes it**: Claude, the user, or both, controlled by frontmatter (see [skills.md](../claude-code/skills.md)).
- **Extra directories**: the `skills` manifest key **adds** to `skills/`. Entries must be directories (a directory of `<name>/SKILL.md` folders, or one folder holding `SKILL.md`). `"."` is the plugin root.
- **Single root skill**: with no `skills/` and no `skills` key, a `SKILL.md` at the plugin root loads as one skill. Set `name` in its frontmatter; otherwise a marketplace install names it after its cache directory.
- Supporting files live in the skill's own directory.
- Use `${CLAUDE_PLUGIN_ROOT}` in the body to reference bundled files; it is substituted at load time.
- If a rule must hold every time, use a hook instead of a skill.

## Commands (legacy)

A command is a single Markdown file the user runs by name. Commands are the older format; write new ones as skills.

- `commands/<file>.md` -> `/<plugin>:<file>`; `commands/db/migrate.md` -> `/<plugin>:db:migrate`.
- Same frontmatter as skills.
- The `commands` manifest key **replaces** the `commands/` scan and also accepts an object map with inline `content` (see [manifest.md](manifest.md#commands)):

```json
{
  "name": "my-plugin",
  "commands": {
    "about": {
      "content": "Summarize what this repository does in three sentences.",
      "description": "Summarize the repository"
    }
  }
}
```

## Agents (subagents)

Each Markdown file under `agents/` defines one subagent: frontmatter names it and says when to use it; the body is its system prompt.

```markdown
---
name: security-reviewer
description: Reviews code changes for security issues. Use after edits to authentication or input handling.
model: sonnet
---

You are a security reviewer. Read the changed files and report injection, authentication, and secrets-handling risks.
```

- **Name**: `<plugin>:<name>` (`my-plugin:security-reviewer`), invocable as `@agent-my-plugin:security-reviewer`. `<name>` comes from frontmatter `name`, else the file name.
- **Subfolders**: loaded recursively; folder names join with colons (`agents/review/security.md` -> `my-plugin:review:security`). Frontmatter `name` replaces only the file-name segment. Files listed in the manifest `agents` key load without subfolder segments.
- **Supported frontmatter in plugin agents**: `name`, `description`, `model`, `effort`, `maxTurns`, `autoCompactWindow`, `tools`, `disallowedTools`, `skills`, `memory`, `background`, `omitClaudeMd`, `isolation` (only `"worktree"`), `color`, and `experimental.cacheTtl`.
- **Ignored in plugin agents**: `permissionMode`, `hooks`, `mcpServers`, `initialPrompt`. Ship hooks and MCP servers as plugin components instead.
- A `name` over 256 characters is ignored (file name used). Unparseable frontmatter: the agent still loads with all fields ignored and description `Agent from <plugin> plugin`.
- The `agents` manifest key **replaces** the `agents/` scan and accepts only `.md` files.

## Hooks

Hooks run something automatically at a lifecycle point: a shell command, an HTTP request, an MCP tool call, a prompt to a model, or a subagent. Put them in `hooks/hooks.json` under a top-level `"hooks"` key, in the same shape as `hooks` in `settings.json`.

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          { "type": "command", "command": "\"${CLAUDE_PLUGIN_ROOT}/scripts/format.sh\"" }
        ]
      }
    ]
  }
}
```

- **When they fire**: registered when the session loads the plugin, and fire on their events from then on, not only when the plugin's skills are used. Narrow with `matcher`.
- **Environment**: every hook process gets `CLAUDE_PLUGIN_ROOT`, `CLAUDE_PLUGIN_DATA`, `CLAUDE_PROJECT_DIR`, and `CLAUDE_PLUGIN_OPTION_<KEY>`.
- **Quoting**: without `args`, `command` runs through a shell; quote `${CLAUDE_PLUGIN_ROOT}`. With `args` (exec form), no quoting.
- **Matching this plugin's MCP tools**: use the full name `mcp__plugin_<plugin>_<server>__<tool>`; a matcher on the server name alone never fires.
- The `hooks` manifest key **merges** with `hooks/hooks.json`.
- If two enabled plugins share a name, only one registers its `hooks/hooks.json` hooks.
- A `PostToolUse` hook that exits 0 shows nothing; confirm with debug logging.
- Event list and handler fields: [hooks.md](../claude-code/hooks.md).

### Example: install dependencies into the data directory

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "diff -q \"${CLAUDE_PLUGIN_ROOT}/package.json\" \"${CLAUDE_PLUGIN_DATA}/package.json\" >/dev/null 2>&1 || (cd \"${CLAUDE_PLUGIN_DATA}\" && cp \"${CLAUDE_PLUGIN_ROOT}/package.json\" . && npm install) || rm -f \"${CLAUDE_PLUGIN_DATA}/package.json\""
          }
        ]
      }
    ]
  }
}
```

Marketplace installs already install eligible Node.js dependencies automatically when caching the plugin (scripts disabled), so this is often unnecessary.

## Mods (hooks module)

Listing a JavaScript/TypeScript module under a `modules` key in `hooks/hooks.json` makes the plugin a **mod**. Its exported `register(on, options)` function registers handlers that run inside Claude Code and can draw panes, bands, toasts, status lines, register commands and tools, and intercept tool calls, prompts, and turns.

```json
{
  "description": "The first-mod hooks module",
  "modules": ["./register.js"]
}
```

Full coverage: [mods.md](mods.md).

## MCP servers

Declare servers in `.mcp.json` at the plugin root, in the same shape as a project `.mcp.json`. The `mcpServers` wrapper is optional.

```json
{
  "mcpServers": {
    "db": {
      "command": "node",
      "args": ["${CLAUDE_PLUGIN_ROOT}/server.js"],
      "env": { "DB_URL": "${user_config.db_url}" }
    }
  }
}
```

- **Server name**: `plugin:<plugin>:<server>` in `/mcp` and in `mcp_tool` hooks.
- **Tool names**: `mcp__plugin_<plugin>_<server>__<tool>`; use this in permission rules and hook matchers.
- **Substitution**: path variables and `${user_config.*}` in `command`, `args`, `env` (stdio) and `url`, `headers`, `headersHelper` (remote; `headersHelper` rejects `${user_config.*}`).
- **Bundles**: `"mcpServers": "./servers/db.mcpb"` (or `.dxt`, or an `https://` URL). Bundle settings declared in the bundle's `user_config` are configured via `/plugin` -> Installed -> Configure, or `claude plugin install --config <server>.<key>=<value>` (v2.1.285+).
- **Merging**: `.mcp.json` first, then manifest declarations; same name -> manifest wins.
- **Reload**: on `/reload-plugins`, unchanged servers keep their connection; changed ones reconnect; removed ones disconnect. A reload that changes MCP tools is held unless `--force` (prompt-cache invalidation).
- **claude.ai / Cowork**: local stdio servers do not run on claude.ai; reference a remote `https://` server to reach those users.
- `claude plugin validate` checks MCP entries (v2.1.281+): errors for entries that would be dropped, undeclared `${user_config.KEY}`, invalid remote URLs; warnings for non-loopback `http://`/`ws://` and literal-looking credentials in headers.

See [mcp.md](../claude-code/mcp.md).

## LSP servers

Give Claude diagnostics and code navigation. Declare in `.lsp.json` at the plugin root; the file maps server names directly to configs, with no wrapper.

```json
{
  "gopls": {
    "command": "gopls",
    "args": ["serve"],
    "extensionToLanguage": { ".go": "go" }
  }
}
```

- The plugin configures the connection but does not install the binary; `command` is resolved on the user's `PATH`.
- One server per extension: the first registered wins; others get `LSP server "<name>" is not used for <ext> files`.
- An invalid `.lsp.json` still passes `claude plugin validate`; check the `/plugin` **Errors** tab (`Invalid LSP server config for ".lsp.json"`).
- Log to stderr, never stdout (stdout is protocol only; headers up to 64 KiB, body up to 32 MiB).
- Slow servers: omit `startupTimeout` and raise `requestTimeout`.
- Full field table: [manifest.md](manifest.md#lspservers). Prefer an official code-intelligence plugin when one exists for the language.

## Output styles

Save each style as `output-styles/<name>.md` with `name` and `description` frontmatter (same format as a user output style).

```markdown
---
name: terse
description: Answer in as few words as possible
keep-coding-instructions: true
---

Keep every reply short. Skip preambles and summaries.
```

Appears in `/output-style` as `my-plugin:terse`. The `outputStyles` key **replaces** the folder scan. See [output-styles.md](../claude-code/output-styles.md).

## Themes

Save each theme as `themes/<slug>.json`, in the same format users write in `~/.claude/themes/`.

```json
{
  "name": "Dracula",
  "base": "dark",
  "overrides": {
    "claude": "#bd93f9",
    "error": "#ff5555"
  }
}
```

- Appears in `/theme` under the file's `name`, marked as from the plugin.
- Plugin themes are read-only; editing in `/theme` saves a copy to the user's themes directory.
- Manifest key: `experimental.themes` (replaces `themes/`). A top-level `themes` key still loads with a warning.
- These are terminal color themes. Changing the Desktop app's colors is done with a mod (`$.theme.set`); see [mods.md](mods.md#themes-and-colors).

## Monitors

A monitor is a shell command started in the background that runs for the whole session; what it prints reaches Claude as notifications.

```json
[
  {
    "name": "error-log",
    "command": "tail -F ./logs/error.log",
    "description": "Application error log"
  }
]
```

- File: `monitors/monitors.json`, or `experimental.monitors` (path or inline array; replaces the default).
- `when`: `"always"` (default) or `"on-skill-invoke:<skill>"`.
- Runs in a shell in the session's working directory, with full user permissions, outside the sandbox.
- Does not start with `claude -p`.
- Cannot use `${user_config.*}` and does not receive `CLAUDE_PLUGIN_OPTION_<KEY>`.
- Disabling the plugin mid-session does not stop running monitors.
- On Bedrock/Vertex-style providers or with telemetry/nonessential traffic disabled, requires v2.1.310+.

## Workflows

`workflows/*.js` files: a `meta` export, then a script body that orchestrates subagents. Runs as `/<plugin>:<meta.name>`.

```javascript
export const meta = {
  name: 'audit-routes',
  description: 'Audit every route handler for missing auth checks',
}

const found = await agent('List every .ts file under src/routes/.', {
  schema: { type: 'object', required: ['files'], properties: { files: { type: 'array', items: { type: 'string' } } } },
})

const audits = await pipeline(found.files, file =>
  agent(`Audit ${file} for missing authentication checks.`, { label: file }),
)

return audits.filter(Boolean)
```

The `workflows` key **replaces** the default scan. The workflow script API is documented at https://code.claude.com/docs/en/workflows.

## Channels

A channel lets an outside system (such as a chat app) push messages into a session. In a plugin it is one of the MCP servers plus a `channels` manifest entry binding to it. `server` must match a key in `mcpServers`. See [manifest.md](manifest.md#channels) and the channels reference. Administrators control which channel plugins may push messages with `allowedChannelPlugins` (requires `channelsEnabled: true`).

## Executables

Files in `bin/` at the plugin root are on the Bash tool's `PATH` while the plugin is enabled.

```bash
#!/bin/bash
echo "hello from my-plugin"
```

- `chmod +x bin/<file>`.
- Appended after the user's own `PATH`, so they cannot shadow system commands.
- PowerShell tool finds them outside the sandbox only.
- claude.ai and Cowork refuse to install plugins with a top-level `bin/`.

## User configuration

`userConfig` in the manifest declares values Claude Code asks the user for (masked and stored in the keychain when `sensitive`). Referenced as `${user_config.KEY}` or `CLAUDE_PLUGIN_OPTION_<KEY>`. Full schema: [manifest.md](manifest.md#userconfig).

## Status line

There is **no** plugin component or manifest key for the `statusLine` setting (none is listed in the manifest reference). The custom status line is configured in settings; see [statusline.md](../claude-code/statusline.md). Plugins have two documented alternatives:

- A **mod** can show a persistent line under the prompt with `$.ui.status(text)` (prefixed with `⚠` and the mod's name), or draw a band above the prompt via `ui.render` on `AbovePrompt`. See [mods.md](mods.md).
- A **skill** could instruct Claude to edit the user's `statusLine` setting, but that is an ordinary settings edit, not a plugin feature (**unverified** as a pattern; not described in official docs).

## Memory and rules

A `CLAUDE.md` at the plugin root is **not** loaded as context, and `claude plugin validate` warns about it. To ship instructions, write a skill (loaded on relevance) or use hooks such as `SessionStart`/`UserPromptSubmit` that add context. A mod can also change system prompt sections (`prompt.section`). See [memory-and-rules.md](../claude-code/memory-and-rules.md).

## Settings

Plugins do not ship a `settings.json` that merges into the user's settings (no such component appears in the manifest reference or standard layout). Plugin-related settings keys (`enabledPlugins`, `extraKnownMarketplaces`, `pluginConfigs`, ...) live in the user's, project's, or managed settings; see [marketplaces.md](marketplaces.md#settings-keys) and [settings.md](../claude-code/settings.md).

## Gotchas

- Only `plugin.json` goes inside `.claude-plugin/`; a `skills/` there does not load.
- `commands`, `agents`, `outputStyles`, `workflows`, themes, monitors keys replace the defaults.
- Agent frontmatter `hooks`/`mcpServers`/`permissionMode` are ignored in plugins.
- Hook matchers for the plugin's own MCP tools need the full `mcp__plugin_...` name.
- Monitors and shell-form hooks cannot use `${user_config.*}`.

## Sources

- Add components to a plugin: https://code.claude.com/docs/en/plugins/components
- Plugin manifest reference: https://code.claude.com/docs/en/plugins/manifest-reference
- Mods overview: https://code.claude.com/docs/en/plugins/mods/overview
- Mods API (status, toast): https://code.claude.com/docs/en/plugins/mods/api
- Plugin organization controls (`allowedChannelPlugins`): https://code.claude.com/docs/en/plugins/org
