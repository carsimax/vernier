# Plugin directory structure

## What it is

A plugin is a directory. Each component type has a default location under the plugin root; the manifest can point elsewhere. This page covers the layout, how manifest keys interact with defaults, the path variables Claude Code provides, naming, and where plugins live on disk once installed.

## Standard layout

| Component | Default location | Contents |
| :- | :- | :- |
| Manifest | `.claude-plugin/plugin.json` | Metadata and configuration. Optional |
| Skills | `skills/` | One `<name>/SKILL.md` per skill. A plugin with `SKILL.md` at its root, no `skills/`, and no `skills` key loads as a single skill |
| Commands | `commands/` | Flat Markdown command files (legacy; prefer `skills/`) |
| Agents | `agents/` | Agent Markdown files. Subfolders become part of the agent name |
| Hooks | `hooks/hooks.json` | Hook configuration (and, for mods, the `modules` key) |
| MCP servers | `.mcp.json` | MCP server definitions |
| LSP servers | `.lsp.json` | LSP server configurations |
| Output styles | `output-styles/` | Output style Markdown files |
| Workflows | `workflows/` | Workflow `.js` files |
| Themes | `themes/` | Theme JSON files |
| Monitors | `monitors/monitors.json` | The monitors array |
| Executables | `bin/` | On the Bash tool's `PATH` while the plugin is enabled |
| Mod types | `types/index.d.ts` | Declarations for a mod's `$.state` and added namespaces |
| Evals | `evals/` | Eval cases for `claude plugin eval` |

```text
deploy-tools/
├── .claude-plugin/
│   └── plugin.json
├── skills/
│   └── deploy/
│       └── SKILL.md
├── commands/
│   └── status.md
├── agents/
│   └── reviewer.md
├── hooks/
│   └── hooks.json
├── monitors/
│   └── monitors.json
├── output-styles/
│   └── terse.md
├── themes/
│   └── dracula.json
├── workflows/
│   └── release-audit.js
├── bin/
│   └── deploy-tool
├── scripts/            # convention only; referenced by hooks via ${CLAUDE_PLUGIN_ROOT}
│   └── format.sh
├── .mcp.json
└── .lsp.json
```

`scripts/` is not a recognized directory; it is a convention. Hooks reference files there by path.

### Files that are not loaded

- A `CLAUDE.md` at the plugin root is **not** loaded as context (`claude plugin validate` warns). Put instructions in a skill.
- Anything inside `.claude-plugin/` other than `plugin.json` (and `marketplace.json` when the directory is also a marketplace) is ignored.
- The plugin root is the plugin's own directory, not `~/.claude/`. A `.mcp.json` at `~/.claude/.mcp.json` does not load as a plugin component.

## How manifest keys combine with defaults

| Behaviour | Keys | Effect |
| :- | :- | :- |
| Replaces | `commands`, `agents`, `outputStyles`, `workflows`, `experimental.themes`, `experimental.monitors` | The default folder is **not** scanned. To keep it, list it: `"commands": ["./commands/", "./extras/"]` |
| Adds | `skills` | `skills/` is still scanned; listed directories load alongside |
| Merges | `hooks`, `mcpServers`, `lspServers` | The default file loads first; manifest declarations merge in (later server names replace earlier ones) |

When a default folder exists and the replacing key is set, `claude plugin list` and `/plugin` warn: `Default <folder>/ folder is ignored because the manifest sets "<key>"`. To avoid it, point the key at a path inside that folder (e.g. `"commands": ["./commands/deploy.md"]`).

Exception: when a marketplace entry whose `source` is the marketplace root lists specific `skills` subdirectories, only those load and the default `skills/` isn't scanned.

## Path rules (summary)

- Relative to the plugin root and starting with `./` (`skills` also accepts `"."`; `mcpServers` also accepts an `https://` bundle URL).
- Must resolve inside the plugin root and must exist.
- Forward slashes only; a backslash is rejected on macOS and Linux.
- Symlinks leading outside the plugin are rejected, except links between plugins in the same marketplace.
- Copied plugins (most marketplace installs) are copied to the cache without files outside the plugin directory, so a script reading `../shared` fails.

