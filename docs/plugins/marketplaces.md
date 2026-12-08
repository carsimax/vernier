# Plugin marketplaces

## What it is

A marketplace is a catalog: a repository or directory containing `.claude-plugin/marketplace.json`, which lists plugins and where to fetch each one. It is not a hosted store. Users add a marketplace once, then install plugins by id: `plugin-name@marketplace-name`.

Two different "source" objects exist:

- A **plugin source** (inside `marketplace.json`) says where to fetch one plugin.
- A **marketplace source** (in settings, or built by `claude plugin marketplace add`) says where to fetch the `marketplace.json` itself.

A plugin marketplace is not Claude Marketplace (claude.com/marketplace, a website).

## Where it lives

```text
my-marketplace/                  # marketplace root
├── .claude-plugin/
│   └── marketplace.json
└── plugins/
    └── my-first-plugin/
        ├── .claude-plugin/plugin.json
        └── skills/...
```

Relative plugin sources resolve from the marketplace root (the directory containing `.claude-plugin/`), not from `.claude-plugin/`. If the file is elsewhere in the repository, users must declare it via `extraKnownMarketplaces` with `path` set, because `marketplace add` has no option for it.

## `marketplace.json` top-level fields

`name`, `owner`, and `plugins` are required. Unknown keys are ignored at load time (validator warns).

