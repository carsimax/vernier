# Plugin lifecycle

## What it is

This page covers everything that happens to a plugin from development to distribution: loading it locally, validating, installing from a marketplace, scopes, enabling and disabling, updates and versioning, debugging, evals, tagging, and publishing. It also lists every `claude plugin` subcommand and every `/plugin` session form.

## Three layers a plugin passes through

1. **Settings**: which marketplaces are added and which plugins are enabled (`enabledPlugins`, `extraKnownMarketplaces`).
2. **Disk**: `~/.claude/plugins/` holds fetched marketplaces and installed plugin copies.
3. **Session**: plugins load at startup or on `/reload-plugins`.

## Develop and test locally

### Load a plugin for one session

```bash
claude --plugin-dir ./my-plugin                       # a directory
claude --plugin-dir ./my-plugin --plugin-dir ./b.zip  # repeatable; .zip accepted
claude --plugin-dir ./plugins                         # a folder of plugins (v2.1.265+)
claude --plugin-url https://example.com/my-plugin.zip # fetch a .zip at startup
CLAUDE_CODE_PLUGIN_DIRS=/abs/path/a:/abs/path/b claude # when you cannot add a flag
```

- A folder of plugins: a directory with no `.claude-plugin/` and no top-level components; each immediate subfolder with `.claude-plugin/plugin.json` (not starting with `.`) loads. A folder that also has `.claude-plugin/marketplace.json` (but no `plugin.json`) works from v2.1.281; the marketplace file is not read. Subfolders added or removed mid-session load/unload in interactive sessions.
- Session-only plugins appear as `<name>@inline`, take precedence over an installed plugin of the same name, and are hidden from `claude plugin list` unless the same flag precedes the subcommand: `claude --plugin-dir ./my-plugin plugin list`.
- `--plugin-dir` at a marketplace root does not load the plugins under `plugins/` (no error).
- The `userConfig` dialog does not appear with `--plugin-dir`; run `/plugin configure <plugin>` in the session.
- Agent SDK equivalent: the `plugins` option.
- Administrators can reject all of these with `disableSideloadFlags`.

After editing files, run `/reload-plugins` in the session.

### Make a plugin load in every session (skills-directory plugin)

```bash
claude plugin init my-tool                       # creates ~/.claude/skills/my-tool/
claude plugin init my-helper --with skills hooks # also scaffold starter files
```

`init` (alias `new`) flags: `--description <text>`, `--author <name>`, `--author-email <email>`, `--with <components...>` (`skills`, `agents`, `hooks`, `mcp`, `lsp`, `output-style`, `channel`), `-f, --force`. It loads next session as `my-tool@skills-dir`. The root `SKILL.md` runs as `/my-tool`; skills under `skills/` run as `/my-tool:<name>`. Stop it with `claude plugin disable my-tool@skills-dir` or delete the directory. For a repository, create the same layout at `<project>/.claude/skills/<name>/` (subject to a trust check).

### Test through a local marketplace (closest to a real install)

```bash
claude plugin validate ./my-marketplace
claude plugin marketplace add ./my-marketplace
claude plugin install my-first-plugin@my-marketplace
claude plugin list
claude plugin details my-first-plugin
```

Relative-path plugins in a marketplace added from a local path load **in place**: edits take effect at the next session or `/reload-plugins` without a version bump.

## Validate

```bash
claude plugin validate <path> [--strict] [--json]
```

- `<path>`: a plugin directory, a marketplace directory, or a manifest file. A directory with `.claude-plugin/marketplace.json` validates the marketplace (and its plugins). A file not named `plugin.json`/`marketplace.json` is classified by its fields.
- Checks the manifest and the frontmatter of every skill, agent, and command; MCP entries (v2.1.281+); and, for mods, hooks and calls the module makes.
- Exit codes: `0` passed (with or without warnings), `1` failed (or warnings under `--strict`), `2` validator error.
- `--json` fields: `success`, `strict`, `target`, `manifest`, `contents` (per-file `errors`/`warnings`/`notes`, plus `gatingHooks`, `modules`, `wasm` for mods), `provides`, `advice`, `hosts`.
- **Advice** (v2.1.295+): suggests a README install line; never an error.
- Same report in a session: `/plugin validate <path>`.