Full rules: [manifest.md](manifest.md#path-rules).

## Environment and path variables

| Variable | Resolves to | Use it for |
| :- | :- | :- |
| `${CLAUDE_PLUGIN_ROOT}` | Absolute path of the plugin's installed version | Scripts, binaries, config bundled with the plugin. Changes on every update; never write state here |
| `${CLAUDE_PLUGIN_DATA}` | `~/.claude/plugins/data/<id>/`, created on first reference, kept across updates | `node_modules`, virtualenvs, generated code, caches |
| `${CLAUDE_PROJECT_DIR}` | The project root | Project-local scripts and config |

`<id>` in the data path is the plugin identifier with every character other than a letter, digit, `_`, or `-` replaced by `-`: `my-plugin@my-marketplace` becomes `my-plugin-my-marketplace`. The data directory is deleted when the plugin is uninstalled from its last scope, unless `--keep-data` is passed.

### Where each variable resolves

| Component | `${...}` substituted in | Exported to process environment |
| :- | :- | :- |
| Hook commands | `command` and `args` | `CLAUDE_PLUGIN_ROOT`, `CLAUDE_PLUGIN_DATA`, `CLAUDE_PROJECT_DIR`, `CLAUDE_PLUGIN_OPTION_<KEY>` |
| Monitor commands | `command` | Not exported |
| MCP `stdio` servers | `command`, `args`, `env` | `CLAUDE_PLUGIN_ROOT`, `CLAUDE_PLUGIN_DATA`, `CLAUDE_PROJECT_DIR` |
| MCP `http`/`sse`/`ws` servers | `url`, `headers`, `headersHelper` | n/a |
| LSP servers | `command`, `args`, `env`, `workspaceFolder` | `CLAUDE_PLUGIN_ROOT`, `CLAUDE_PLUGIN_DATA`, `CLAUDE_PROJECT_DIR` |
| Skill, command, agent content | Anywhere in the Markdown body | n/a |

Also available:

- `${user_config.KEY}` and `CLAUDE_PLUGIN_OPTION_<KEY>` for `userConfig` values (see [manifest.md](manifest.md#referencing-values)).
- `${ENV_VAR}` from the environment in monitor commands.
- MCP `headersHelper` processes receive `CLAUDE_PLUGIN_ROOT`, `CLAUDE_CODE_MCP_SERVER_NAME`, and `CLAUDE_CODE_MCP_SERVER_URL`.

The variables are **not** in the environment of commands Claude runs through the Bash tool. In skill/command/agent content, write `${CLAUDE_PLUGIN_ROOT}` in the Markdown body and Claude Code substitutes the literal path when it loads the content.

### Quoting

- Shell-form hook commands and monitor commands: wrap the variable in double quotes so paths with spaces stay one word: `"\"${CLAUDE_PLUGIN_ROOT}\"/scripts/format.sh"`. The validator warns about unquoted uses (unless the hook sets `shell: "powershell"`).
- Exec-form hooks (`command` plus `args`): each element is one argument, no quoting needed.
- On Windows, substituted paths mostly use forward slashes (`C:/Users/...`); they keep backslashes in exec-form hooks and PowerShell hooks.

### Related environment variables (Claude Code level)

| Variable | Effect |
| :- | :- |
| `CLAUDE_CODE_PLUGIN_DIRS` | Absolute plugin paths loaded like `--plugin-dir` (cannot be set from project/local settings) |
| `CLAUDE_CODE_PLUGIN_CACHE_DIR` | Overrides the plugins root (default `~/.claude/plugins`) |
| `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1` | Use HTTPS for `owner/repo` tag lookups |
| `CLAUDE_CODE_PLUGIN_DIR_WATCH` | Mentioned in the mods reference; exact semantics not read here (**unverified**) |
| `DISABLE_UPDATES`, `DISABLE_AUTOUPDATER`, `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` | Turn off plugin auto-update unless `FORCE_AUTOUPDATE_PLUGINS=1` |
| `CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL=1` | Stop auto-registering the official marketplace |

## Naming

| Thing | Name form | Example |
| :- | :- | :- |
| Plugin id | `<plugin>@<marketplace>` | `formatter@acme-tools` |
| Session-only plugin | `<plugin>@inline` | `my-plugin@inline` |
| Skills-directory plugin | `<plugin>@skills-dir` | `my-tool@skills-dir` |
| Built-in plugin | `<plugin>@builtin` | `cc-plugin-agents-md@builtin` |
| Synced from claude.ai | `<plugin>@synced` | |
| Skill | `/<plugin>:<skill-dir>`; frontmatter `name` replaces the last segment | `/my-plugin:review` |
| Command | `/<plugin>:<file>`; subdirectories add segments | `commands/db/migrate.md` -> `/my-plugin:db:migrate` |
| Agent | `<plugin>:<subfolders>:<name>` | `agents/review/security.md` -> `my-plugin:review:security` |
| MCP server | `plugin:<plugin>:<server>` (in `/mcp`) | `plugin:my-plugin:db` |
| MCP tool | `mcp__plugin_<plugin>_<server>__<tool>` | `mcp__plugin_my-plugin_db__query` |
| Mod-registered tool | `mcp__<plugin>__<name>` | `mcp__my-mod__ticket` |
| Output style | `<plugin>:<name>` | `my-plugin:terse` |
| Theme | the file's `name`, marked as from the plugin | `Dracula` |
| Executable | file name in `bin/` | `hello-plugin` |

Plugin names: kebab-case, no spaces, `@`, `:`, or path separators. Marketplace entry names: letters, digits, `.`, `_`, `-`, starting with a letter or digit.

A root `SKILL.md` in a skills-directory plugin is also a personal skill: `~/.claude/skills/my-tool/SKILL.md` runs as `/my-tool`, while `skills/example/SKILL.md` inside it runs as `/my-tool:example`. For a marketplace install of a root-`SKILL.md` plugin, set `name` in frontmatter; otherwise the skill is named after the cache directory.

## Where plugins live on disk

Plugins root: `~/.claude/plugins` (or `CLAUDE_CODE_PLUGIN_CACHE_DIR`).

| Path | Contents |
| :- | :- |
| `cache/<marketplace>/<plugin>/<version>/` | One directory per installed version; `${CLAUDE_PLUGIN_ROOT}` points here |
| `data/<plugin-id>/` | `${CLAUDE_PLUGIN_DATA}` |
| `marketplaces/<name>/` | Clone/download of a remote marketplace |
| `mcpb/` | Extracted MCP bundles (v2.1.324+) |
| `synced/` | Plugins synced from claude.ai (always under `~/.claude/plugins`) |
| `.trash/` | Plugins removed by claude.ai sync |
| `installed_plugins.json`, `known_marketplaces.json` | Install and marketplace records (`known_marketplaces_claudeai.json` for claude.ai-hosted) |
| `flagged-plugins.json` | Plugins flagged as delisted |

Other locations:

- Skills-directory plugins: `~/.claude/skills/<name>/` (personal) or `<project>/.claude/skills/<name>/` (repository), each with `.claude-plugin/plugin.json`. Repository plugins are subject to a trust check.
- Mods written by Claude in a session: `~/.claude/dev-mods/<session-id>/<mod>/`.

In-place vs. copied:

- `--plugin-dir` directories, skills-directory plugins, and relative-path plugins in a marketplace added from a local path load **in place** (edits take effect at the next session or `/reload-plugins`, no version bump needed).
- `command`-source plugins in link mode load in place through links.
- Every other marketplace plugin is **copied** into the cache.

Old version directories get an `.orphaned_at` marker on update/uninstall and are removed 14 days later.

## Gotchas

- `${CLAUDE_PLUGIN_ROOT}` changes on every update. Keep durable state in `${CLAUDE_PLUGIN_DATA}`.
- After a mid-session update, hooks, MCP, and LSP servers keep the old path until `/reload-plugins`; monitors need a restart.
- `bin/` entries come after the user's own `PATH`, so they cannot shadow `git`, `ls`, etc. claude.ai and Cowork refuse plugins with a top-level `bin/`.
- `--plugin-dir` at a marketplace root does not load the plugins under `plugins/` unless it qualifies as a folder of plugins (see [lifecycle.md](lifecycle.md#load-a-plugin-for-one-session)).

## Sources

- Plugin manifest reference (Standard layout, Environment variables): https://code.claude.com/docs/en/plugins/manifest-reference
- Add components to a plugin: https://code.claude.com/docs/en/plugins/components
- Plugin loading reference: https://code.claude.com/docs/en/plugins/loading
- Create a plugin: https://code.claude.com/docs/en/plugins/create
- Mods reference (Files): https://code.claude.com/docs/en/plugins/mods/reference
