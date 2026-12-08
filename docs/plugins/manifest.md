# Plugin manifest: `.claude-plugin/plugin.json`

## What it is

The manifest is the `plugin.json` file inside a plugin's `.claude-plugin/` directory. It carries the plugin's metadata, the `userConfig` values Claude Code prompts the user for, and any component that is defined inline or kept outside its default location.

## Where it lives

```text
<plugin-root>/
└── .claude-plugin/
    └── plugin.json      # only this file goes in .claude-plugin/
```

Every other plugin file (`skills/`, `commands/`, `hooks/`, `.mcp.json`, ...) goes at the plugin root, not inside `.claude-plugin/`. Components saved inside `.claude-plugin/` do not load.

## Is it required?

No. Without a manifest, Claude Code loads the components it finds in the [standard layout](structure.md#standard-layout). The plugin name then comes from the marketplace entry, or from the directory name when loaded with `--plugin-dir`.

Write a manifest when you want metadata, a component outside its default directory, `userConfig`, or an inline component definition. Inside the manifest, `name` is the only required key.

## Fields

In the Type column, "Path" means a string relative to the plugin root that starts with `./`, such as `"./custom/commands"`.

| Field | Type | Required | Description |
| :- | :- | :- | :- |
| `$schema` | String | No | JSON Schema URL for editor autocomplete. Ignored at load time |
| `name` | String | **Yes** | Plugin identifier. Use kebab-case. Every component is namespaced under it. See [name rules](#name) |
| `displayName` | String | No | Name shown in UI in place of `name`. May contain spaces and any casing. Not used for namespacing or lookup. A marketplace entry's `displayName` wins |
| `version` | String | No | Version string (not checked against semver). Setting it pins users to that version until you change it. See [version](#version) |
| `description` | String | No | Short explanation of what the plugin provides; shown in `/plugin` |
| `author` | Object | No | `name` (required), plus optional `email` and `url` |
| `homepage` | String | No | Documentation URL. Must parse as a URL |
| `repository` | String | No | Source repository URL. Not validated |
| `license` | String | No | SPDX identifier such as `MIT` or `Apache-2.0` |
| `keywords` | Array of strings | No | Discovery tags |
| `metadata` | Object | No | Free-form object for your own data. Claude Code doesn't read it |
| `icon` | String | No | Path to an image inside the plugin (e.g. `./logo.png`) for Anthropic's directory listing. Claude Code doesn't read it |
| `documentationUrl` | String | No | `https://` URL for the directory listing. Claude Code doesn't read it |
| `supportUrl` | String | No | `https://` URL for the directory listing. Claude Code doesn't read it |
| `privacyPolicyUrl` | String | No | `https://` URL for the directory listing. Claude Code doesn't read it |
| `termsOfServiceUrl` | String | No | `https://` URL for the directory listing. Claude Code doesn't read it |
| `defaultEnabled` | Boolean | No | Whether the plugin starts enabled when the user hasn't set it in `enabledPlugins`. Default `true`. The marketplace entry's value overrides it |
| `engines` | Object | No | Supported Claude Code versions as a semver range under `claude-code`, e.g. `{ "claude-code": ">=2.1.400" }`. Requires v2.1.323+. Versions v2.0.15 through v2.1.75 reject a manifest containing this key (`Unrecognized key`) |
| `dependencies` | Array of strings or objects | No | Plugins that must be enabled for this one to work. See [dependencies](#dependencies) |
| `network` | Object | No | Hosts the plugin reaches, e.g. `{ "hosts": ["api.example.com"] }`, in `sandbox.network.allowedDomains` syntax. Informational: `claude plugin validate` lists them; it does not allow or block anything. Requires v2.1.328+ |
| `userConfig` | Object | No | Values Claude Code prompts the user for when the plugin is enabled. See [userConfig](#userconfig) |
| `types` | Path | No | A `.d.ts` file declaring a mod's `$.state` values and added `$` namespaces. Default `types/index.d.ts` (v2.1.299+). See [mods.md](mods.md) |
| `channels` | Array of objects | No | Message channels, each bound to one of the plugin's MCP servers. See [channels](#channels) |
| `skills` | Path or array of paths | No | Directories to scan for skills. **Adds to** the default `skills/` scan. `"."` names the plugin root |
| `commands` | Path, array of paths, or object | No | Command `.md` files, directories, or an object map. **Replaces** the default `commands/` scan. See [commands](#commands) |
| `agents` | Path or array of paths | No | Agent `.md` files (directories not accepted). **Replaces** the default `agents/` scan |
| `hooks` | Path, object, or array of either | No | `.json` hook files or inline hook config. **Merged** with `hooks/hooks.json`. See [hooks](#hooks) |
| `mcpServers` | Path, object, or array of either | No | `.json` MCP config files, `.mcpb`/`.dxt` bundles (path or `https://` URL), or inline servers keyed by name. **Merged** with `.mcp.json`; a later name replaces an earlier one |
| `lspServers` | Path, object, or array of either | No | `.json` LSP config files or inline servers keyed by name. **Merged** with `.lsp.json` |
| `outputStyles` | Path or array of paths | No | Output style files or directories. **Replaces** the default `output-styles/` scan |
| `workflows` | Path or array of paths | No | Workflow `.js` files or directories. **Replaces** the default `workflows/` scan |
| `experimental` | Object | No | Container for `themes`, `monitors`, `evals` whose shape may still change |
| `experimental.themes` | Path or array of paths | No | Theme files or directories. **Replaces** `themes/`. A top-level `themes` key still loads, with a validator warning |
| `experimental.monitors` | Path or inline array | No | A `.json` file holding the monitors array, or the array itself. Default `monitors/monitors.json`. A top-level `monitors` key still loads, with a warning |
| `experimental.evals` | Path or array of paths | No | Eval directory when not `evals/`. Only the first entry is used. Not a component path; `./` optional. `claude plugin eval --eval-dir` overrides it |

### Unrecognized fields

- **Top level**: an unknown key is stripped and the plugin loads; `claude plugin validate` warns.
- **Strict objects**: `userConfig` options, `channels` entries, `lspServers` configs, and `monitors` entries are strict. An unknown key inside one is an **error** and the plugin does not load.

## Field details

### `name`

- Non-empty; no spaces, `@`, `:`, path separators, control characters, or bidirectional-formatting characters. Use kebab-case (non-kebab-case is a validator warning).
- Namespacing: an agent `reviewer` in plugin `deploy-tools` is `deploy-tools:reviewer`.
- Treat it as permanent. Users install, enable, and configure by `name@marketplace`; a rename is a different plugin to existing installs (use the marketplace `renames` map; see [marketplaces.md](marketplaces.md#renames-and-removals)).
- Reserved-name checks (case-insensitive, separator runs collapsed):

| Name pattern | Result |
| :- | :- |
| Starts with `claude-`, `anthropic-`, `anthropics-`, or `cc-plugin-` | Error |
| Is `claude`, `anthropic`, `anthropics`, `claude-code`, or `claude-mods` | Error |
| Puts `official` beside `claude` or `anthropic` (e.g. `official-claude-tools`) | Error |
| Has `claude`, `anthropic`, or `anthropics` as a whole word elsewhere (e.g. `mcp-for-claude`) | Warning |

`claude plugin init` and `claude plugin tag` refuse names that draw the error; Claude Code still installs and loads such a plugin.

### `version`

- Free-form string, not semver-checked.
- Resolution order for a marketplace-installed plugin: manifest `version` first, then the marketplace entry `version`, then a value derived from the source (git commit SHA, archive digest, ...). See [lifecycle.md](lifecycle.md#versioning).
- If you set `version` and push new commits without changing it, `claude plugin update` reports `already at the latest version` and users keep the old copy. Either bump `version` on every release, or omit it in a git-hosted marketplace so the commit SHA is the version.
- Not applied for: `command`-source plugins, plugins from a marketplace hosted on claude.ai, and plugins loaded in place from a marketplace added from a local path.

### `defaultEnabled`

- Default `true`. Overridden by the marketplace entry's value.
- When a user installs a plugin that starts enabled, the marketplace plugins it depends on also start enabled, even if they set `defaultEnabled: false`.
- Once a user's `enabledPlugins` entry is written, it persists across updates; changing `defaultEnabled` later does not affect existing users.

### `dependencies`

Each entry is one of:

- `"name"`: resolved in this plugin's own marketplace, any version
- `"name@marketplace"`: resolved in another marketplace
- `{ "name": "...", "version": "~2.1.0", "marketplace": "..." }`: `name` required; `version` is a semver range (`~2.1.0`, `^2.0`, `>=1.4`, `=2.1.0`); `marketplace` optional

```json
{
  "name": "deploy-kit",
  "version": "3.1.0",
  "dependencies": [
    "audit-logger",
    { "name": "secrets-vault", "version": "~2.1.0" }
  ]
}
```

Notes:

- Ranges resolve against git tags named `<plugin-name>--v<version>` (create with `claude plugin tag`).
- A range does not match pre-releases unless you opt in (e.g. `^2.0.0-0`).
- Cross-marketplace dependencies require the declaring marketplace to list the other marketplace in `allowCrossMarketplaceDependenciesOn`.
- For mods, a mod runs before the mods it lists under `dependencies`.

### `commands`

A path, an array of paths, or an object map. In the object map, each key becomes the command name after the plugin prefix (`"about"` in `deploy-tools` runs as `/deploy-tools:about`). Each value sets **exactly one** of `source` or `content`.

| Field | Type | Description |
| :- | :- | :- |
| `source` | string | Path to the command's Markdown file |
| `content` | string | Inline Markdown body, instead of `source` |
| `description` | string | Description shown for the command |
| `argumentHint` | string | Hint shown after the command name, e.g. `[file]` |
| `model` | string | Default model for the command |
| `allowedTools` | array of strings | Tools the command may use without prompting |

```json
{
  "commands": {
    "status": { "source": "./commands/status.md", "argumentHint": "[env]" },
    "about": { "content": "Explain what this plugin provides." }
  }
}
```

### `hooks`

Takes a `.json` file path, an inline hooks object (same shape as `hooks` in `settings.json`), or an array mixing both. Merged with `hooks/hooks.json` when it exists.

- A hooks **file** wraps the event map in a top-level `"hooks"` key. A file with only the bare event map fails to load.
- An **inline** object is the event map itself, without the wrapper.

```json
{
  "hooks": [
    "./config/extra-hooks.json",
    {
      "PostToolUse": [
        {
          "matcher": "Write|Edit",
          "hooks": [
            { "type": "command", "command": "\"${CLAUDE_PLUGIN_ROOT}\"/scripts/format.sh" }
          ]
        }
      ]
    }
  ]
}
```

### `mcpServers`

| Shape | Example | Behaviour |
| :- | :- | :- |
| `.json` file path | `"./mcp/servers.json"` | Read as an `mcpServers` map |
| MCP bundle path | `"./bundle.mcpb"` | Extracts the `.mcpb`/`.dxt` bundle under `~/.claude/plugins/mcpb/` and reads its server config |
| MCP bundle URL | `"https://example.com/server.mcpb"` | Downloads, extracts, reads |
| Inline map | `{ "deploy-api": { "command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/server.js"] } }` | Server configs keyed by name |

`.mcp.json` at the root loads first, then each declared shape in order; a later server name replaces an earlier one. A bundle path/URL must end in `.mcpb` or `.dxt`. A bundled server's name comes from its bundle manifest; a bundled server with a required `user_config` setting and no saved value does not start.

### `lspServers`

`.lsp.json` loads first, then each declared config. Each server config is **strict**:

| Field | Required | Description |
| :- | :- | :- |
| `command` | Yes | Language server binary (from the user's `PATH`). No spaces unless it starts with `/`; arguments go in `args` |
| `extensionToLanguage` | Yes | Map of extension (starting with `.`) to LSP language id; at least one entry |
| `args` | No | Arguments |
| `transport` | No | `stdio` (default) or `socket`. `socket` is accepted but every server runs over stdio |
| `env` | No | Environment variables |
| `initializationOptions` | No | Sent in the initialize request |
| `settings` | No | Sent via `workspace/didChangeConfiguration` |
| `workspaceFolder` | No | Workspace folder path |
| `startupTimeout` | No | ms to wait for the initialize answer (positive integer). Unset = wait indefinitely |
| `shutdownTimeout` | No | ms for graceful shutdown. Default `60000` (v2.1.333+) |
| `requestTimeout` | No | ms per request. Default `60000` (v2.1.288+) |
| `restartOnCrash` | No | Default `true` |
| `maxRestarts` | No | Restart attempts, zero or more (three by default per the components page) |
| `diagnostics` | No | Push diagnostics into context after edits. Default `true` |

### `experimental.monitors`

Each entry is **strict**:

| Field | Required | Description |
| :- | :- | :- |
| `name` | Yes | Unique within the plugin |
| `command` | Yes | Shell command run as a persistent background process in the session working directory |
| `description` | Yes | Shown in the task panel and notifications |
| `when` | No | `"always"` (default: session start and plugin reload) or `"on-skill-invoke:<skill>"` |

Monitor commands cannot reference `${user_config.*}`, and do not receive `CLAUDE_PLUGIN_OPTION_<KEY>`.

## `userConfig`

Declares values Claude Code prompts the user for when the plugin is enabled. Keys are identifiers (letters, digits, underscores; cannot start with a digit). Each option is **strict**:

| Field | Required | Description |
| :- | :- | :- |
| `type` | Yes | `string`, `number`, `boolean`, `directory`, or `file` |
| `title` | Yes | Label in the configuration dialog |
| `description` | Yes | Help text beneath the field |
| `required` | No | If `true`, empty values are not accepted |
| `default` | No | String, number, boolean, or array of strings |
| `options` | No | For non-`multiple`, non-`sensitive` `string`: fixed list shown as a picker in `/config`. Each label 1 to 64 characters. Requires v2.1.271+ (older versions cannot load the plugin) |
| `multiple` | No | For `string`: allow an array of strings |
| `sensitive` | No | Mask input and store in secure storage instead of `settings.json` |
| `min` / `max` | No | Bounds for `number` |

```json
{
  "userConfig": {
    "api_endpoint": {
      "type": "string",
      "title": "API endpoint",
      "description": "Your team's API endpoint"
    },
    "api_token": {
      "type": "string",
      "title": "API token",
      "description": "API authentication token",
      "sensitive": true
    },
    "tone": {
      "type": "string",
      "title": "Tone",
      "description": "Voice for generated replies",
      "options": ["neutral", "warm", "formal"],
      "default": "neutral"
    }
  }
}
```

### Storage

- Non-sensitive values: `pluginConfigs["<plugin>@<marketplace>"].options` in user settings (`~/.claude/settings.json`). Project and local entries are ignored, so a cloned repository cannot supply them.
- Sensitive values: the platform's secure store (macOS Keychain, falling back to `~/.claude/.credentials.json`).
- Every option except `sensitive` and `multiple` also appears as a row in `/config` (v2.1.269+).

### When the dialog appears

The dialog opens for unset options when the user installs the plugin in `/plugin`, runs `/plugin install <plugin>@<marketplace>` in a session, or enables it from the **Installed** tab. `/plugin configure <plugin>@<marketplace>` reopens it. The shell command `claude plugin install` never prompts; use `--config KEY=VALUE` or `claude plugin configure --values-stdin`. `--plugin-dir` loading does not show it either.

### Referencing values

- `${user_config.KEY}`: substituted in MCP server config, LSP server config, exec-form hook `args`, and skill and agent content (in skill/agent content only non-sensitive values; a sensitive one becomes a placeholder).
- `CLAUDE_PLUGIN_OPTION_<KEY>` (uppercased): exported to hook processes for every option.
- Rejected in fields that run through a shell: shell-form hook `command`, monitor `command`, and MCP `headersHelper`. Use exec-form hooks with `args`, or read `CLAUDE_PLUGIN_OPTION_<KEY>` from the environment.
- In a mod, `register(on, options)` receives the values with defaults filled in.

## `channels`

Declares message channels (e.g. a chat-app bridge), each bound to one of the plugin's MCP servers. Each entry is **strict**:

| Field | Required | Description |
| :- | :- | :- |
| `server` | Yes | Key of an MCP server in this plugin's `mcpServers` |
| `displayName` | No | Dialog title. Defaults to the server name |
| `userConfig` | No | Same shape as top-level `userConfig`; values substitute into `${user_config.KEY}` in the server's `env` |

```json
{
  "name": "my-plugin",
  "mcpServers": {
    "telegram": {
      "command": "node",
      "args": ["${CLAUDE_PLUGIN_ROOT}/server.js"],
      "env": { "BOT_TOKEN": "${user_config.bot_token}" }
    }
  },
  "channels": [
    {
      "server": "telegram",
      "displayName": "Telegram",
      "userConfig": {
        "bot_token": {
          "type": "string",
          "title": "Bot token",
          "description": "Telegram bot token",
          "sensitive": true
        }
      }
    }
  ]
}
```

## Path rules

- Every component path is relative to the plugin root and **must start with `./`**. `commands/foo.md` fails validation.
- Exceptions: `skills` also accepts `"."` (plugin root); `mcpServers` also accepts an `https://` bundle URL.
- **Containment**: a path that resolves outside the plugin root (via `..` or a symlink leading out) does not load: `<component> path escapes plugin directory: <path>`. The validator reports `Path contains ".." which could be a path traversal attempt`.
- **Existence**: a missing path does not load: `<component> path not found: <path>`.
- On macOS and Linux a path containing a backslash is rejected; always use forward slashes.
- `agents` entries must be `.md` files; `skills` entries must be directories.

How each key combines with its default location (see [structure.md](structure.md#how-manifest-keys-combine-with-defaults)):

| Behaviour | Keys |
| :- | :- |
| Replaces the default | `commands`, `agents`, `outputStyles`, `workflows`, `experimental.themes`, `experimental.monitors` |
| Adds to the default | `skills` |
| Merges with the default file | `hooks`, `mcpServers`, `lspServers` |

## Examples

### Minimal

```json
{
  "name": "my-plugin"
}
```

### Typical

```json
{
  "name": "my-plugin",
  "version": "1.0.0",
  "description": "Review, formatting, and database tools for this team",
  "author": { "name": "Your Name", "email": "you@example.com" },
  "homepage": "https://example.com/my-plugin",
  "repository": "https://github.com/example/my-plugin",
  "license": "MIT",
  "keywords": ["review", "formatting"]
}
```

### Full (from the official reference)

```json
{
  "name": "deploy-tools",
  "displayName": "Deploy Tools",
  "version": "1.2.0",
  "description": "Deployment commands, a review agent, and a status monitor",
  "author": { "name": "Example Team", "email": "dev@example.com", "url": "https://example.com" },
  "homepage": "https://example.com/docs/deploy-tools",
  "repository": "https://github.com/example/deploy-tools",
  "license": "MIT",
  "keywords": ["deployment", "ci"],
  "defaultEnabled": true,
  "dependencies": ["secrets-vault"],
  "metadata": { "catalogId": "cat-123" },
  "skills": ["./extra-skills/"],
  "commands": {
    "status": { "source": "./commands/status.md", "description": "Show the current deployment status" },
    "about": { "content": "Explain what the deploy-tools plugin provides.", "description": "Describe this plugin" }
  },
  "agents": ["./agents/reviewer.md"],
  "hooks": "./config/extra-hooks.json",
  "mcpServers": {
    "deploy-api": { "command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/server.js"] }
  },
  "lspServers": "./.lsp.json",
  "outputStyles": "./styles/",
  "experimental": {
    "themes": "./themes/",
    "monitors": "./config/monitors.json"
  },
  "userConfig": {
    "api_token": {
      "type": "string",
      "title": "API token",
      "description": "Token for the deployment API",
      "sensitive": true
    }
  }
}
```

## Marketplace entries and the manifest

A marketplace entry accepts every manifest field except the directory listing fields (`icon`, `documentationUrl`, `supportUrl`, `privacyPolicyUrl`, `termsOfServiceUrl`), plus its own (`source`, `strict`, `category`, `tags`, `relevance`, `headers`, `headersHelper`). Precedence:

- No `plugin.json`: the entry **is** the manifest.
- `plugin.json` present, `strict` unset/`true`: entry `commands`, `agents`, `skills`, `outputStyles`, `themes` are appended; entry `hooks` matchers replace the manifest's per event. Entry `mcpServers`, `lspServers`, `userConfig`, `channels` don't apply.
- `plugin.json` present, `strict: false`: any component field in the entry is a conflict (`Plugin <name> has conflicting manifests`).
- `defaultEnabled` and display fields (`displayName`, `description`, `author`, `homepage`, `repository`, `license`, `keywords`): entry wins.
- `version`: manifest wins.
- `name`: if they differ, `enabledPlugins` uses the entry name; components are namespaced under the manifest name. Keep them the same.

See [marketplaces.md](marketplaces.md).

## Validation

```bash
claude plugin validate ./my-plugin          # Validation passed / passed with warnings / failed
claude plugin validate ./my-plugin --strict # warnings become failures (CI)
claude plugin validate ./my-plugin --json   # machine-readable report (v2.1.259+)
```

Exit codes: `0` pass, `1` fail (or warning under `--strict`), `2` validator error. Warnings include unknown top-level fields, non-kebab-case `name`, missing `version`/`description`/`author`, a `CLAUDE.md` at the plugin root (not loaded as context), and unquoted `${CLAUDE_PLUGIN_ROOT}` in shell-form hooks. Errors include type mismatches, missing or escaping paths, unknown keys inside strict objects, and invalid MCP entries (v2.1.281+).

## Gotchas

- Only `plugin.json` goes in `.claude-plugin/`.
- Setting `commands`/`agents`/`outputStyles` replaces the default folder scan; list `./commands/` explicitly to keep it. Otherwise `/plugin` warns `Default <folder>/ folder is ignored because the manifest sets "<key>"`.
- A pinned `version` that you forget to bump means no updates reach users.
- `engines` and `options` break older Claude Code versions entirely.
- A `CLAUDE.md` at the plugin root is never loaded; put instructions in a skill.
- `$schema` exists as a field but the docs do not publish a schema URL; none is given here.

## Sources

- Plugin manifest reference: https://code.claude.com/docs/en/plugins/manifest-reference
- Add components to a plugin: https://code.claude.com/docs/en/plugins/components
- Plugin dependencies: https://code.claude.com/docs/en/plugins/dependencies
- Marketplace reference: https://code.claude.com/docs/en/plugins/marketplace-reference
- Settings reference (`pluginConfigs`, `enabledPlugins`): https://code.claude.com/docs/en/settings-reference
- Plugin commands reference (`validate`): https://code.claude.com/docs/en/plugins/cli-reference