## Debug

Work through these in order:

1. `claude plugin validate <path>` in the shell.
2. `/reload-plugins` in the session. It prints `Reloaded: N plugins · N skills · N agents · N hooks · N plugin MCP servers · N plugin LSP servers`, plus `N errors during load. Run /plugin for details.` on failure.
3. `/plugin` -> **Installed** tab (components found) and **Errors** tab (load failures such as `commands path not found`, `path escapes plugin directory`, `Invalid LSP server config`).
4. `claude plugin list` (prefix with `--plugin-dir <path>` for session-only plugins); shows `Status: ✔ loaded` or the load error.
5. `claude plugin details <name>`: component inventory and projected token cost.
6. MCP: `/mcp` shows server status.
7. Hooks, LSP, mods: start with `claude --debug` (log at `~/.claude/debug/<session-id>.txt`) or `claude --debug-file <path>`, trigger the event, read the log. For mods, filter the log for the mod's name.

Common failures:

| Symptom | Cause |
| :- | :- |
| `<component> path not found` | Manifest path points at nothing |
| Plugin loads but skills missing | `skills/` inside `.claude-plugin/`, or a `skills` entry points at a file |
| `Default <folder>/ folder is ignored...` | A replacing manifest key is set |
| Hook never fires | Wrong matcher (e.g. server name instead of `mcp__plugin_...`), unquoted path, or name clash with another plugin |
| `userConfig` dialog never appears | Loaded via `--plugin-dir` or installed from the shell |
| `already at the latest version` after new commits | Pinned `version` not bumped |

## Install

### In a session

```text
/plugin                                   # opens Discover tab
/plugin install formatter@my-marketplace  # opens details, then install
/plugin install formatter --marketplace your-org/your-marketplace  # add + install (v2.1.275+)
```

### From the shell

```bash
claude plugin install formatter@my-marketplace                  # user scope by default
claude plugin install formatter@my-marketplace --scope project  # writes .claude/settings.json
claude plugin install formatter --marketplace your-org/your-marketplace  # add + install (v2.1.292+)
claude plugin install formatter@my-marketplace --config api_url=https://api.example.com
```

| Flag | Description |
| :- | :- |
| `-s, --scope <scope>` | `user` (default), `project`, `local` |
| `--config <key=value>` | Set a `userConfig` option; repeatable. `<server>.<key>` sets a bundled MCP server setting (v2.1.285+) |
| `-y, --yes` | Accept a displayed `command`-source / `headersHelper` command (ignored when Claude runs it via Bash) |
| `--accept-command <sha256>` | Accept the displayed command by hash, from a previous `--json` run (v2.1.271+) |
| `--json` | One JSON object on the last stdout line (v2.1.268+) |
| `--marketplace <source>` | Add the marketplace first if needed (v2.1.292+) |

Alias: `claude plugin i`. On a fresh machine where no interactive session has run, the official marketplace is not registered yet; scripts should run `claude plugin marketplace add anthropics/claude-plugins-official` first.

Refresh behaviour before install: `name@marketplace` refreshes that marketplace first (unless local, refreshed in the last 30 s, or nonessential traffic is disabled); a bare `name` via the shell reads cached catalogs only.

### Scopes

| Scope | Settings file | Who gets it |
| :- | :- | :- |
| `user` | `~/.claude/settings.json` | You, every project on this machine |
| `project` | `.claude/settings.json` (committed) | Everyone in the repository (each still installs once per clone) |
| `local` | `.claude/settings.local.json` | You, this repository only |
| `managed` | managed settings | Every user the policy covers (update-only from the CLI) |

Precedence: local > project > user; managed overrides all. The terminal, the desktop app's local sessions, and the VS Code extension share user settings. Cloud sessions do not load local-settings plugins.