| Field | Type | Description |
| :- | :- | :- |
| `name` | string | **Required.** Letters, digits, `.`, `_`, `-`, starting with a letter or digit, no `..`. Typed after `@` in plugin ids. One marketplace per name per user. See [reserved names](#reserved-names) |
| `owner` | object | **Required.** `name` required; `email`, `url` optional |
| `plugins` | array | **Required.** [Plugin entries](#plugin-entries). Each validated independently |
| `$schema` | string | Editor autocomplete; ignored |
| `description` | string | Shown to users; validator warns if missing |
| `version` | string | Marketplace manifest version |
| `metadata.description`, `metadata.version` | string | Alternate location for the two above |
| `metadata.pluginRoot` | string | Directory under which bare plugin source names resolve |
| `forceRemoveDeletedPlugins` | boolean | When `true`, plugins removed from `plugins` are uninstalled on users' machines |
| `allowCrossMarketplaceDependenciesOn` | array of strings | Marketplaces whose plugins may be installed as dependencies |
| `renames` | object | Former plugin name -> current name, or `null` for removed |

## Plugin entries

`name` and `source` are required. An entry also accepts every `plugin.json` field except the directory-listing fields (`icon`, `documentationUrl`, `supportUrl`, `privacyPolicyUrl`, `termsOfServiceUrl`).

| Field | Type | Description |
| :- | :- | :- |
| `name` | string | **Required.** Letters, digits, `.`, `_`, `-`; starts alphanumeric. Typed before `@` when installing, even if `plugin.json` says otherwise |
| `source` | string or object | **Required.** See [plugin sources](#plugin-sources) |
| `description` | string | Shown in `/plugin` |
| `version` | string | If `plugin.json` also sets `version`, `plugin.json` wins (validator warns) |
| `category` | string | Free-form category |
| `tags` | array of strings | Free-form search tags |
| `strict` | boolean | Default `true`. See [strict mode](#strict-mode) |
| `relevance` | object | Signals for when Claude Code suggests the plugin (`topic`, `signals`) |
| `dependencies` | array | Same syntax as in `plugin.json` |
| `engines` | object | `{ "claude-code": ">=2.1.0" }`. v2.1.323+. Versions v2.0.15 to v2.1.75 reject the **whole** marketplace file if any entry has it |
| `defaultEnabled` | boolean | Default `true`. Entry wins over `plugin.json` |
| `displayName` | string | UI label |
| `metadata` | object | Free-form; not read |
| `headers` | object | HTTP headers for downloading this entry's `archive` (v2.1.238+) |
| `headersHelper` | string | Command printing download headers as one JSON object; entry must be `"strict": false` (v2.1.238+) |

Entry `mcpServers`, `lspServers`, `userConfig`, and `channels` apply only when the plugin has no `plugin.json`. Entry `hooks` must be an inline object (a path or array errors at load time with `not yet supported in a marketplace entry`, though validation passes).

Display fields (`displayName`, `description`, `author`, `homepage`, `repository`, `license`, `keywords`): the entry's value wins when set. Before install, Claude Code can read `plugin.json` only for relative-path sources.

### Strict mode

| `strict` | `plugin.json` | Entry component fields | Result |
| :- | :- | :- | :- |
| any | absent | any | The entry is the manifest |
| `true` (default) | present | any | `plugin.json` is authoritative; entry `commands`, `agents`, `skills`, `outputStyles`, `themes` are appended; entry `hooks` matchers replace the manifest's per event |
| `false` | present | none | `plugin.json` is the manifest |
| `false` | present | one or more | Conflict: `Plugin <name> has conflicting manifests: both plugin.json and marketplace entry specify components` |

## Plugin sources

| Type | Fields | Notes |
| :- | :- | :- |
| Relative path | the string | Directory inside the marketplace, from the marketplace root. Must start with `./` (or `"."` alone, or a bare name under `metadata.pluginRoot`). No `..`; forward slashes only |
| `github` | `repo`, `ref`, `sha` | `owner/repo` |
| `url` | `url`, `ref`, `sha` | Any git URL (`https://`, `http://`, `file://`, `git@`); `.git` suffix optional |
| `git-subdir` | `url`, `path`, `ref`, `sha` | One subdirectory via sparse/partial clone; `url` accepts `owner/repo` |
| `npm` | `package`, `version`, `registry` | Fetched with the user's npm client; install scripts never run |
| `archive` | `url`, `sha256` | HTTPS zip; plugin root at the top or one level down. `sha256` pin enforced |
| `command` | `command`, `timeout`, `mode` | A command on the user's machine prints the plugin directory path |

Shared fields for git types: `ref` (branch or tag; default branch if omitted) and `sha` (full 40-char lowercase commit; checked out when both are set).

```json
{ "name": "formatter", "source": "./plugins/formatter" }
```

```json
{
  "name": "formatter",
  "source": { "source": "github", "repo": "your-org/formatter", "ref": "v2.0.0", "sha": "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0" }
}
```

```json
{ "name": "formatter", "source": { "source": "url", "url": "https://gitlab.example.com/your-group/formatter.git", "ref": "main" } }
```

```json
{ "name": "formatter", "source": { "source": "git-subdir", "url": "https://github.com/your-org/monorepo.git", "path": "tools/formatter" } }
```

```json
{ "name": "formatter", "source": { "source": "npm", "package": "@scope/formatter", "version": "^2.0.0", "registry": "https://npm.example.com" } }
```

```json
{
  "name": "formatter",
  "source": {
    "source": "archive",
    "url": "https://artifacts.example.com/formatter-2.0.0.zip",
    "sha256": "6bfa50e3d2e00c052b46abe51fff89346ac803e45771f76dcf6df1ab74cca5e1"
  }
}
```

```json
{ "name": "formatter", "source": { "source": "command", "command": "my-tool claude-plugin-path", "timeout": 120 } }
```

### Source-specific rules

- **Relative paths** resolve only when Claude Code has the marketplace's files: works for `github`, `git`, `file`, `directory` marketplace sources; not for `url` (only `marketplace.json` is fetched) and rejected for `settings`.
- **Git submodules** (v2.1.295+): only submodules holding plugin files are fetched; `--sparse`/`sparsePaths` fetches none.
- **npm**: refuses git addresses, `file:` paths, `npm:` aliases, tarballs on github.com/gitlab.com/etc. (except GitLab's npm registry API), and `http` tarballs/registries other than the user's default registry. If a supported lockfile is present, dependencies install in a separate step with scripts disabled.
- **archive**: `https://` only; no loopback, link-local, or cloud-metadata hosts.
- **command**: printable ASCII, at most 500 characters, no run of 4+ spaces; shown to the user for acceptance. Runs via `sh` (or `cmd.exe`) from the home directory; must print one absolute path and exit 0 within `timeout` (1 to 600 s, default 60). `mode`: `copy` (default; copied into cache, version from hash; 256 MiB / 20,000 entries limit) or `link` (loaded in place; not on Windows; must include `node_modules`). Re-runs on install/update and once per session in the background. Admins disable with `disableCommandPluginSources`.

## Marketplace sources

| Type | Fields | `claude plugin marketplace add` input |
| :- | :- | :- |
| `github` | `repo`, `ref`, `path`, `sparsePaths` | `owner/repo`, `owner/repo#ref`, `owner/repo@ref` |
| `git` | `url`, `ref`, `path`, `sparsePaths` | `user@host:path[#ref]`; `http(s)` URL ending `.git`, containing `/_git/`, or a github.com/gitlab.com repo URL |
| `url` | `url`, `headers`, `headersHelper` | Any other `http(s)` URL (fetched as `marketplace.json`) |
| `file` | `path` | Path to a `.json` file (read in place; root is two levels up) |
| `directory` | `path` | Path to a directory |
| `settings` | `name`, `plugins`, `owner` | Not produced by the CLI; an inline catalog in settings (each plugin's `source` must be an object type) |
| `npm` | `package` | Not produced; fails to load (`NPM marketplace sources not yet implemented`) |
| `hostPattern`, `pathPattern`, `skills-dir` | | Policy lists only (`strictKnownMarketplaces`, `blockedMarketplaces`) |

- `path` (github/git): location of the marketplace file inside the repo; default `.claude-plugin/marketplace.json`.
- `ref` may be a full commit SHA (v2.1.324+), refused for reserved names. Pin to a reviewed SHA to keep refreshes from moving.
- `skipLfs` is accepted and has no effect.

## Hosting

| Host | Users run | Users need |
| :- | :- | :- |
| GitHub | `/plugin marketplace add your-org/your-marketplace` | `git`; access for private repos |
| Other git host | `/plugin marketplace add https://gitlab.example.com/team/plugins.git` | `git`; full URL (`owner/repo` always means github.com) |
| Hosted `marketplace.json` URL | `/plugin marketplace add https://plugins.example.com/marketplace.json` | HTTPS access; no relative-path entries possible |
| Shared filesystem directory | `/plugin marketplace add /Volumes/shared/claude-plugins` | Read access |

- Pin a branch/tag with `#<ref>`.
- Private repositories: anyone who can clone can install. For hosts needing auth headers, use `url` sources with `headers`/`headersHelper`.
- **Release channels**: two marketplaces with different `name`s pointing at different refs (e.g. `stable-tools` -> `ref: stable`, `latest-tools` -> `ref: latest`).
- **Publishing from the plugin's own repo**: put `marketplace.json` beside `plugin.json` with one entry `{ "name": "<same as plugin.json>", "source": "./" }`.

### Renames and removals

Never change a published plugin's `name`. If unavoidable, add `renames` (append-only; chains followed from the oldest name):

```json
{
  "name": "your-marketplace",
  "owner": { "name": "Your Org" },
  "plugins": [{ "name": "code-formatter", "source": "./plugins/code-formatter" }],
  "renames": { "formatter": "code-formatter", "legacy-linter": null }
}
```

Renamed entries are rewritten in users' `enabledPlugins` and `pluginConfigs` (not managed settings). `forceRemoveDeletedPlugins: true` uninstalls removed plugins on users' machines.

## Settings keys

### `extraKnownMarketplaces` (alias `additionalMarketplaces`, v2.1.232+)

Registers marketplaces by name so people who open the repository (or everyone under managed settings) get them without adding manually. Scope: any settings file; project/local entries are honoured only after the workspace trust dialog is accepted.

```json
{
  "extraKnownMarketplaces": {
    "acme-tools": {
      "source": { "source": "github", "repo": "acme-corp/claude-plugins" },
      "autoUpdate": true
    },
    "security-plugins": {
      "source": { "source": "git", "url": "https://git.example.com/security/plugins.git", "ref": "main" }
    }
  }
}
```

- `autoUpdate` default: on for most official Anthropic marketplaces, off for third-party.
- Same-name entries in multiple files: the highest-precedence entry is used whole (no field merging, since v2.1.228).

To register a marketplace for a repository from the CLI: `claude plugin marketplace add your-org/your-marketplace --scope project`, then commit `.claude/settings.json`.

### `enabledPlugins`

Map of `plugin-name@marketplace-name` to boolean.

```json
{
  "enabledPlugins": {
    "code-formatter@team-tools": true,
    "deployment-tools@team-tools": true,
    "experimental-features@personal": false
  }
}
```

Precedence (lowest to highest): `--add-dir` settings, user (`~/.claude/settings.json`), project (`.claude/settings.json`), local (`.claude/settings.local.json`), `--settings` flag, managed. Managed `true` force-enables and `false` blocks at every scope and hides the plugin. Enabling in project settings does not install the plugin; each collaborator still installs it. To opt out of a project-enabled plugin, set `false` in `.claude/settings.local.json` (user settings cannot override project).

### `pluginConfigs`

Non-sensitive `userConfig` answers keyed by plugin id; user or managed scope only.

```json
{ "pluginConfigs": { "deployer@acme-tools": { "options": { "api_endpoint": "https://api.example.com" } } } }
```

### Organization / managed policy keys

| Key | What it enforces |
| :- | :- |
| `strictKnownMarketplaces` (alias `allowedMarketplaces`) | Allowlist of marketplace sources. `[]` blocks every source including the official one. `repo: "owner/*"` (v2.1.223+), `hostPattern`, `pathPattern`, `skills-dir` allowed here |
| `blockedMarketplaces` | Blocklist, checked before the allowlist |
| `enabledPlugins` (managed) | Force-enable or block |
| `syncClaudeAiPlugins` | `false` stops loading plugins synced from claude.ai |
| `disableSideloadFlags` | Rejects `--plugin-dir`, `--plugin-url`, `CLAUDE_CODE_PLUGIN_DIRS`, Agent SDK `plugins`, and more |
| `disableCommandPluginSources` | Blocks `command` sources |
| `allowManagedHooksOnly` | Restricts which hooks run |
| `allowManagedPermissionRulesOnly` | Ignores plugin skills'/commands' `allowed-tools` |
| `strictPluginOnlyCustomization` | Blocks skills/agents/hooks/MCP from user and project sources (`true` or a subset array) |
| `pluginSuggestionMarketplaces` | Marketplaces whose plugins may be suggested |
| `pluginTrustMessage` | Text appended to the install trust warning |
| `allowedChannelPlugins` | Plugins allowed to push channel messages |
| `prependPlugins` / `appendPlugins` | Order of the organization's mods (see [mods.md](mods.md)) |

```json
{
  "strictKnownMarketplaces": [
    { "source": "github", "repo": "your-org/*" },
    { "source": "hostPattern", "hostPattern": "^git\\.example\\.com$" }
  ]
}
```

## Trust

- Marketplace tiers by name: **official** (`claude-plugins-official`, `claude-code-plugins`, `claude-code-marketplace`, `anthropic-marketplace`, `anthropic-plugins`, `agent-skills`, `anthropic-agent-skills`, `life-sciences`, `knowledge-work-plugins`, `claude-for-legal`, `claude-for-financial-services`, `financial-services-plugins`, `first-party-plugins`, `claude-tag-plugins`), **community** (`claude-community`, `claude-plugins-community`, `healthcare`), **third-party** (everything else). Official and community names are only accepted from `github.com/anthropics/` sources; otherwise the marketplace is refused as an untrusted source.
- Claude Code adds `claude-plugins-official` on the first interactive terminal session unless policy blocks it.
- Whatever the tier, a plugin can run code with your user privileges. `/plugin` shows a trust warning before install.
- `archive` entries with a `sha256` pin are integrity-checked; `claude-community` pins nearly every entry to a commit SHA.

### Reserved names

Cannot be used as a marketplace `name`: the official and community names above (unless sourced from `github.com/anthropics/`), `anthropic-plugin-directory`, `claude-plugin-directory`, impersonating names (e.g. `official-claude-plugins`, `claude-plugins-v2`, any non-ASCII name), alternative spellings of reserved names, `inline`, `builtin`, `skills-dir`, `synced`, `claude-plugin-test`, JavaScript object member names (`constructor`, `toString`, ...), names starting with `claudeai-`, and the `<owner>-<repo>` download folder name of another registered GitHub marketplace.

## Minimal and realistic examples

### Minimal

```json
{
  "name": "my-marketplace",
  "owner": { "name": "Your Name" },
  "plugins": [
    { "name": "my-first-plugin", "source": "./plugins/my-first-plugin" }
  ]
}
```

### Realistic

```json
{
  "name": "acme-tools",
  "description": "Internal Claude Code plugins for Acme engineering",
  "owner": { "name": "Acme Platform Team", "email": "platform@acme.example" },
  "metadata": { "pluginRoot": "./plugins" },
  "allowCrossMarketplaceDependenciesOn": ["claude-plugins-official"],
  "plugins": [
    {
      "name": "deploy-helper",
      "source": "deploy-helper",
      "description": "Deploy skills, status monitor, and review agent",
      "category": "devops",
      "tags": ["deploy", "ci"]
    },
    {
      "name": "go-lsp",
      "source": { "source": "github", "repo": "acme/claude-go-lsp", "ref": "v1.3.0" },
      "description": "gopls code intelligence",
      "engines": { "claude-code": ">=2.1.300" }
    },
    {
      "name": "secrets-vault",
      "source": { "source": "git-subdir", "url": "https://github.com/acme/monorepo.git", "path": "claude/secrets-vault" },
      "defaultEnabled": false
    }
  ],
  "renames": { "deployer": "deploy-helper" }
}
```

## Validation

```bash
claude plugin validate ./my-marketplace          # validates marketplace.json and each entry
claude plugin validate ./my-marketplace --strict
```

Messages name entries by index (`plugins[1].source`). Not caught by validation: entry `hooks` written as a path/array, and fetch errors for remote sources (they show after install in `claude plugin list` and the `/plugin` Errors tab).

## Gotchas

- Users cannot register two marketplaces with the same `name`; choose a distinctive one.
- Keep the entry `name` equal to the `plugin.json` `name`.
- `url`-hosted marketplaces cannot use relative-path entries.
- Removing a marketplace from its last scope uninstalls every plugin from it and deletes their data, options, and secrets.
- Auto-update is off by default for third-party marketplaces.

## Sources

- Marketplace reference: https://code.claude.com/docs/en/plugins/marketplace-reference
- Create a marketplace: https://code.claude.com/docs/en/plugins/create-marketplace
- Host and maintain a marketplace: https://code.claude.com/docs/en/plugins/host-marketplace
- Manage plugins for your organization: https://code.claude.com/docs/en/plugins/org
- Plugin security and trust: https://code.claude.com/docs/en/plugins/security
- Settings reference (Plugins and skills): https://code.claude.com/docs/en/settings-reference
- Plugin loading reference: https://code.claude.com/docs/en/plugins/loading