## Enable, disable, uninstall, configure

```bash
claude plugin enable formatter               # scope auto-detected: local, project, user
claude plugin disable formatter --scope local  # override a project-enabled plugin for yourself
claude plugin disable --all
claude plugin uninstall formatter@my-marketplace --scope project
claude plugin uninstall formatter --keep-data   # keep ~/.claude/plugins/data/<id>/
claude plugin uninstall formatter --prune -y    # also remove orphaned auto-installed deps
claude plugin configure formatter@my-marketplace                       # show options
claude plugin configure formatter@my-marketplace --values-stdin < values.json
claude plugin prune --dry-run                   # alias: autoremove
```

- `enable`/`disable` exit `1` if already in the goal state (`--json` gives `failureCode: "already_in_goal_state"`).
- `enable` also enables dependencies; fails if one is missing, blocked, or disabled at a higher scope. `disable` fails if another enabled plugin depends on it.
- `uninstall` (aliases `remove`, `rm`) from the last scope deletes stored options, secrets, the data directory, and extracted MCP bundles.
- `restore-set-aside <plugin>@<marketplace> [--discard]` restores options set aside when an organization replaced a marketplace (v2.1.321+).
- A plugin with `defaultEnabled: false` installs but stays off until enabled.
- Disable without uninstalling to stop context cost while keeping the plugin.

## Update and versioning

### Updating

```bash
claude plugin update formatter@my-marketplace   # scope auto-detected (v2.1.281+)
claude plugin marketplace update                 # refresh every catalog; does NOT update installed plugins
claude plugin marketplace update my-marketplace
```

In a session: **Installed** tab -> **Update now**, or **Marketplaces** tab -> **Update marketplace** (updates every plugin from it). There is no single command updating every plugin.

The new version loads next session or after `/reload-plugins`. After a mid-session update, hooks/MCP/LSP keep the old path until reload; monitors need a restart.

### Auto-update

- Runs in interactive sessions after the first message, after a random delay of up to ten minutes.
- Per marketplace: `autoUpdate` in `extraKnownMarketplaces`, else the `/plugin` Marketplaces toggle (`known_marketplaces.json`), else the default (on for official marketplaces except `knowledge-work-plugins` and `first-party-plugins`, on for claude.ai-hosted, off otherwise).
- Disabled by `DISABLE_UPDATES=1`, `DISABLE_AUTOUPDATER=1`, or `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`, unless `FORCE_AUTOUPDATE_PLUGINS=1`.
- Skips plugins whose entry declares `headersHelper`.
- Notification: `Plugin updated: <name> · Run /reload-plugins to apply`.

### Versioning

Resolution order (all source types except `command`):

1. `version` in the plugin's `plugin.json`
2. `version` in the marketplace entry
3. Derived from the source:

| Source type | Derived version |
| :- | :- |
| `github`, `url`, `git-subdir` | Commit SHA, 12 chars (`git-subdir` also hashes the path) |
| `archive` | SHA-256, 12 chars (pin or downloaded digest) |
| Relative path in a git-hosted marketplace | Commit SHA of the installed directory |
| Local directory, no git | `unknown` |
| `npm` | `unknown` |
| `command` | Hash of output, or `<manifest version>-<hash>` |

The version names the cache directory (`cache/<marketplace>/<plugin>/<version>/`). Choose one policy:

- **Explicit versions**: bump `version` in `plugin.json` on every release.
- **Commit tracking**: omit `version` in both manifest and entry; every commit is a new version.

Engine compatibility: with `engines` set, users on an out-of-range Claude Code (v2.1.323+) get the newest compatible tagged release among your five highest tags.

## Reload

```text
/reload-plugins [--force]
```

Applies installs, updates, enable/disable changes, and on-disk edits. Closing the `/plugin` panel with pending changes runs it automatically. A reload that would add/remove plugin MCP servers or the LSP tool (and thus invalidate the prompt cache) is held until `--force`. In non-interactive sessions (desktop app, SDK, `-p`; v2.1.260+) it does not connect/disconnect MCP servers.

## Command reference

### `claude plugin` subcommands

Alias: `claude plugins`. Exit codes: `0` success, `1` failure (`validate` adds `2`; `eval` has its own).

| Subcommand | Aliases | Purpose |
| :- | :- | :- |
| `init <name>` | `new` | Scaffold a skills-directory plugin in `~/.claude/skills/<name>/` |
| `install <plugin>` | `i` | Install from a marketplace |
| `uninstall <plugin>` | `remove`, `rm` | Remove from one scope |
| `enable <plugin>` | | Enable |
| `disable [plugin]` | | Disable (`--all` for every plugin) |
| `update <plugin>` | | Update to the latest version |
| `list` | | Installed, session-only, skills-directory, synced plugins (`--json`, `--available`, `--data-size`) |
| `details <name>` | | Component inventory and projected token cost |
| `configure <plugin>` | | Show or set `userConfig` (v2.1.285+) |
| `restore-set-aside <plugin>@<mkt>` | | Restore/discard set-aside options (v2.1.321+) |
| `prune` | `autoremove` | Remove orphaned auto-installed dependencies |
| `eval [target]` | | Run eval cases (v2.1.269+) |
| `eval init [name]` | | Create an eval suite via an authoring interview |
| `tag [path]` | | Create annotated tag `<name>--v<version>` |
| `test [directory]` | | Run a mod's `*.test.ts`/`*.test.tsx` tests |
| `validate <path>` | | Validate plugin/marketplace |
| `marketplace add <source>` | | Add a marketplace (`--scope`, `--sparse`, `--claudeai`, `--json`) |
| `marketplace list` | | List marketplaces (`--json`) |
| `marketplace remove <name>` | `rm` | Remove (uninstalls its plugins from the last scope) |
| `marketplace update [name]` | | Refresh catalogs |

Run `claude plugin --help` and `claude plugin <subcommand> --help` for the authoritative list for your version.

### `/plugin` in a session

Aliases: `/plugins`, `/marketplace`. Interactive terminal sessions only (not `claude -p`).

| Command | What it does |
| :- | :- |
| `/plugin` | Panel on the **Discover** tab (other tabs: Installed, Built-in, Marketplaces, Errors, Stats where available) |
| `/plugin list [--enabled\|--disabled]` (`ls`) | Print installed plugins inline |
| `/plugin install [<plugin>] [--marketplace <source>]` (`i`) | Discover tab / plugin details |
| `/plugin manage` | Installed tab |
| `/plugin stats` | Stats tab (where `/skill-doctor` is available) |
| `/plugin enable <plugin>` / `disable <plugin>` | Toggle on Installed or Built-in tab |
| `/plugin uninstall <plugin>` | Uninstall |
| `/plugin configure <plugin>` (`config`) | `userConfig` dialog |
| `/plugin validate <path>` | Inline validation report |
| `/plugin tag [path] [--push] [--dry-run] [--force]` | Release tag |
| `/plugin marketplace add\|list\|update\|remove` (`market`) | Manage marketplaces |

Shell-only (no session form): `init`, `update`, `details`, `restore-set-aside`, `prune`, `eval`, `eval init`, `test`.

## Evals: `claude plugin eval`

Officially documented (v2.1.269+; the docs also mention an early-access message). Runs each case several times in an isolated non-interactive session with only the target plugin loaded, and by default also without the plugin, reporting `WITH`, `W/OUT`, and the delta.

```bash
claude plugin eval init           # authoring interview; creates evals/
claude plugin eval                # current directory
claude plugin eval ./my-plugin --runs 5 -j 4 --threshold 0.8 --json results.json
```

Suite layout:

```text
evals/
├── <case>/
│   ├── prompt.md          # frontmatter (runs, max_turns, allowed_tools, ...) + prompt body
│   ├── case.yaml          # optional (scaffold_script, history_file, add_dirs, graders)
│   └── graders/<name>.md  # type: regex | tool_used | tool_order | file_exists | llm | baseline
├── mocks/<server>/<tool>.md
└── results/<timestamp>/   # add to .gitignore
```

Key options: `--runs`, `-j/--concurrency` (1 to 8), `--model`, `--judge-model`, `--ablation none|with-without`, `--threshold` (default `1.0`), `--max-cost-usd`, `--allow-tools`, `--scaffold`, `--trust-plugin` (CI), `--mocks record|off`, `--eval-dir`, `--json`, `--no-publish`. Exit codes: `0` pass, `1` failing case or error, `2` partial run, `130` interrupted, `143` terminated. Runs use your credentials and count against usage.

Mods have a separate test runner: `claude plugin test` (see [mods.md](mods.md#testing)).

## Publish

| Route | Who can install | Auto-updates |
| :- | :- | :- |
| No marketplace (folder, `.zip`, `--plugin-url`) | Whoever you send it to | No |
| Your own marketplace (git repo with `marketplace.json`) | Anyone who can reach the repo | Off by default (user opt-in) |
| Anthropic's directory (claude.ai/directory) | claude.ai, Cowork, and Claude Code via account sync | Yes |

Release checklist (from the official publish page):

1. Choose a permanent kebab-case `name`; use `displayName` for the label.
2. Decide versioning (bump `version` each release, or omit it to track commits).
3. `claude plugin validate --strict ./your-plugin` (drop `--strict` if you omit `version`).
4. Install from a local marketplace and confirm it loads.
5. Fill in `description`, `author`, `homepage`, `repository`, and a root `README.md`.
6. Run `claude plugin eval` if you have a suite.

Tell users:

```bash
claude plugin marketplace add your-org/your-marketplace
claude plugin install deploy-helper@your-marketplace
# or in one step (v2.1.292+)
claude plugin install deploy-helper --marketplace your-org/your-marketplace
```

Tag releases when others depend on version ranges:

```bash
claude plugin tag --dry-run
claude plugin tag --push      # creates <name>--v<version>, checks version agreement, clean tree
```

Submitting to Anthropic's directory requires a paid claude.ai plan and is done at claude.ai/directory/manage; `claude-plugins-official` does not take submissions through the portal. If you maintain a CLI, have your installer print the two install commands, or see the "Recommend your plugin from your CLI" page for in-session hints.

## Trust and security

- Plugins run with your user privileges: hooks, MCP/LSP servers, monitors, `bin/` executables, and mods are all unsandboxed code.
- `/plugin` shows a trust warning before install (organizations may append `pluginTrustMessage`).
- Review before installing: read `plugin.json`, `hooks/hooks.json`, `.mcp.json`, `bin/`, scripts; for mods, `claude plugin validate` lists the hooks and calls.
- Remove a plugin you no longer trust with `claude plugin uninstall`; remove the marketplace to drop all its plugins.
- Organization controls: see [marketplaces.md](marketplaces.md#organization--managed-policy-keys).

## Gotchas

- `claude plugin install` from the shell never prompts for `userConfig`.
- `claude plugin marketplace update` without a name refreshes catalogs but not installed plugins.
- Project-scoped `enabledPlugins` does not download anything; each collaborator installs.
- Before v2.1.281, `claude plugin update` defaulted to user scope.
- `/plugin` is unavailable in `claude -p`.

## Sources

- Install and manage plugins: https://code.claude.com/docs/en/plugins/install
- Plugin commands reference: https://code.claude.com/docs/en/plugins/cli-reference
- Plugin loading reference: https://code.claude.com/docs/en/plugins/loading
- Create a plugin (Develop without a marketplace, Test and debug): https://code.claude.com/docs/en/plugins/create
- Publish and distribute a plugin: https://code.claude.com/docs/en/plugins/publish
- Plugin dependencies: https://code.claude.com/docs/en/plugins/dependencies
- Test plugins with evals: https://code.claude.com/docs/en/plugin-evals
- Plugin security and trust: https://code.claude.com/docs/en/plugins/security
- Troubleshoot plugins: https://code.claude.com/docs/en/plugins/troubleshooting
