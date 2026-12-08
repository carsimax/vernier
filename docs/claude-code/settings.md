# Settings

Claude Code reads its configuration from JSON settings files, from a small global config file it maintains itself (`~/.claude.json`), from command-line flags and from environment variables. This page covers where each file lives, how values combine, every documented settings key, and every documented environment variable.

Related pages: [permissions.md](./permissions.md) (the `permissions` and `sandbox` keys in depth), [memory-and-rules.md](./memory-and-rules.md) (`CLAUDE.md`, which is not a settings file), [mcp.md](./mcp.md) (MCP server configuration, stored outside `settings.json`), [statusline.md](./statusline.md), [output-styles.md](./output-styles.md), [keybindings.md](./keybindings.md), [hooks.md](./hooks.md).

> Source snapshot: the official docs at `code.claude.com/docs/en/` as fetched on 2026-12-07. The key and variable tables below were extracted mechanically from the official reference pages (first sentence of each description, truncated where long). Version requirements quoted (for example "v2.1.257 or later") are copied from the docs. Check the linked reference for the full entry before relying on edge-case behaviour.

## Settings files and scopes

| Scope | File | Who it affects | Typical use |
| :- | :- | :- | :- |
| User | `~/.claude/settings.json` | You, in every project on this machine | Theme, editor mode, default model, personal permission rules |
| Shared project | `.claude/settings.json` | Everyone working in the folder; commit it to git | Team permissions, hooks, plugins, project env vars |
| Project local | `.claude/settings.local.json` | You, in this project only | Personal overrides, testing before sharing |
| Managed | `managed-settings.json`, `managed-settings.d/*.json`, MDM/OS policy, or server-managed settings | Everyone the organization deploys it to | Security policy and compliance |
| Global config | `~/.claude.json` | You | Account state, MCP servers (user/local scope), per-project trust, and a short list of "global config" keys |

Facts worth knowing:

- Installing Claude Code creates no settings file. Claude Code writes `~/.claude/settings.json` when you save a user setting (for example the theme) and `.claude/settings.local.json` when you answer a permission prompt with "Yes, and don't ask again".
- The first time Claude Code writes `.claude/settings.local.json` in a git repository that does not ignore it, it adds `**/.claude/settings.local.json` to your global git excludes file (`core.excludesFile`, else `$XDG_CONFIG_HOME/git/ignore`, else `~/.config/git/ignore`). A hand-created local file must be gitignored by you.
- In a git repository, `.claude/settings.local.json` is read and written at the **repository root** (in a worktree, at the main checkout root), even if you start in a subdirectory. Exceptions: outside git, when the repo root is your home directory, on Windows, or when ownership of the repo root / `.git` / `.claude` is not your user. Before v2.1.211 the file stayed in the starting directory.
- The shared `.claude/settings.json` is read from the session's primary working directory. `/cd` moves the session and re-reads both project files from the new directory (v2.1.246+).
- `~/.claude` on Windows means `%USERPROFILE%\.claude`.
- Settings files are strict JSON: `//` comments or trailing commas produce a **Settings Error**.
- Add `"$schema": "https://json.schemastore.org/claude-code-settings.json"` for editor autocomplete and validation. The schema can lag behind the newest CLI releases.

### Managed settings locations

| Mechanism | Location |
| :- | :- |
| File (macOS) | `/Library/Application Support/ClaudeCode/managed-settings.json` (+ optional `managed-settings.d/`, `managed-mcp.json`) |
| File (Linux, WSL) | `/etc/claude-code/managed-settings.json` (+ `managed-settings.d/`, `managed-mcp.json`) |
| File (Windows) | `C:\Program Files\ClaudeCode\managed-settings.json` (+ `managed-settings.d/`, `managed-mcp.json`) |
| macOS configuration profile | Managed preferences domain `com.anthropic.claudecode` (same top-level keys; nested objects as dictionaries, lists as plist arrays) |
| Windows HKLM | `REG_SZ`/`REG_EXPAND_SZ` value `Settings` under `HKLM\SOFTWARE\Policies\ClaudeCode`, containing the JSON |
| Windows HKCU | Same value under `HKCU\SOFTWARE\Policies\ClaudeCode` (user-writable, lowest priority, not an "admin source") |
| Server-managed | Fetched from the claude.ai admin console or a Claude apps gateway |
| Embedding host | SDK `managedSettings` option (for example Claude Desktop) |

Ranking of managed sources, highest first: (1) remote/server-managed settings, (2) MDM/OS policy (plist or HKLM), (3) managed settings files (`managed-settings.d/*.json` merged with `managed-settings.json`), (4) HKCU registry. With the default `managedSourcesBehavior: "first-wins"`, the highest-ranked source that delivers at least one policy key is used and the rest are ignored (except a set of keys read from every admin source). With `"merge"` (v2.1.242+), every admin source contributes: higher-ranked scalar values win, lists union, locks take the strictest value. MDM and HKLM/HKCU policies are read at startup and checked every 30 minutes. Starter MDM templates: <https://github.com/anthropics/claude-code/tree/main/examples/mdm>.

## Precedence

Highest first:

1. **Managed settings**. Nothing in user files or `--settings` overrides a managed key (a few flags such as `--model` can change some managed keys for one session; see the managed settings docs).
2. **Command line**: `--settings <file-or-json>`, one session only. Cannot set `Managed` or `Global config` keys, nor some user-only keys such as `prependPlugins`.
3. **Project local**: `.claude/settings.local.json`.
4. **Shared project**: `.claude/settings.json`.
5. **User**: `~/.claude/settings.json`.

Rules on top of the stack:

- **Lists merge** across files (for example `permissions.allow`), they do not override. Exceptions: `fallbackModel` (whole value from the highest file), `modelPicker` (whole value from the highest of managed, `--settings`, user; ignored in project/local), `availableModels` (a managed list is applied as-is), `modelSettings` (resolved per model together with `effortLevel`).
- **Environment variables are not a level in the stack.** Each variable/key pair decides its own order. Example: `ANTHROPIC_MODEL` in the shell wins over the `model` key in any file; `ANTHROPIC_DEFAULT_MODEL` applies only when no file sets `model`; `--model` and `/model` override `ANTHROPIC_MODEL`; `CLAUDE_CODE_EFFORT_LEVEL` overrides `--effort` and `/effort`. An `env` block inside a settings file is an ordinary key and follows the stack.
- **Scope restrictions.** Keys whose scope is `User`, `User or managed`, `User, local, or managed`, `Managed` or `Global config` are ignored in the shared project file. `permissions.defaultMode` values `auto` and `bypassPermissions` do not take effect from project or local settings (v2.1.257+).
- **Trust gating.** In `.claude/settings.json`, `permissions.allow`, `permissions.additionalDirectories`, `extraKnownMarketplaces` and most `env` values apply only after the user trusts the folder. `deny` and `ask` rules apply immediately. An untracked `.claude/settings.local.json` is not trust-gated.

### Exceptions to managed precedence

For a few restrictive keys, Claude Code honours a stricter value from a lower scope even over managed settings:

| Key | Honoured value and source |
| :- | :- |
| `disableClaudeAiConnectors` | `true` from any scope |
| `enableArtifact` / `disableArtifact` | `enableArtifact: false` or `disableArtifact: true` from any scope (v2.1.242+) |
| `isolatePeerMachines` | `true` from any scope |
| `permissions.blockReadsOutsideWorkingDirectories` | `true` from any scope (v2.1.257+) |
| `permissions.blockWritesOutsideWorkingDirectories` | `true` from any scope (v2.1.314+) |
| `permissions.denyInsteadOfPrompting` | `true` from user settings or `--settings` (v2.1.319+) |
| `autoMode.classifyAllShell` | `true` from user settings or `--settings` |
| `remoteControlAtStartup` | `false` from project or local settings |
| `crossSessionInbound` | a stricter value (`accept` < `hold` < `refuse`) from project or local |
| `useAutoModeDuringPlan`, `syncClaudeAiSkills`, `syncClaudeAiPlugins` | `false` from managed, `--settings`, user, or local (not from shared project) |
| `maxEffortLevel` | the lowest cap from any scope (v2.1.267+) |

## Changing settings

- **`/config`** (terminal UI only, not the VS Code panel or desktop app): opens the **Config** tab with a short list of personal options (theme, editor mode, verbose output...). Most options are saved to `~/.claude/settings.json`; **output style** is saved to `.claude/settings.local.json`; global config options go to `~/.claude.json`. Set one value directly with `/config key=value`, for example `/config verbose=true`.
- **Edit a file**: most edits apply to the running session without a restart (Claude Code watches settings files, including `permissions`, `hooks`, and `apiKeyHelper`). Keys read only at startup include `model`, `effortLevel` and `modelSettings` (use `/model` and `/effort` mid-session). Removing `permissions.blockReadsOutsideWorkingDirectories` mid-session does not lift the block until restart.
- **One session**: `claude --settings '{"model": "claude-opus-5-5"}'`, a dedicated flag (`--model`, `--effort`), or the paired environment variable.
- **`ConfigChange` hook** fires for direct edits to settings files, not for managed settings arriving from MDM or the console ([hooks.md](./hooks.md)).

### Verifying and troubleshooting

- `/status` shows a `Setting sources` line (for example `User settings`, `Project local settings`, `Command line arguments`, and the managed source with its delivery mechanism in parentheses, such as `(plist)` or `(HKLM)`).
- `claude doctor` lists settings entries Claude Code rejected.
- **Settings Error**: invalid JSON or a schema-rejected value in a user/project/local file; interactive sessions offer to fix, exit or continue without it.
- **Settings Warning**: individual entries skipped (for example a malformed permission rule or unknown hook event); the rest of the file stays in effect.
- **Configuration error** in `~/.claude.json`: the broken file is copied to `~/.claude/backups/.claude.json.corrupted.<timestamp>`; `claude -p` exits.
- In `-p` runs there is no dialog; stderr lists files and entries that were skipped.

### Cloud sessions

A cloud session reads the repository's committed `.claude/settings.json` (single-repo sessions outside a project thread) and server-managed settings. It does not read your `~/.claude/settings.json`, `.claude/settings.local.json`, or device-level managed files/MDM. Multi-repo Anthropic-hosted sessions read only `enabledPlugins` and `extraKnownMarketplaces` from each repo. In the browser, `/config` opens **Settings > Code**.

## `CLAUDE_CONFIG_DIR`

Overrides the configuration directory (default `~/.claude`). All settings, session history and plugins are stored under this path. Typical use is running several accounts side by side:

```bash
alias claude-work='CLAUDE_CONFIG_DIR=~/.claude-work claude'
```

Set it in the shell, user settings or managed settings. It is ignored in project and local settings. In a settings `env` block, write an absolute path: `env` values are copied verbatim, so `~` and `$HOME` are not expanded. `CLAUDE_CODE_PROJECT_DIR_NAME` (v2.1.234+, environment only) picks the `projects/<name>/` subdirectory used for transcripts and auto memory when `CLAUDE_CONFIG_DIR` is set. For credential storage locations see the authentication docs (<https://code.claude.com/docs/en/authentication.md#credential-management>).

## The `env` key

```json
{
  "env": {
    "API_TIMEOUT_MS": "1200000",
    "BASH_DEFAULT_TIMEOUT_MS": "300000"
  }
}
```

- Values are written into Claude Code's process environment, replacing inherited shell values in most sessions; changes are reapplied to a running session on save (features that read variables once at startup, such as OpenTelemetry, keep their startup values). Removing a variable from the file does not unset it until the next launch.
- A settings file can set but not remove a variable. To neutralise one exported by a shell profile, set it to an empty string (for example `"CLAUDE_CODE_USE_VERTEX": ""`).
- Some variables are ignored in project/local `env` (for example `CLAUDE_CONFIG_DIR` and the OpenTelemetry exporter variables). See "Variables Claude Code ignores in env" in the settings reference.

## Settings keys reference

Scope legend: `User` = `~/.claude/settings.json`, `Project` = `.claude/settings.json`, `Local` = `.claude/settings.local.json`, `Managed` = organization-deployed, `Any file` = all four, `Global config` = `~/.claude.json` only. Full entries with examples: <https://code.claude.com/docs/en/settings-reference.md>.

#### Model and responses

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `advisorModel` | string, one of the aliases `"fable"`, `"opus"`, or `"sonnet"`, which resolve to Claude Code's current default version of that model famil... | unset, so the advisor is off | `Any file` | Pick which model answers when Claude calls the server-side advisor tool. |
| `alwaysThinkingEnabled` | Boolean | unset, so thinking is on for models that support it | `Any file` | Turn extended thinking off for every session by setting this to `false`. |
| `availableModels` | array of model aliases or IDs | unset, so every model is available | `Any file` | Restrict which models people can select for the main session, subagents, skills, and the advisor. |
| `availableModelsMatch` | string, one of `"prefix"`, `"exact"` | `"prefix"` | `Managed` | Choose how `availableModels` entries match model IDs. |
| `deniedModels` | array of model aliases or IDs | unset, so no model is blocked | `Managed` | Block specific models, with or without an `availableModels` allowlist and even when that list permits them. |
| `effortLevel` | string, one of `"low"`, `"medium"`, `"high"`, `"xhigh"` | unset | `Any file` | Set a default effort level for models you haven't saved a level for. |
| `enforceAvailableModels` | Boolean | `false` | `Any file` | The `/model` picker has a **Default** option, and `default` model setting describes the model it resolves to. |
| `fallbackModel` | array of model aliases or IDs; `"default"` expands to the default model | unset, so a failed request isn't retried on another model | `Any file` | Name backup models for Claude Code to try, in order, when your primary model is overloaded or unavailable. |
| `fastMode` | Boolean | unset, so fast mode is off | `Any file` | Turn fast mode on for sessions where it's available, for interactive work such as rapid iteration or live debugging where you want speed at a higher cost per token. |
| `fastModePerSessionOptIn` | Boolean | `false` | `Any file` | Normally, running `/fast` saves `fastMode` to a person's user settings, so new sessions on a supported model start with fast mode on. |
| `language` | string, any language name, such as `"japanese"`, `"spanish"`, or `"french"`; Claude Code doesn't validate it | unset; session titles then match the language of your conversation | `Any file` | Have Claude respond in a language other than English by default. |
| `maxEffortLevel` | string, one of `"low"`, `"medium"`, `"high"`, `"xhigh"`, or `"max"`. A `"max"` value sets no cap | unset, so no cap applies | `Any file` | Cap the effort level a session can use, leaving lower levels available. |
| `model` | string, a model alias or full model ID | unset, so Claude Code uses your account's default model | `Any file` | Set the model every new session uses, so you don't have to pick one with `/model` each time. |
| `modelOverrides` | object mapping model ID to provider model ID | unset | `Any file` | Map Anthropic model IDs to provider-specific model IDs, such as Amazon Bedrock inference profile ARNs. |
| `modelPicker` | object with an `options` array of rows and an optional `replaceBuiltInOptions` Boolean | unset, so the picker shows the built-in lineup | `User or managed` | List the models the `/model` picker offers, in the order you write them and under labels you choose, so the picker lists the models your organization runs, after the built-in lineup or instead of it. |
| `modelPricing` | object with an optional `multiplier` and an optional `overrides` map | unset, so Claude Code reports list price unless a host application supplies a table | `Managed` | Report spend at the rates your organization pays instead of list price. |
| `modelSettings` | object mapping a model name to an object with any of these fields `effortLevel`, `autoCompactWindow` | unset | `Any file` | Save an effort level for each model you use. |
| `outputStyle` | string, the name of a built-in or custom output style | unset, so Claude Code uses the default style | `Any file` | Select an output style by name. |
| `promptCacheTtl` | string, one of `"5m"`, `"1h"` | unset, so each main-conversation request gets its default lifetime | `Any file` | Choose how long the prompt cache holds the main conversation. |
| `showThinkingSummaries` | Boolean | `false` | `Any file` | See summaries of Claude's extended thinking in interactive sessions. |
| `subagentPromptCacheTtl` | string, one of `"5m"`, `"1h"` | unset, so each of these requests gets its default lifetime | `Any file` | Choose how long the prompt cache holds the requests Claude Code makes outside the main conversation. |
| `switchModelsOnFlag` | Boolean | unset. Claude Code switches automatically, though it may ask first in an interactive session | `Any file` | Choose what happens when a safety classifier flags a request: switch to the fallback model and continue, or pause so you can choose between switching and editing the prompt. |
| `ultracode` | Boolean | unset, so ultracode is off | `Any file` | Start sessions with ultracode on. |

#### Permission settings

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `allowManagedPermissionRulesOnly` | Boolean | unset, so Claude Code applies permission rules from user, project, and local settings and from `-... | `Managed` | Make managed settings the only settings source of permission rules. |
| `autoMode` | object with `environment`, `allow`, `soft_deny`, and `hard_deny` arrays of prose rules, plus the `classifyAllShell` Boolean | unset, so the classifier uses only its built-in rules | `User or managed` | Add your own rules to what the auto mode classifier blocks and allows. |
| `autoMode.classifyAllShell` | Boolean | `false` | `User or managed` | Send every Bash and PowerShell command through the auto mode classifier while auto mode is active. |
| `disableAutoMode` | the string `"disable"` | unset | `Any file` | Remove auto mode from the `Shift+Tab` cycle. |
| `permissions` | object with `allow`, `ask`, `deny`, `additionalDirectories`, `blockReadsOutsideWorkingDirectories`, `blockWritesOutsideWorkingDirectories... | unset | `Any file` | Control which tools Claude can use without asking, which ones prompt, and which ones are blocked. |
| `useAutoModeDuringPlan` | Boolean | `true` | `User, local, or managed` | Choose whether Claude Code uses the auto mode classifier to review shell commands in plan mode. |
| `permissions.allow` | array of permission rule strings | unset | `Any file` | List the tool uses Claude Code approves without asking you. |
| `permissions.ask` | array of permission rule strings | unset | `Any file` | List the tool uses that prompt you for confirmation even in a permission mode that would otherwise approve them, such as `acceptEdits` or `bypassPermissions`. |
| `permissions.deny` | array of permission rule strings | unset | `Any file` | List the tool uses Claude Code blocks. |
| `permissions.additionalDirectories` | array of directory paths | unset | `Any file`, with limits on the sandbox write access that project and local entries give | Give Claude file access to directories outside the one you started in, as additional working directories. |
| `permissions.blockReadsOutsideWorkingDirectories` | Boolean | unset, so reads outside the working directories follow your permission mode | `Any file` | Make Claude's file tools refuse reads outside your working directories in every permission mode, including `bypassPermissions`. |
| `permissions.blockWritesOutsideWorkingDirectories` | Boolean | unset, so writes outside the working directories follow your permission mode. The block is also o... | `Any file` | Make the `Write`, `Edit`, and `NotebookEdit` tools refuse paths outside your working directories in every permission mode, including `bypassPermissions`, apart from some of Claude Code's own files. |
| `permissions.defaultMode` | string, one of `"default"`, `"acceptEdits"`, `"plan"`, `"auto"`, `"dontAsk"`, `"bypassPermissions"`, `"manual"` | unset | `Any file` | Set the default permission mode for new sessions. |
| `permissions.denyInsteadOfPrompting` | Boolean | unset, so a call that needs approval prompts you | `User or managed`, and `--settings` | Set this to `true` to keep a session running when nobody is there to answer a permission prompt. |
| `permissions.disableBypassPermissionsMode` | the string `"disable"` | unset | `Any file` | Prevent anyone from entering `bypassPermissions` mode. |
| `skipAutoPermissionPrompt` | Boolean | unset, so the notice appears once | `User or managed` | Skip the one-time notice describing auto mode that Claude Code shows when you first enter auto mode yourself, for example through your own settings or the mode selector, rather than when the built-in default starts a session in it. |
| `skipDangerousModePermissionPrompt` | Boolean | unset, so the dialog appears | `User, local, or managed`, and files passed with `--settings` | Skip the confirmation dialog Claude Code shows before a session enters `bypassPermissions` mode, whether from `--dangerously-skip-permissions` or from `defaultMode: "bypassPermissions"`. |

#### Sandbox settings

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `sandbox` | object with `enabled`, `failIfUnavailable`, `autoAllowBashIfSandboxed`, `excludedCommands`, `allowUnsandboxedCommands`, `enableWeakerNest... | unset, so Claude Code runs commands without a sandbox | `Any file` | Isolate the Bash commands Claude runs from your filesystem and network with sandboxing. |
| `sandbox.enabled` | Boolean | `false` | `Any file`, with limits on project and local settings | Turn on sandboxing for Bash commands. |
| `sandbox.failIfUnavailable` | Boolean | `false` | `Any file`, with limits on project and local settings | Make Claude Code exit with an error at startup when `sandbox.enabled` is `true` but the sandbox can't start because the platform doesn't support it or the dependency check fails. |
| `sandbox.autoAllowBashIfSandboxed` | Boolean | `false`. Before v2.1.324, the default was `true` | `Any file` | Let Claude Code run sandboxed Bash commands without a permission prompt. |
| `sandbox.excludedCommands` | array of command patterns | unset, so no command is excluded | `Any file`, with limits on project and local settings | Name commands that Claude Code runs outside the sandbox, such as tools that don't work under it. |
| `sandbox.allowUnsandboxedCommands` | Boolean | `true` | `Any file`, with a limit on project and local settings | Let Claude retry a command outside the sandbox with the `dangerouslyDisableSandbox` parameter after the sandbox blocks it. |
| `sandbox.filesystem` | object with `allowWrite`, `denyWrite`, `denyRead`, and `allowRead` arrays, plus the `allowManagedReadPathsOnly` and `disabled` Booleans | unset, so the default read and write boundaries apply | `Any file` | Control which paths sandboxed commands can read and write. |
| `sandbox.filesystem.allowWrite` | array of path strings, using the sandbox path prefixes | unset, so sandboxed commands can write to the working directory, the per-user temp directory, dir... | `Any file`, with limits on project and local settings | Add paths where sandboxed commands can write, beyond the working directory, the per-user temp directory, and the directories you've added with `--add-dir`, `/add-dir`, or `permissions.additionalDirectories`. |
| `sandbox.filesystem.denyWrite` | array of path strings, using the sandbox path prefixes | unset | `Any file` | Block sandboxed commands from writing to specific paths, including paths inside a directory that is otherwise writable. |
| `sandbox.filesystem.denyRead` | array of path strings, using the sandbox path prefixes | unset, so sandboxed commands keep the default read access, which includes credential files such a... | `Any file` | Block sandboxed commands from reading specific paths, such as credential files that the default read policy would otherwise expose. |
| `sandbox.filesystem.allowRead` | array of path strings, using the sandbox path prefixes | unset | `Any file`, with limits on project and local settings | Re-open reading for specific paths inside a region that `denyRead` blocks, to build workspace-only read access. |
| `sandbox.filesystem.allowManagedReadPathsOnly` | Boolean | `false` | `Managed` | Honor only the `allowRead` entries that come from managed settings. |
| `sandbox.filesystem.disabled` | Boolean | `false`, so filesystem isolation stays on | `User or managed` | Skip filesystem isolation while keeping network isolation. |
| `sandbox.ignoreViolations` | object mapping a command substring to an array of violation substrings, usually paths | unset, so every violation is reported | `Any file`, with limits on project and local settings | Silence sandbox violation reports for paths you expect a command to probe and be refused, such as a tool that checks `/etc/hosts` on startup, so those denials don't show up as violations or in what Claude sees. |
| `sandbox.enableWeakerNestedSandbox` | Boolean | `false` | `Any file`, with limits on project and local settings | Run the Linux sandbox inside an unprivileged Docker container, where bubblewrap can't mount a fresh `/proc`. |
| `sandbox.enableWeakerNetworkIsolation` | Boolean | `false` | `Any file`, with limits on project and local settings | Let sandboxed commands on macOS reach the system TLS trust service, `com.apple.trustd.agent`. |
| `sandbox.allowAppleEvents` | Boolean | `false` | `User or managed` | Let sandboxed commands on macOS send Apple Events, which `open`, `osascript`, and tools that open URLs in a browser need; without it they fail with error `-600`. |
| `sandbox.allowNestedUserNamespaces` | Boolean | `false` | `User or managed` | Let sandboxed commands on Linux and WSL2 create user namespaces, which Chromium's and Electron's own sandbox, a nested bubblewrap, and `unshare` need. |
| `sandbox.ripgrep` | object with `command`, the path to the ripgrep binary, and optional `args`, an array of arguments to prepend | unset, so the sandbox uses the same ripgrep binary as Claude Code. That is the bundled binary unl... | `User or managed` | Point the sandbox at a ripgrep binary of your own instead of the one Claude Code uses, for example when your platform needs a differently built `rg`. |
| `sandbox.bwrapPath` | string, an absolute path; Claude Code drops a relative path and falls back to `PATH` lookup | unset, so Claude Code finds `bwrap` on `PATH` | `Managed` | Point the sandbox at a bubblewrap binary installed outside `PATH`, such as a vendored copy on an air-gapped host. |
| `sandbox.socatPath` | string, an absolute path; Claude Code drops a relative path and falls back to `PATH` lookup | unset, so Claude Code finds `socat` on `PATH` | `Managed` | Point the sandbox network proxy at a `socat` binary installed outside `PATH`. |
| `sandbox.credentials` | object with `files`, `envVars`, `allowPlaintextInject`, `awsPairs`, and `sigv4` | unset, so no credentials are protected | `Any file` | Declare the credential files and environment variables to protect from sandboxed commands. |
| `sandbox.credentials.files` | array of objects, each with `path` and a `mode` of `"deny"` or `"mask"`, plus the optional mask fields for files | unset, so no credential files are protected | `Any file` | Protect credential files or directories from sandboxed commands. |
| `sandbox.credentials.envVars` | array of objects, each with `name` and a `mode` of `"deny"` or `"mask"`, plus the optional mask fields for environment variables | unset, so no environment variables are protected | `Any file` | Protect environment variables from sandboxed commands. |
| `sandbox.credentials.allowPlaintextInject` | Boolean | `false` | `User or managed` | Allow `mask` substitution on plain HTTP requests as well as TLS-terminated HTTPS. |
| `sandbox.credentials.awsPairs` | array of objects, each with `accessKeyIdVar`, `secretAccessKeyVar`, and optionally `sessionTokenVar`, naming `sandbox.credentials.envVars... | unset, so only the conventional trio is paired | `User or managed` | Group masked environment variables that form one AWS credential for SigV4 re-signing when your credential lives in variables with non-standard names. |
| `sandbox.credentials.sigv4` | object with `streaming`, `presigned`, and `sigv4a`, each one of `"deny"`, `"passthrough"` | unset, so every form is `"deny"` | `User or managed` | Choose what the sandbox proxy does with AWS request forms it can't re-sign: `streaming` for aws-chunked streaming uploads, `presigned` for presigned URLs, and `sigv4a` for SigV4A asymmetric signatures. |
| `sandbox.network` | object with the sub-keys below | unset, so no domains are pre-allowed and your permission mode decides what happens to each new host | `Any file` | Control which hosts, ports, and sockets sandboxed commands can reach. |
| `sandbox.network.allowUnixSockets` | array of strings, each a socket path | unset, so the macOS sandbox blocks every Unix socket | `Any file`, with limits on project and local settings | List the Unix socket paths sandboxed commands can connect to on macOS. |
| `sandbox.network.allowAllUnixSockets` | Boolean | `false` | `Any file`, with limits on project and local settings | Let sandboxed commands connect to every Unix socket. |
| `sandbox.network.allowLocalBinding` | Boolean | `false` | `Any file`, with limits on project and local settings | Let sandboxed commands on macOS listen on network ports, for example to start a dev server, and connect to any port on localhost. |
| `sandbox.network.allowMachLookup` | array of strings, each a service name; a single trailing `*` matches a prefix, and `"*"` alone matches every service | unset | `Any file`, with limits on project and local settings | List additional XPC and Mach service names the macOS sandbox may look up. |
| `sandbox.network.allowedDomains` | array of strings, each a domain, wildcard pattern, or IP literal, with an optional `:port` suffix | unset, so your permission mode decides what happens to each new host | `Any file`, with limits on project and local settings | Pre-allow domains for outbound traffic from sandboxed commands, so the sandbox doesn't prompt for them. |
| `sandbox.network.deniedDomains` | array of strings, each a domain, wildcard pattern, or IP literal, with an optional `:port` suffix | unset | `Any file` | Block domains for outbound traffic from sandboxed commands, using the same wildcard, port, and IPv6 syntax as `allowedDomains`. |
| `sandbox.network.strictAllowlist` | Boolean | `false` | `User or managed` | Deny sandboxed commands access to hosts outside the allowlist instead of prompting for approval. |
| `sandbox.network.allowManagedDomainsOnly` | Boolean | `false` | `Managed` | Lock the network allowlist to what managed settings define. |
| `sandbox.network.httpProxyPort` | number, a local TCP port | unset, so Claude Code runs its own proxy | `Any file`, unless other sandbox settings limit which files can set a port | Point the sandbox at your own HTTP proxy instead of the one Claude Code runs. |
| `sandbox.network.socksProxyPort` | number, a local TCP port | unset, so Claude Code runs its own proxy | `Any file`, unless other sandbox settings limit which files can set a port | Point the sandbox at your own SOCKS5 proxy instead of the one Claude Code runs. |
| `sandbox.network.tlsTerminate` | object with optional `caCertPath` and `caKeyPath` strings, each a file path | unset, so the proxy doesn't terminate or inspect TLS | `User or managed` | Make the sandbox proxy terminate TLS so it can read the contents of HTTPS requests. |

#### Memory and context

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `autoCompactEnabled` | Boolean | `true` | `Any file` | Have Claude Code compact the conversation automatically when context approaches the auto-compact window. |
| `autoCompactWindow` | number of tokens, at least `100000`. Claude Code caps the value at your model's context window; the models overview lists each model's wi... | unset, so Claude Code picks a window tuned for your model | `Any file` | Set how full the context window gets before Claude Code compacts automatically. |
| `autoMemoryDirectory` | string, an absolute or `~/`-prefixed directory path | unset, so Claude Code uses `~/.claude/projects/<project>/memory/` | `Any file` | Store auto memory in a directory of your choice instead of the per-project default. |
| `autoMemoryEnabled` | Boolean | `true` | `Any file` | Turn auto memory on or off. |
| `bashOutputMaxChars` | number of characters, a positive integer. Claude Code clamps the value into the range `4000` to `128000` | unset, so Claude receives up to 30,000 characters inline | `Any file` | Set how many characters of a successful Bash or PowerShell command's output Claude receives inline. |
| `claudeMd` | string, the text of a CLAUDE.md file; write it as you would the file, Markdown included, with line breaks as `\n` | unset | `Managed` | Inject CLAUDE.md-style instructions as organization-managed memory without deploying a separate file. |
| `claudeMdExcludes` | array of strings, each a glob pattern or absolute path | unset, so Claude Code loads every CLAUDE.md it finds | `Any file` | Skip specific `CLAUDE.md` files when Claude Code loads memory. |
| `env` | object mapping variable names to string values | unset | `Any file` | Set environment variables for every session and for the subprocesses Claude Code starts from it. |
| `fileCheckpointingEnabled` | Boolean | `true` | `Any file` | Have Claude Code snapshot the files Claude edits so `/rewind` can restore them. |
| `idleCompaction` | Boolean | `true` | `Any file` | Idle compaction compacts a long conversation that you've stepped away from. |
| `plansDirectory` | string, a path relative to the project root | unset, so Claude Code uses `~/.claude/plans` | `Any file` | Choose where Claude Code stores the plan files it writes in plan mode. |
| `skillListingBudgetFraction` | number, a fraction greater than `0` and at most `1` | `0.01`, which reserves 1% of the context window | `Any file` | Each turn, Claude sees a listing of your skills with their descriptions, and Claude Code caps that listing at a share of the context window. |
| `skillListingMaxDescChars` | number of characters, a positive integer | `1536` | `Any file` | Each turn, Claude sees a listing of your skills that shows each skill's `description` and `when_to_use` text. |
| `taskOutputMaxChars` | (removed) | | | Removed in v2.1.277, together with the `TaskOutput` tool it sized. |

#### Interface and terminal

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `askUserQuestionTimeout` | string, one of `"60s"`, `"5m"`, `"10m"`, or `"never"` | `"never"` | `User or managed` | Let an unanswered `AskUserQuestion` dialog auto-continue after a period of idle time, submitting whatever options you had already selected. |
| `autoContinueAtUsageLimit` | Boolean | `true` | `User or managed` | After a claude.ai usage limit stops your session, wait in the open session and continue the task automatically after the reset. |
| `autoScrollEnabled` | Boolean | `true` | `Any file` | Follow new output to the bottom of the conversation in fullscreen rendering. |
| `axScreenReader` | Boolean | unset, so screen-reader mode is off | `User or managed` | Render screen-reader friendly output: flat text without decorative borders or animations. |
| `bashEditDiffEnabled` | Boolean | unset, so Claude Code records changes in auto mode and `bypassPermissions` mode when it directs C... | `User or managed` | Choose whether Claude Code records which files changed in a Git repository while a Bash command runs. |
| `companyAnnouncements` | array of strings | unset, so no announcement shows | `Any file` | Show your organization's announcements to users at startup. |
| `defaultShell` | string, one of `"bash"`, `"powershell"` | `"bash"`, or `"powershell"` on Windows when Bash isn't available | `Any file` | Choose whether Bash or PowerShell runs the shell commands you type with the `!` prefix in the input box, the ones Claude Code runs directly and adds to the session. |
| `dialogExpiry` | string, one of `"60s"`, `"5m"`, `"10m"`, or `"never"`, which disables the deadline | `"5m"` | `User or managed` | Set the deadline for dialogs Claude Code forwards to a remote client, such as a Remote Control or SDK host, and for the approval dialog for a held cross-session message. |
| `editorMode` | string, one of `"normal"`, `"vim"` | `"normal"` | `Any file` | Choose the key binding mode for the input prompt. |
| `emojiCompletionEnabled` | Boolean | `true` | `Any file` | Show emoji suggestions when you type `:` plus a shortcode in the prompt input, and replace a completed shortcode such as `:heart:` with its emoji. |
| `fileSuggestion` | object with `type`, always `"command"`, and `command`, the shell command to run | unset, so Claude Code uses the built-in file suggestion | `Any file` | Run your own command to supply `@` file path autocomplete instead of the built-in file suggestion. |
| `footerLinksRegexes` | array of objects, each with `type` set to `"regex"`, a `pattern` regex, a `url` template, and an optional `label`; `{name}` placeholders ... | unset, so no badges render | `User or managed` | Render extra clickable badges in the footer below the input box when a regex matches turn output: tool results, including file contents and fetched pages, and Claude's own responses. |
| `keybindingFlavor` | string, `"classic"` or `"readline"` | unset | `Any file` | Deprecated since v2.1.261 and has no effect. |
| `maxProseWidth` | number of terminal columns, a whole number, minimum `40`. Claude Code ignores any other value | unset, so prose wraps at the terminal edge | `Any file` | Cap the width of the prose in Claude's responses so lines stay readable in a wide terminal. |
| `prefersReducedMotion` | Boolean | `false` | `Any file` | Reduce or turn off interface animations such as the spinner, shimmer, and flash effects. |
| `promptSuggestionEnabled` | Boolean | `true` | `Any file` | Show or hide prompt suggestions, the grayed-out predictions that appear in your prompt input. |
| `respectGitignore` | Boolean | `true` | `Any file` | Control whether the `@` file picker leaves out files that match `.gitignore` patterns. |
| `respondToBashCommands` | Boolean | `true` | `Any file` | Choose whether Claude responds after you run a shell command with the `!` prefix in the input box. |
| `showClearContextOnPlanAccept` | Boolean | `false` | `Any file` | When Claude finishes a plan in plan mode, it shows an approval menu. |
| `showTurnDuration` | Boolean | `true` | `Any file` | Show or hide the turn duration message after each response, such as "Cooked for 1m 6s · done 6:05 PM". |
| `spellcheck` | object with `enabled` (Boolean), `checker` (`"aspell"`, `"hunspell"`, `"ispell"`, or `"auto"`), `language` (string, passed to the checker... | unset, so spell checking is off; `checker` defaults to `"auto"`, the first of the three found on ... | `User or managed` | Underline misspelled words in the prompt input as you type, using a spell checker you install. |
| `spinnerTipsEnabled` | Boolean | `true` | `Any file` | While Claude works, the spinner line rotates through short tips about Claude Code features, such as "Use Plan Mode to prepare for a complex request before making changes. |
| `spinnerTipsOverride` | object with `tips`, `tipsFile`, `label`, and `excludeDefault` fields, each optional | unset, so Claude Code shows only the built-in tips | `Any file` | Add your own tips to the spinner tips that Claude Code shows while Claude works, or replace the built-in tips with yours. |
| `spinnerVerbs` | object with a `verbs` array of strings and `mode`, one of `"append"`, `"replace"` | unset, so Claude Code uses the built-in verbs | `Any file` | While a turn is in progress, the spinner shows a rotating verb such as "Accomplishing", "Architecting", or "Baking". |
| `statusLine` | object with `type` set to `"command"` and a `command` string, plus optional `padding` as a number of characters, `refreshInterval` as a n... | unset, so no status line | `Any file` | Run your own command to render a status line below the prompt with context such as the model, cost, or git branch. |
| `syntaxHighlightingDisabled` | Boolean | `false` | `Any file` | Claude Code colors code by language in the diffs, code blocks, and file previews it shows in the terminal, with its built-in highlighter. |
| `terminalProgressBarEnabled` | Boolean | `true` | `Any file` | Some terminals can show a progress indicator on the tab or in the taskbar for the program running in them. |
| `terminalTitleFromRename` | Boolean | `true` | `Any file` | Claude Code sets your terminal tab's title. |
| `theme` | string, one of `"auto"`, `"dark"`, `"light"`, `"dark-daltonized"`, `"light-daltonized"`, `"dark-ansi"`, `"light-ansi"`, `"custom:<slug>"` | `"dark"` | `Any file` | Pick the color theme for the interface. |
| `timeFormat` | string, one of `"auto"`, `"12-hour"`, `"24-hour"`, `"24-hour-utc"` | `"auto"` | `Any file` | Choose how Claude Code writes the times it shows in the interface, such as the `done 6:05 PM` at the end of each turn duration message and the timestamps in the transcript viewer. |
| `timeZone` | string, an IANA time zone name. When Claude Code doesn't recognize the name, it uses your system time zone | unset, so times show in your system time zone | `Any file` | Show the times in the interface in a time zone other than your system's. |
| `tui` | string, one of `"default"`, `"fullscreen"` | unset, so Claude Code picks the renderer for you | `Any file` | Choose the terminal UI renderer. |
| `verbose` | Boolean | `false` | `Any file` | By default, the transcript collapses each tool call to a short summary, such as the command Claude ran and a line count of its output, and you press `Ctrl+O` to switch the whole transcript to the expanded view when you want the details. |
| `viewMode` | string, one of `"default"`, `"verbose"`, `"focus"` | unset, so the `verbose` setting and your last `/focus` choice apply | `Any file` | Set the transcript view Claude Code starts in: `"default"`, `"verbose"`, or `"focus"`. |
| `vimInsertModeRemaps` | object mapping a two-character sequence to `"<Esc>"` | unset | `User or managed` | Map two-key INSERT-mode sequences to Escape in vim editor mode. |
| `voice` | object with `enabled` as a Boolean, `autoSubmit` as a Boolean that applies in hold mode only, and `mode`, one of `"hold"`, `"tap"` | unset, so dictation is off; when `enabled` is `true` and `mode` is unset, Claude Code uses `"hold"` | `Any file` | Turn on voice dictation and choose how the dictation key behaves. |
| `voiceEnabled` | Boolean | unset | `Any file` | Deprecated since v2.1.92, when the `voice` object replaced it. |
| `wheelScrollAccelerationEnabled` | Boolean | `true` | `Any file` | Accelerate mouse-wheel scroll speed during fast scrolls in fullscreen rendering. |

#### Git and attribution

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `attribution` | object with `commit` and `pr` strings and a `sessionUrl` Boolean, or `false` to turn off all three. The `false` value requires Claude Cod... | unset, so Claude Code uses the standard attribution shown under each sub-key | `Any file` | Customize the attribution Claude Code adds to git commits and pull requests. |
| `includeCoAuthoredBy` | Boolean | `true` | `Any file` | Deprecated since v2.0.62, when `attribution` replaced it. |
| `includeGitInstructions` | Boolean | `true` | `Any file` | Claude Code gives Claude two git-related pieces of context: its built-in instructions for how to write commits and pull requests, in the Bash tool's description, and a git status snapshot of your repository. |
| `prUrlTemplate` | string, a URL template using any of the five placeholders | unset | `Any file` | Point the PR links Claude Code renders, in the footer badge and in tool-result summaries, at an internal code-review tool instead of `github.com`. |
| `attribution.commit` | string | unset, so Claude Code adds `Co-Authored-By: <name> <noreply@anthropic.com>`. The name is the mode... | `Any file` | Set the attribution text Claude Code adds to git commits, including any trailers. |
| `attribution.pr` | string | unset, so Claude Code adds `🤖 Generated with Claude Code` | `Any file` | Set the attribution text Claude Code adds to pull request descriptions. |
| `attribution.sessionUrl` | Boolean | `true` | `Any file` | Choose whether Claude Code tells Claude to add the claude.ai session link to commits and pull requests from a cloud or Remote Control session. |

#### Hooks and automation

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `allowedHttpHookUrls` | array of URL patterns, with `*` as a wildcard | unset, so any URL is allowed | `Any file` | Limit which URLs HTTP hooks can target. |
| `allowManagedHooksOnly` | Boolean | unset, so hooks from every settings scope and plugin run | `Managed` | Restrict hook execution to hooks your organization deploys. |
| `disableAllHooks` | Boolean | unset, so hooks run | `Any file` | Turn off hooks, any custom status line, and any custom file suggestion command. |
| `disableWorkflows` | Boolean | `false` | `Any file` | Turn off dynamic workflows and the bundled workflow commands for everyone your settings reach, such as an organization through managed settings. |
| `enableWorkflows` | Boolean | unset, so workflows are on unless you're on the Pro plan, where they're off | `Any file` | Turn dynamic workflows on or off for yourself when your plan's default isn't what you want. |
| `hooks` | object keyed by hook event; each value is an array of `{ "matcher", "hooks" }` groups whose `hooks` entries have a `type` of `"command"`,... | unset, so no hooks run | `Any file` | Run your own commands, prompts, agents, HTTP requests, or MCP tools as hooks at points in Claude Code's lifecycle, such as before a tool call or when a session starts; the hooks reference lists every event, its payload, and its exit codes. |
| `httpHookAllowedEnvVars` | array of environment variable names | unset, so each hook's own `allowedEnvVars` list applies | `Any file` | An HTTP hook can put the value of an environment variable into a request header, for example an `Authorization: Bearer $HOOK_TOKEN` header, but only for variables the hook lists in its own `allowedEnvVars`. |
| `workflowKeywordTriggerEnabled` | Boolean | `true` | `Any file` | Choose whether typing the keyword `ultracode` in a prompt triggers a dynamic workflow. |
| `workflowSizeGuideline` | string, one of `"unrestricted"`, `"small"`, `"medium"`, `"large"` | `"medium"`, or `"small"` when you're signed in on a Pro plan with Claude Code v2.1.271 or later | `Any file` | Set the agent count Claude aims for in the dynamic workflows it writes. |

#### Plugins and skills

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `disableBundledSkills` | Boolean | unset, so bundled skills load | `Any file` | Turn off the skills and workflows included with Claude Code. |
| `disableSkillShellExecution` | Boolean | unset, so inline shell can run | `Any file` | Turn off inline shell execution for `` !`...` `` and ` ```! ` blocks in skills and custom commands from user, project, plugin, synced, or additional-directory sources. |
| `skillOverrides` | object mapping skill name to one of `"on"`, `"name-only"`, `"user-invocable-only"`, `"off"` | unset, so every skill is `"on"` | `Any file` | Hide or collapse a skill without editing its `SKILL.md`. |
| `syncClaudeAiSkills` | Boolean | unset, so sessions signed in with your claude.ai account sync your skills | `User, local, or managed`, and files passed with `--settings` | Turn off the download of the skills enabled for your claude.ai account. |
| `syncClaudeAiPlugins` | Boolean | unset, so sessions signed in with your claude.ai account sync your plugins | `User, local, or managed`, and files passed with `--settings` | Turn off the download of the plugins enabled for your claude.ai account. |
| `allowedChannelPlugins` | array of objects, each with `marketplace` and `plugin` strings. An entry can instead be a `"plugin@marketplace"` string such as `"telegra... | unset, so Claude Code uses the default Anthropic allowlist | `Managed` | Choose which channel plugins can push messages into sessions in your organization. |
| `blockedMarketplaces` | array of marketplace source objects, in the same forms as `strictKnownMarketplaces` | unset, so no marketplace is blocked | `Managed` | Block plugin marketplace sources for your organization. |
| `channelsEnabled` | Boolean | unset; channels are blocked on Team and Enterprise plans and on Console accounts with managed set... | `Managed` | Allow channels for your organization. |
| `disableCommandPluginSources` | Boolean | unset, so Claude Code follows `allowManagedHooksOnly`: an organization that restricts hook execut... | `Managed` | Block the `command` plugin source, which installs a plugin by running a marketplace-declared command on the user's machine. |
| `pluginSuggestionMarketplaces` | array of marketplace names | unset, so no marketplace-declared suggestions surface | `Managed` | Name the marketplaces whose plugins can appear as contextual install suggestions, in spinner tips and pinned at the top of the `/plugin` **Discover** tab. |
| `pluginTrustMessage` | string | unset, so Claude Code shows the standard warning alone | `Managed` | Add your organization's own text to the plugin trust warning Claude Code shows before installation, for example to confirm that plugins from your internal marketplace are vetted. |
| `strictKnownMarketplaces` | array of marketplace source objects; see Allowed source types | unset, so users can add any marketplace. An empty array is a complete lockdown that blocks every ... | `Managed` | Restrict which plugin marketplace sources people in your organization can add and install plugins from. |
| `strictPluginOnlyCustomization` | `true` to lock all of them, or an array naming the ones to lock, from `"skills"`, `"agents"`, `"hooks"`, and `"mcp"` | unset, so nothing is locked | `Managed` | Block skills, agents, hooks, and MCP servers from user and project sources. |
| `strictPluginOnlyCustomization.skills` | the string `"skills"` in the `strictPluginOnlyCustomization` array | not locked | `Managed` | Lock the `skills` surface. |
| `strictPluginOnlyCustomization.agents` | the string `"agents"` in the `strictPluginOnlyCustomization` array | not locked | `Managed` | Lock the `agents` surface. |
| `strictPluginOnlyCustomization.hooks` | the string `"hooks"` in the `strictPluginOnlyCustomization` array | not locked | `Managed` | Lock the `hooks` surface: |
| `strictPluginOnlyCustomization.mcp` | the string `"mcp"` in the `strictPluginOnlyCustomization` array | not locked | `Managed` | Lock the `mcp` surface. |
| `enabledPlugins` | object mapping `plugin-name@marketplace-name` to a Boolean | unset | `Any file` | Turn individual plugins on or off, keyed by `plugin-name@marketplace-name`. |
| `extraKnownMarketplaces` | object mapping a marketplace name to an object with a `source` object and an optional `autoUpdate` Boolean | unset | `Any file` | Register additional plugin marketplaces by name, so that people who open the repository, or everyone your managed settings reach, get the marketplace without adding it themselves. |
| `pluginConfigs` | object mapping a plugin ID to an object with an `options` field, mapping each option name to a string, number, Boolean, or array of strin... | unset | `User or managed` | Store the non-sensitive answers you give a plugin's `userConfig` configuration dialog, keyed by plugin ID. |
| `prependPlugins` | array of `plugin-name@marketplace-name` strings | unset | `User or managed` | List the managed plugins whose mods run before every mod a user installs, in the listed order. |
| `appendPlugins` | array of `plugin-name@marketplace-name` strings | unset | `User or managed` | List the managed plugins whose mods run after every mod a user installs, in the listed order. |

#### MCP

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `allowAllClaudeAiMcps` | Boolean | `false`, so a deployed `managed-mcp.json` suppresses the claude.ai connectors Claude Code fetches... | `Managed` | Load the claude.ai connectors Claude Code fetches itself alongside a deployed `managed-mcp.json`. |
| `allowClaudeInChromeWithManagedMcp` | Boolean | `false`, so a deployed `managed-mcp.json` blocks Claude in Chrome in terminal sessions | `Managed`, from the device's own managed settings only: an MDM-deployed plist or HKLM registry key, or a system `managed-settings | Let the built-in Claude in Chrome server run alongside a deployed `managed-mcp.json`. |
| `allowedMcpServers` | array of objects, each with exactly one key. Use `serverName`, a string limited to letters, numbers, hyphens, and underscores; `serverCom... | unset, so the `deniedMcpServers` setting and other MCP restrictions decide which servers are bloc... | `Any file` | Allowlist the MCP servers people can add. |
| `allowManagedMcpServersOnly` | Boolean | `false`, so allowlists from every settings scope merge | `Managed` | Make the managed allowlist the only one that applies. |
| `deniedMcpServers` | array of objects, each with exactly one key: `serverName`, a string, so a claude.ai connector's display name such as `"claude.ai Slack"` ... | unset, so no server is blocked; an empty array also blocks nothing | `Any file` | Block specific MCP servers. |
| `disableDirectMcpSkills` | Boolean | unset. These skills are off for Team and Enterprise members who sign in to claude.ai with `/login... | `Managed` | Turn skills from MCP servers on or off for your organization. |
| `disableClaudeAiConnectors` | Boolean | `false`, so Claude Code fetches your connectors | `Any file` | Turn off the claude.ai MCP connectors Claude Code fetches itself. |
| `disabledMcpjsonServers` | array of strings, the server names as they appear in `.mcp.json` | unset | `Any file` | Reject specific servers defined in a project's `.mcp.json` file so Claude Code never connects them or asks you to approve them. |
| `enableAllProjectMcpServers` | Boolean | unset, so interactive terminal sessions ask the same way | `Any file` | Approve every MCP server defined in project `.mcp.json` files without a prompt. |
| `enabledMcpjsonServers` | array of strings, the server names as they appear in `.mcp.json` | unset | `Any file` | Approve specific servers defined in project `.mcp.json` files so Claude Code connects them without asking. |
| `managedMcpServers` | object keyed by server name. Each entry has the `.mcp.json` shape for an `http` or `sse` server: a required `https://` `url`, and optiona... | unset, so managed settings provide no servers | `Managed` | Provide remote MCP servers to every user from managed settings. |

#### Agents, sessions, and worktrees

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `agent` | string, the name of a built-in or custom agent | unset | `Any file` | Run the main thread as a named subagent, so Claude Code applies that subagent's system prompt, tool restrictions, and model to your session. |
| `crossSessionInbound` | string, one of `"accept"`, `"hold"`, `"refuse"` | unset, so Claude Code decides per message | `Any file` | Choose what this session does with messages arriving from your other Claude Code sessions. |
| `disableAgentView` | Boolean | unset, so agent view is available | `Any file` | Turn off background agents and agent view: `claude agents`, `--bg`, `/background`, and the on-demand supervisor. |
| `isolatePeerMachines` | Boolean | unset, so cross-machine messages don't prompt | `Any file` | Require your explicit approval before Claude's `SendMessage` reaches one of your sessions beyond this machine; see Require approval for cross-machine messages. |
| `processWrapper` | string, the launcher command as an argv prefix, such as an absolute path with optional arguments | unset, so background processes start unwrapped | `User or managed` | On macOS and Linux, place a corporate launcher command in front of the background processes Claude Code starts. |
| `teammateMode` | string, one of `"in-process"`, `"auto"`, `"tmux"`, `"iterm2"` | `"in-process"` | `Any file` | Choose where Claude Code shows agent team teammates: inside your main terminal pane, or in split panes when your terminal supports them. |
| `worktree` | object with `baseRef`, `symlinkDirectories`, `sparsePaths`, and `bgIsolation` | unset | `Any file` | Configure how Claude Code creates and manages git worktrees for `--worktree`, the `EnterWorktree` tool, and isolated subagents and background sessions. |
| `worktree.baseRef` | string, one of `"fresh"`, `"head"` | `"fresh"` | `Any file` | Choose which ref new worktrees branch from. |
| `worktree.symlinkDirectories` | array of strings, directory paths relative to the repository root | unset, so Claude Code symlinks no directories | `Any file` | Symlink directories from the main repository into each worktree so you don't duplicate large directories on disk. |
| `worktree.sparsePaths` | array of strings, directory paths relative to the repository root | unset, so each worktree checks out the whole tree | `Any file` | Check out the listed directories in each worktree through git sparse-checkout. |
| `worktree.bgIsolation` | string, one of `"worktree"`, `"none"` | `"worktree"` | `Any file` | Choose how background sessions isolate their file edits. |
| `worktree.location` | string, an absolute path or one that starts with `~/` | unset, so worktrees go inside the project | `User`, in `~/ | Choose the folder on a remote machine where Desktop SSH sessions create their worktrees, instead of `<project-root>/.claude/worktrees/`. |

#### Remote, desktop, and notifications

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `agentPushNotifEnabled` | Boolean | unset, so Claude Code uses the value saved to your account, or `false` if none is saved | `Any file` | Allow Claude to send a push notification to your phone when it decides one is worth sending, for example when a long task finishes. |
| `awaySummaryEnabled` | Boolean | unset, so the recap is on | `Any file` | Show a one-line session recap when you return to the terminal after a few minutes away. |
| `disableArtifact` | Boolean | unset, so the tool follows your account's availability | `Any file` | Deprecated, and replaced by `enableArtifact`. |
| `disableDeepLinkRegistration` | the string `"disable"` | unset, so Claude Code registers the handler | `Any file` | Stop Claude Code from registering the `claude-cli://` protocol handler with the operating system. |
| `disableDesktopLocalSessions` | Boolean. Use the JSON Boolean `true`. | unset, so local sessions are available | `Managed` | Turn off Code sessions that run on the device in the desktop app, for deployments where developers should work on remote machines over SSH. |
| `disableRemoteControl` | Boolean | `false` | `Any file` | Turn off Remote Control: Claude Code then refuses `claude remote-control`, the `--remote-control` flag, auto-start, and the in-session toggle. |
| `disableRemotePreviewScripts` | Boolean; only the JSON Boolean `true` takes effect | unset, so the key has no effect | `Managed` | Keep scripts from running when people open an HTML file in an SSH or WSL session, in the desktop app's Browser pane or **Files** pane. |
| `enableArtifact` | Boolean | unset, so the tool follows your account's availability | `Any file` | Turn off the Artifact tool, which publishes session output as a private web page on claude.ai. |
| `inputNeededNotifEnabled` | Boolean | unset, so Claude Code uses the value saved to your account | `Any file` | Get a push notification on your phone when a permission prompt or question is waiting for your input. |
| `preferredNotifChannel` | string, one of `"auto"`, `"terminal_bell"`, `"iterm2"`, `"iterm2_with_bell"`, `"kitty"`, `"ghostty"`, `"notifications_disabled"` | `"auto"` | `Any file` | Choose how Claude Code notifies you when a task completes or a permission prompt is waiting. |
| `remote.defaultEnvironmentId` | string, an environment ID such as `env_...` or `ccpool_...` | unset, so Claude Code uses the Anthropic-hosted environment when your list has one, and otherwise... | `Any file` | Pick the default cloud environment for cloud sessions you create from the CLI, such as with `claude --cloud`. |
| `remoteControlAtStartup` | Boolean | unset, so the auto-connect default applies | `Any file` | Connect Remote Control automatically when each interactive session starts, instead of waiting for `/remote-control`. |
| `sshConfigs` | array of objects, each with required `id`, `name`, and `sshHost` and optional `sshPort` and `sshIdentityFile` | unset | `User or managed` | Add SSH connections to the Desktop environment selector. |
| `sshHostAllowlist` | array of hostname patterns | unset, so any host is allowed. With a third-party provider, SSH sessions are off by default. To t... | `Managed` | Limit the hosts a Desktop SSH session can connect to. |
| `sshHostCommands` | array of objects, each with required `id`, `name`, and `command` and optional `sshIdentityFile` and `startDirectory`. Desktop doesn't rea... | unset | `User or managed` | Add SSH connections whose host comes from a command to the Desktop environment selector. |

#### Authentication and providers

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `allowedAdminConsoleOrgUUIDs` | string, one UUID, or array of strings, several UUIDs | unset | `Managed` | List the Enterprise Admin Console organizations whose settings a managed machine accepts when a developer signs in. |
| `allowedProviders` | array of strings, each one of `"anthropic"`, `"bedrock"`, `"vertex"`, `"foundry"`, `"anthropicAws"`, `"anthropicGoogleCloud"`, `"mantle"`... | unset, so any provider can be used | `Managed` | List the services a machine may reach Claude through, such as the Anthropic API, Amazon Bedrock, or an LLM gateway. |
| `apiKeyHelper` | string, a shell command line | unset, so Claude Code doesn't run a helper | `Any file` | Run your own command to produce the credential Claude Code sends with model requests. |
| `awsAuthRefresh` | string, a shell command line | unset, so Claude Code doesn't refresh AWS credentials for you | `Any file` | Run your own command, such as `aws sso login`, to refresh the credentials in your `.aws` directory when the ones Claude Code has for Amazon Bedrock stop working. |
| `awsCredentialExport` | string, a shell command line | unset, so Claude Code uses the ambient AWS credential chain | `Any file` | Run your own command that prints AWS credentials as JSON, so Claude Code can call Amazon Bedrock with credentials that don't live in your `.aws` directory. |
| `enforceAnthropicSignIn` | Boolean | unset | `Managed` | Require a claude.ai login on Anthropic's API, or an Enterprise Admin Console sign-in. |
| `forceLoginMethod` | string, one of `"claudeai"`, `"console"`, `"gateway"` | unset, so people pick a login method | `Any file` | Restrict which kind of account people can log in with: `"claudeai"` for claude.ai sign-in or `"console"` for Claude Console sign-in. |
| `forceLoginGatewayUrl` | string, a full URL including the scheme | unset, so the Cloud gateway screen shows an error telling people to contact their IT administrator | `User or managed` | Set the gateway URL the `/login` Cloud gateway screen connects to, so people reach your cloud gateway without typing its address. |
| `forceLoginOrgUUID` | string, one UUID, or array of strings, several UUIDs | unset, so any organization can log in | `Any file` | From a managed source, require claude.ai account logins to belong to one Anthropic organization, given as a single UUID, or to any of several organizations, given as an array. |
| `gatewayInternalNetworks` | array of strings, at most four IPv4 CIDR blocks, each `/8` to `/32`, not overlapping one another, and none overlapping private space. | unset, so `/login` accepts only gateways on private addresses | `Managed` | Declare the public IPv4 blocks that your organization numbers its internal network from, so `/login` accepts a cloud gateway there. |
| `gcpAuthRefresh` | string, a shell command line | unset, so Claude Code's credential error tells you to run `gcloud auth application-default login`... | `Any file` | Run your own command to refresh Google Cloud Application Default Credentials when Claude Code finds they've expired or can't be loaded, so Google Cloud's Agent Platform requests keep working without you re-authenticating by hand. |
| `otelHeadersHelper` | string, an executable path or a shell command line | unset, so Claude Code adds no helper-generated headers | `Any file` | Run your own command to generate the headers Claude Code sends with OpenTelemetry exports, for backends whose tokens rotate. |

#### Updates and versioning

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `autoUpdatesChannel` | string, one of `"latest"`, `"stable"` | unset, so Claude Code follows `"latest"` | `Any file` | Choose which release channel background auto-updates and `claude update` follow. |
| `minimumVersion` | string, a version number such as `"2.1.323"`; a value that isn't a valid version is ignored | unset, so updates can install any version the channel offers | `Any file` | Keep background auto-updates and `claude update` from installing any version below the one you set. |
| `requiredMaximumVersion` | string, a version number such as `"2.1.150"`; a value that isn't a valid version is ignored | unset, so no ceiling applies | `Managed` | Set the newest Claude Code version your organization allows to start. |
| `requiredMinimumVersion` | string, a version number such as `"2.1.150"`; a value that isn't a valid version is ignored | unset, so no floor applies | `Managed` | Set the oldest Claude Code version your organization allows to start. |

#### Tools

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `browserExternalPageTools` | string, `"disabled"`; the desktop app also accepts `"disable"`, in either case | unset, so Claude's tools work on external pages | `Managed` | Stop Claude from using its tools to read or act on external pages in the desktop app's Browser pane. |
| `disableBrowserExternalNavigation` | Boolean; only the JSON Boolean `true` takes effect | unset, so external browsing is on | `Managed` | Turn off external browsing in the desktop app's Browser pane for people and Claude alike. |
| `disableMobileSimulatorTools` | Boolean; only the JSON Boolean `true` takes effect | unset, so Claude's simulator tools follow each person's settings toggle in the desktop app | `Managed` | Block Claude's tools for the desktop app's iOS Simulator pane. |

#### Privacy and telemetry

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `attributionProject` | string, a Project UUID or a Project ID, or a billing group on a Claude apps gateway | unset, so your usage is reported under your organization's default Project, if an administrator s... | `Any file` | Set this key so that your organization's usage reports group your Claude Code usage under a claude.ai Project. |
| `attributionProjectPolicy` | object with one field `default` | none | `Managed` | Set your organization's default Project for usage reports. |
| `cleanupPeriodDays` | number of days, a whole number, minimum `1` | `30` | `Any file` | Set how many days Claude Code keeps session transcripts and other application data before deleting them. |
| `desktopSessionCleanupPeriodDays` | number of days, a whole number, minimum `0` | `0`, which sets no age limit | `User or managed` | Set an age limit in days for the transcripts of sessions you started or most recently continued in Claude Desktop or Cowork. |
| `feedbackDrafts` | string, one of `"notify"`, `"quiet"`, or `"off"` | `"notify"` | `User or managed` | Control Claude-drafted feedback: whether Claude can queue feedback drafts for you to review, and whether Claude Code shows a card when Claude queues one. |
| `feedbackSurveyRate` | number between `0` and `1` | unset, so Claude Code uses the rate Anthropic sets remotely, or its built-in rate of `0.005` on A... | `Any file` | Set the probability that the session quality survey appears when a session is eligible for it. |
| `skipWebFetchPreflight` | Boolean | unset, so the check runs before the first fetch to each hostname in a session | `Any file` | Skip the WebFetch domain safety check, which sends each requested hostname to `api.anthropic.com` before fetching. |

#### Enterprise and managed settings

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `disableSideloadFlags` | Boolean | `false` | `Managed` | Reject the `--plugin-dir`, `--plugin-url`, `--agents`, and `--mcp-config` CLI flags at startup, which users could otherwise pass to bypass `strictKnownMarketplaces` for a single run. |
| `disableWindowsBashCommandSplit` | Boolean | `false` | `Managed` | On Windows, stop Claude Code from splitting a long Bash command into multiple arguments on the Git Bash command line. |
| `forceRemoteSettingsRefresh` | Boolean | `false` | `Managed` | Block CLI startup until Claude Code has freshly fetched server-managed settings. |
| `managedSourcesBehavior` | string, one of `"first-wins"`, `"merge"` | `"first-wins"` | `Managed` | Choose whether Claude Code applies only the highest-priority managed source your organization delivers, or combines every admin source it delivers. |
| `parentSettingsBehavior` | string, one of `"first-wins"`, `"merge"` | `"first-wins"` | `Managed` | Choose whether Claude Code applies managed settings supplied by an embedding host process, such as the Agent SDK or an IDE extension, when an admin-deployed managed tier is also present. |
| `policyHelper` | object with `path`, `timeoutMs`, and `refreshIntervalMs` | unset, so no helper runs | `Managed` | Run an executable you deploy that computes managed settings at startup, so you can derive policy from device posture, identity, or a remote service instead of a static file. |
| `policyHelper.path` | string, an absolute path in normalized form, without `.` or `..` segments; on Windows, a drive-letter or UNC path that ends in `.exe` | none; required when `policyHelper` is set | `Managed` | Name the helper executable Claude Code runs. |
| `policyHelper.timeoutMs` | integer, milliseconds, minimum `1000` | `10000` | `Managed` | Set how long Claude Code waits for the helper before treating the run as failed. |
| `policyHelper.refreshIntervalMs` | integer, milliseconds: `0` to disable refresh, otherwise at least `60000` | unset, so Claude Code runs the helper once at startup | `Managed` | Have Claude Code re-run the helper in the background on an interval so policy changes reach a running session. |
| `wslInheritsWindowsSettings` | Boolean | `false`, so WSL reads only `/etc/claude-code` | `Managed` | Have Claude Code on WSL read managed settings from the Windows policy chain, with HKLM and the Windows managed settings file taking priority over `/etc/claude-code` and HKCU below it. |

#### Global config settings

| Key | Type | Default | Scope | Description |
| :- | :- | :- | :- | :- |
| `autoConnectIde` | Boolean | `false` | `Global config` | Connect to a running IDE automatically when you start Claude Code from an external terminal. |
| `autoInstallIdeExtension` | Boolean | `true` | `Global config` | Let `/ide` install the Claude Code IDE extension in a running VS Code, Cursor, or Devin Desktop when you run the command from an external terminal. |
| `claudeInChromeDefaultEnabled` | Boolean | unset, so Chrome integration is off and Claude Code can still offer to set it up | `Global config` | Start every interactive CLI session with Chrome integration on, without passing `--chrome` each time. |
| `copyFullResponse` | Boolean | `false` | `Global config` | Make `/copy` copy the full response every time, without showing the picker. |
| `copyOnSelect` | Boolean | `true` | `Global config` | Copy text to your clipboard automatically when you finish selecting it with the mouse in fullscreen rendering or agent view. |
| `defaultToAgentsView` | Boolean | `false` | `Global config` | Open agent view instead of a new conversation when you run `claude` with no arguments. |
| `diffTool` | string, one of `"auto"`, `"terminal"` | `"auto"` | `Global config` | Choose where Claude Code shows the diff of an `Edit` or `Write` change it proposes when a VS Code or JetBrains IDE is connected: `"auto"` opens it in the IDE's diff viewer, `"terminal"` keeps it in the terminal. |
| `externalEditorContext` | Boolean | `false` | `Global config` | When you press `Ctrl+G`, Claude Code opens the prompt you're typing in your external editor. |
| `leftArrowOpensAgents` | Boolean | `true` | `Global config` | Press `←` on an empty prompt to background the session and open agent view. |
| `permissionExplainerEnabled` | Boolean | `true` | `Global config` | Removed in v2.1.257, together with the `Ctrl+E` command explanation on Bash and PowerShell permission prompts. |
| `prStatusFooterEnabled` | Boolean | `true` | `Global config` | Show a badge in the prompt footer for the current branch's open pull request or merge request, with a colored underline that shows its status. |
| `teammateDefaultModel` | string, a model alias or full model ID, or `null` | unset | `Global config` | Removed in v2.1.234, together with its `/config` row **Default teammate model**. |

## Environment variables reference

Boolean variables accept `1`/`true`/`yes`/`on` and `0`/`false`/`no`/`off` (any case). A few variables are "set means on" (any non-empty value, including `0`, enables them): `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`, `DISABLE_TELEMETRY`, `DISABLE_ERROR_REPORTING`, `CLAUDE_CODE_TMUX_TRUECOLOR`, `IS_DEMO`. Numeric variables accept scientific notation and digit separators (`2e3`, `64_000`) since v2.1.211, unless a row says plain digits only. Shell variables are read at startup; `env`-block values are reapplied on save.

Descriptions are the first sentence of each official row; see <https://code.claude.com/docs/en/env-vars.md> for full text.

| Variable | Purpose |
| :- | :- |
| `ANTHROPIC_API_KEY` | API key sent as `X-Api-Key` header. |
| `ANTHROPIC_AUTH_TOKEN` | Custom value for the `Authorization` header (the value you set here will be prefixed with `Bearer `) |
| `ANTHROPIC_AWS_API_KEY` | Workspace API key for Claude Platform on AWS, generated in the AWS Console. |
| `ANTHROPIC_AWS_BASE_URL` | Override the Claude Platform on AWS endpoint URL. |
| `ANTHROPIC_AWS_WORKSPACE_ID` | Required for Claude Platform on AWS. |
| `ANTHROPIC_BASE_URL` | Override the API endpoint to route requests through a proxy or gateway. |
| `ANTHROPIC_BEDROCK_BASE_URL` | Override the Amazon Bedrock endpoint URL. |
| `ANTHROPIC_BEDROCK_MANTLE_BASE_URL` | Override the Amazon Bedrock Mantle endpoint URL. |
| `ANTHROPIC_BEDROCK_REGION_PREFIX` | Cross-region inference profile prefix (`us`, `eu`, `apac`, `jp`, `au`, or `global`) Claude Code tries first instead of the one derived from the AWS region. |
| `ANTHROPIC_BEDROCK_SERVICE_TIER` | Amazon Bedrock service tier (`default`, `flex`, or `priority`). |
| `ANTHROPIC_BETAS` | Comma-separated list of additional `anthropic-beta` header values to include in API requests. |
| `ANTHROPIC_CUSTOM_HEADERS` | Custom headers to add to requests (`Name: Value` format, newline-separated for multiple headers). |
| `ANTHROPIC_CUSTOM_MODEL_OPTION` | Model ID to add as a custom entry in the `/model` picker. |
| `ANTHROPIC_CUSTOM_MODEL_OPTION_DESCRIPTION` | Display description for the custom model entry in the `/model` picker. |
| `ANTHROPIC_CUSTOM_MODEL_OPTION_NAME` | Display name for the custom model entry in the `/model` picker. |
| `ANTHROPIC_CUSTOM_MODEL_OPTION_SUPPORTED_CAPABILITIES` | Comma-separated list of capabilities the custom model supports, for example `effort,thinking`. |
| `ANTHROPIC_DEFAULT_FABLE_MODEL` | Model ID that the `fable` alias resolves to, and the ID Claude Code recognizes as a Fable model for automatic model fallback on third-party providers. |
| `ANTHROPIC_DEFAULT_FABLE_MODEL_DESCRIPTION` | Display description for the pinned Fable model in the `/model` picker. |
| `ANTHROPIC_DEFAULT_FABLE_MODEL_NAME` | Display name for the pinned Fable model in the `/model` picker. |
| `ANTHROPIC_DEFAULT_FABLE_MODEL_SUPPORTED_CAPABILITIES` | Comma-separated list of capabilities the pinned Fable model supports, for example `effort,thinking`. |
| `ANTHROPIC_DEFAULT_HAIKU_MODEL` | Model ID that the `haiku` alias resolves to, also used for background functionality. |
| `ANTHROPIC_DEFAULT_HAIKU_MODEL_DESCRIPTION` | Display description for the pinned Haiku model in the `/model` picker. |
| `ANTHROPIC_DEFAULT_HAIKU_MODEL_NAME` | Display name for the pinned Haiku model in the `/model` picker. |
| `ANTHROPIC_DEFAULT_HAIKU_MODEL_SUPPORTED_CAPABILITIES` | Comma-separated list of capabilities the pinned Haiku model supports, for example `effort,thinking`. |
| `ANTHROPIC_DEFAULT_MODEL` | Model that new sessions start on by default. |
| `ANTHROPIC_DEFAULT_OPUS_MODEL` | Model ID that the `opus` alias resolves to, and that `opusplan` uses while Plan Mode is active. |
| `ANTHROPIC_DEFAULT_OPUS_MODEL_DESCRIPTION` | Display description for the pinned Opus model in the `/model` picker. |
| `ANTHROPIC_DEFAULT_OPUS_MODEL_NAME` | Display name for the pinned Opus model in the `/model` picker. |
| `ANTHROPIC_DEFAULT_OPUS_MODEL_SUPPORTED_CAPABILITIES` | Comma-separated list of capabilities the pinned Opus model supports, for example `effort,thinking`. |
| `ANTHROPIC_DEFAULT_SONNET_MODEL` | Model ID that the `sonnet` alias resolves to, and that `opusplan` uses when Plan Mode is not active. |
| `ANTHROPIC_DEFAULT_SONNET_MODEL_DESCRIPTION` | Display description for the pinned Sonnet model in the `/model` picker. |
| `ANTHROPIC_DEFAULT_SONNET_MODEL_NAME` | Display name for the pinned Sonnet model in the `/model` picker. |
| `ANTHROPIC_DEFAULT_SONNET_MODEL_SUPPORTED_CAPABILITIES` | Comma-separated list of capabilities the pinned Sonnet model supports, for example `effort,thinking`. |
| `ANTHROPIC_FEDERATION_RULE_ID` | Federation rule ID for Workload Identity Federation. |
| `ANTHROPIC_FOUNDRY_API_KEY` | API key for Microsoft Foundry authentication (see Microsoft Foundry) |
| `ANTHROPIC_FOUNDRY_AUTH_TOKEN` | Bearer token for Microsoft Foundry authentication, such as a Microsoft Entra access token. |
| `ANTHROPIC_FOUNDRY_BASE_URL` | Full base URL for the Microsoft Foundry resource (for example, `https://my-resource.services.ai.azure.com/anthropic`). |
| `ANTHROPIC_FOUNDRY_RESOURCE` | Microsoft Foundry resource name (for example, `my-resource`). |
| `ANTHROPIC_GOOGLE_CLOUD_BASE_URL` | Override the Claude Models on Google Cloud (Anthropic managed) endpoint URL, for example when routing through an LLM gateway |
| `ANTHROPIC_GOOGLE_CLOUD_LOCATION` | Google Cloud location that Claude Code puts in the Claude Models on Google Cloud (Anthropic managed) request URL. |
| `ANTHROPIC_GOOGLE_CLOUD_PROJECT` | Google Cloud project ID for Claude Models on Google Cloud (Anthropic managed) |
| `ANTHROPIC_GOOGLE_CLOUD_WORKSPACE_ID` | Workspace ID for Claude Models on Google Cloud (Anthropic managed). |
| `ANTHROPIC_MODEL` | Name of the model setting to use (see Model Configuration) |
| `ANTHROPIC_ORGANIZATION_ID` | Organization ID for Workload Identity Federation. |
| `ANTHROPIC_PROFILE` | Name of the Anthropic profile to authenticate with, such as one created by `ant auth login` or by signing in to a Console account without an API key. |
| `ANTHROPIC_SMALL_FAST_MODEL` | \[DEPRECATED] Name of Haiku-class model for background tasks |
| `ANTHROPIC_SMALL_FAST_MODEL_AWS_REGION` | Override AWS region for the Haiku-class model when using Amazon Bedrock or Amazon Bedrock Mantle. |
| `ANTHROPIC_VERTEX_BASE_URL` | Override Google Cloud's Agent Platform endpoint URL. |
| `ANTHROPIC_VERTEX_PROJECT_ID` | GCP project ID that Google Cloud's Agent Platform requests are addressed to. |
| `ANTHROPIC_WORKSPACE_ID` | Workspace ID for workload identity federation. |
| `API_FORCE_IDLE_TIMEOUT` | Override the 5-minute body idle timeout that aborts a streaming model response when no bytes arrive. |
| `API_TIMEOUT_MS` | Time in milliseconds that each API request attempt has to receive its response headers. |
| `AWS_BEARER_TOKEN_BEDROCK` | Amazon Bedrock API key for authentication (see Amazon Bedrock API keys) |
| `BASH_DEFAULT_TIMEOUT_MS` | Default timeout for a foreground Bash or PowerShell tool command, in milliseconds (default: 120000, or 2 minutes). |
| `BASH_MAX_OUTPUT_LENGTH` | Maximum number of characters of bash output that Claude Code reads back into a command's result (default: 30000; maximum: 150000). |
| `BASH_MAX_TIMEOUT_MS` | Maximum timeout the model can set for a foreground Bash or PowerShell tool command, in milliseconds (default: 600000, or 10 minutes). |
| `BETA_TRACING_ENDPOINT` | OTLP/HTTP endpoint for detailed beta tracing: with `ENABLE_BETA_TRACING_DETAILED=1`, logs and traces go there instead of to the configured exporters. |
| `CCR_FORCE_BUNDLE` | Set to `1` to force `claude --cloud` to bundle and upload your local repository instead of cloning from its remote |
| `CLAUDECODE` | Set to `1` in subprocesses Claude Code spawns (Bash and PowerShell tools, tmux sessions, hook commands, status line commands, stdio MCP server subprocesses). |
| `CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS` | Set to `1` to disable all built-in subagent types such as Explore and Plan. |
| `CLAUDE_AGENT_SDK_MCP_NO_PREFIX` | Set to `1` to skip the `mcp__<server>__` prefix on tool names from SDK-created MCP servers. |
| `CLAUDE_ASYNC_AGENT_STALL_TIMEOUT_MS` | Stall timeout in milliseconds for subagents. |
| `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` | Set the percentage (1-100) of the auto-compact window at which auto-compaction triggers. |
| `CLAUDE_AUTO_BACKGROUND_TASKS` | Set to `1` to force-enable automatic backgrounding of long-running agent tasks. |
| `CLAUDE_AX_PREPARK_MS` | In screen reader mode, how many milliseconds Claude Code waits before it writes a new or changed line. |
| `CLAUDE_AX_SCREEN_READER` | Set to `1` to render screen-reader friendly output: flat text without decorative borders or animations. |
| `CLAUDE_AX_STARTUP_QUIET_MS` | In screen reader mode, how many milliseconds Claude Code holds the first interface render after the startup confirmation line. |
| `CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR` | Return to the original working directory after each Bash or PowerShell command in the main session |
| `CLAUDE_BYTE_STREAM_IDLE_TIMEOUT_MS` | Timeout in milliseconds for the byte-level streaming idle watchdog; when set, it takes precedence over `CLAUDE_STREAM_IDLE_TIMEOUT_MS` for that watchdog and leaves the event-level watchdog unchanged. |
| `CLAUDE_CLIENT_PRESENCE_FILE` | Path to a file that an external tool, such as a screen-lock listener, creates when you unlock your screen and deletes when you lock it. |
| `CLAUDE_CODE_ACCESSIBILITY` | Set to `1` to keep the native terminal cursor visible and disable the inverted-text cursor indicator. |
| `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD` | Set to `1` to load memory files from directories specified with `--add-dir`. |
| `CLAUDE_CODE_ALT_SCREEN_FULL_REPAINT` | Set to `1` to repaint the entire screen on every frame in fullscreen rendering instead of sending incremental updates. |
| `CLAUDE_CODE_ALWAYS_ENABLE_EFFORT` | Set to `1` to send the effort parameter with every request, even when Claude Code does not recognize the model ID as effort-capable. |
| `CLAUDE_CODE_API_KEY_HELPER_TTL_MS` | Interval in milliseconds at which credentials should be refreshed (when using `apiKeyHelper`) |
| `CLAUDE_CODE_ARTIFACT_AUTO_OPEN` | Set to `0` to stop Claude Code from opening the browser automatically when a new artifact is published |
| `CLAUDE_CODE_ARTIFACT_COMMENTS` | Set to `0` to stop the `Artifact` tool from reading and replying to comments on an artifact. |
| `CLAUDE_CODE_ARTIFACT_COMMENTS_AUTOREACT` | Set to `0` to stop Claude replying on its own to comments sent to it. |
| `CLAUDE_CODE_ARTIFACT_PUBLISH_EDITS` | Set to `0` to stop Claude from applying small changes to an artifact's local file as part of publishing it. |
| `CLAUDE_CODE_ATTRIBUTION_HEADER` | Set to `0` to omit the attribution block, which carries the client version and a prompt fingerprint, from the start of the system prompt. |
| `CLAUDE_CODE_ATTRIBUTION_PROJECT` | Name the claude.ai Project your usage is reported under: its UUID or ID. |
| `CLAUDE_CODE_AUTO_BACKGROUND_WORKER_CHECKIN_SECONDS` | Removed in v2.1.283. |
| `CLAUDE_CODE_AUTO_COMPACT_WINDOW` | Set the auto-compact window, which is how full the context gets before compaction, to a token count of `100000` or more. |
| `CLAUDE_CODE_AUTO_CONNECT_IDE` | Override automatic IDE connection. |
| `CLAUDE_CODE_AUTO_MODE_MODEL` | Sets the model for the classifier requests Claude Code sends in auto mode. |
| `CLAUDE_CODE_AUTO_MODE_SERVER` | Controls whether Claude Code asks the server to review auto mode actions. |
| `CLAUDE_CODE_AUTOMOUNT_ROOTS` | Automount root folders for Claude Code to skip when it looks in the folders above your working directory for files such as `CLAUDE.md`, skills, and `.mcp.json`. |
| `CLAUDE_CODE_AWS_CHAIN_RESOLVE_TIMEOUT_MS` | Time in milliseconds Claude Code waits for the AWS default credential provider chain to produce credentials before the request fails with `AWS default-chain credential resolve timed out` (default: `60000`). |
| `CLAUDE_CODE_BASH_EDIT_DIFF` | Set to `0` to turn off the diff of the files that changed while a Bash command ran, or `1` to record it in every permission mode. |
| `CLAUDE_CODE_BG_TASKS_REPORT_RUNNING` | Set to `0` to make a non-interactive session report an idle status to its host at every turn end, even while background work is still running. |
| `CLAUDE_CODE_BRIDGE_SESSION_ID` | Set automatically in Bash tool and hook command subprocesses while the session has an active Remote Control connection, and removed when the connection ends. |
| `CLAUDE_CODE_BS_AS_CTRL_BACKSPACE` | Set to `0` to make Claude Code read the `0x08` byte, also written `^H`, as plain Backspace, or `1` to read it as Ctrl+Backspace. |
| `CLAUDE_CODE_CERT_STORE` | Comma-separated list of CA certificate sources for TLS connections. |
| `CLAUDE_CODE_CHILD_SESSION` | Set to `1` in subprocesses Claude Code spawns via the Bash, PowerShell, and Monitor tools, hook commands, and status line commands. |
| `CLAUDE_CODE_CLIENT_CERT` | Path to client certificate file for mTLS authentication |
| `CLAUDE_CODE_CLIENT_KEY` | Path to client private key file for mTLS authentication |
| `CLAUDE_CODE_CLIENT_KEY_PASSPHRASE` | Passphrase for encrypted CLAUDE\_CODE\_CLIENT\_KEY (optional) |
| `CLAUDE_CODE_CONFIG_LOCK_WAIT_MS` | Milliseconds that a command adding or removing a `user` or `local` scope MCP server, such as `claude mcp add`, keeps trying for the lock on `~/.claude.json` before it fails. |
| `CLAUDE_CODE_CONNECT_TIMEOUT_MS` | Removed in v2.1.186 and now a no-op. |
| `CLAUDE_CODE_DEBUG_LOGS_DIR` | Override the debug log file path. |
| `CLAUDE_CODE_DEBUG_LOG_LEVEL` | Minimum log level written to the debug log file. |
| `CLAUDE_CODE_DISABLE_1M_CONTEXT` | Set to `1` to turn off 1M context window support. |
| `CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING` | Set to `1` to disable adaptive reasoning on Opus 4.6 and Sonnet 4.6 and fall back to the fixed thinking budget controlled by `MAX_THINKING_TOKENS`. |
| `CLAUDE_CODE_DISABLE_ADVISOR_TOOL` | Set to `1` to disable the advisor tool. |
| `CLAUDE_CODE_DISABLE_AGENT_VIEW` | Set to `1` to turn off background agents and agent view: `claude agents`, `--bg`, `/background`, and the on-demand supervisor. |
| `CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN` | Set to `1` to disable fullscreen rendering and use the classic main-screen renderer. |
| `CLAUDE_CODE_DISABLE_ARTIFACT` | Set to `1` to turn off the Artifact tool, which publishes session output as a private web page on claude.ai. |
| `CLAUDE_CODE_DISABLE_ATTACHMENTS` | Set to `1` to disable attachment processing. |
| `CLAUDE_CODE_DISABLE_AUTH_REFRESH_LOCK` | Set to `1` to make a Claude Code process run its `gcpAuthRefresh` or `awsAuthRefresh` command itself instead of waiting while another process runs it. |
| `CLAUDE_CODE_DISABLE_AUTO_MEMORY` | Set to `1` to disable auto memory. |
| `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` | Set to `1` to remove the `run_in_background` parameter from the Bash, PowerShell, and subagent tools and to turn off the Ctrl+B shortcut and background runs of forked skills. |
| `CLAUDE_CODE_DISABLE_BEDROCK_CONTENT_TYPE_DEFAULT` | Set to `1` to stop Claude Code from treating an Amazon Bedrock streaming response with a missing or empty `Content-Type` header as Amazon Bedrock's binary event stream. |
| `CLAUDE_CODE_DISABLE_BEDROCK_CONTENT_TYPE_GUARD` | Set to `1` to skip the check that an Amazon Bedrock streaming response carries the `application/vnd.amazon.eventstream` content-type. |
| `CLAUDE_CODE_DISABLE_BG_EXIT_HANDOFF` | Set to `1` to stop a background session's in-flight work when the supervisor stops, restarts, or updates that session's process, instead of handing it to the session's next process. |
| `CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP` | Set to `1` to stop Claude Code from terminating background shell commands under memory pressure. |
| `CLAUDE_CODE_DISABLE_BG_STABLE_PATH` | On macOS with the native installer, set to `1` to run each background session's host process from the installed binary, not `~/.local/share/claude/ClaudeCode.app`. macOS may then ask again for permissions such as fold... |
| `CLAUDE_CODE_DISABLE_BUNDLED_SKILLS` | Set to `1` to disable the skills and workflows included with Claude Code: bundled skills and workflows are removed entirely, while built-in commands like `/init` stay typable but are hidden from the model. |
| `CLAUDE_CODE_DISABLE_CFC_PROMPT` | For hosts that embed Claude Code and supply their own browser guidance. |
| `CLAUDE_CODE_DISABLE_CLAUDE_MDS` | Set to `1` to prevent loading any CLAUDE.md memory files into context, including user, project, and auto memory files |
| `CLAUDE_CODE_DISABLE_CRON` | Set to `1` to disable session-scoped scheduled tasks. |
| `CLAUDE_CODE_DISABLE_DANGEROUS_RM_TIMEOUT` | Set to `1` to turn off the `auto` and `bypassPermissions` time limit and denials on critical-path removals. |
| `CLAUDE_CODE_DISABLE_DEFERRED_TOOL_RESUME` | Set to `1` to skip a deferred tool call when you resume or continue with `-p`. |
| `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` | Set to `1` to strip pre-release `anthropic-beta` request headers, the body fields that pair with them, and beta tool-schema fields such as `defer_loading` and `eager_input_streaming` from API requests. |
| `CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS` | Set to `1` to disable the built-in Explore and Plan subagents. |
| `CLAUDE_CODE_DISABLE_FAST_MODE` | Set to `1` to disable fast mode |
| `CLAUDE_CODE_DISABLE_FEATURE_FLAGS` | Set to `1` to turn off feature-flag fetching. |
| `CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY` | Set to `1` to disable the "How is Claude doing?" session quality surveys. |
| `CLAUDE_CODE_DISABLE_FILE_CHECKPOINTING` | Set to `1` to disable file checkpointing. |
| `CLAUDE_CODE_DISABLE_FILE_MENTIONS` | Set to `1` to stop Claude Code from expanding `@` mentions of files and directories. |
| `CLAUDE_CODE_DISABLE_GIT_INSTRUCTIONS` | Set to `1` to remove built-in commit and PR workflow instructions and the git status snapshot from Claude's context. |
| `CLAUDE_CODE_DISABLE_INLINE_SHELL_RM_PROMPT` | Set to `1` to stop Claude Code from reading scripts passed to a shell with `-c`, such as `bash -c 'rm -rf ~'`, for critical-path removals. |
| `CLAUDE_CODE_DISABLE_LEGACY_MODEL_REMAP` | Set to `1` to prevent automatic remapping of Opus 4 and Opus 4.1 to the current Opus version on the Anthropic API. |
| `CLAUDE_CODE_DISABLE_MCP_TASK_BACKGROUND` | Set to `1` so that Claude waits for the result of an MCP task in an interactive terminal session. |
| `CLAUDE_CODE_DISABLE_MODEL_ACCESS_FALLBACK` | Set to `1` to stop Claude Code on Amazon Bedrock and Google Cloud's Agent Platform from switching to an older model when your account loses access to a session's model mid-session; the refused request fails at once in... |
| `CLAUDE_CODE_DISABLE_MOUNTED_DRIVE_RM_PROMPT` | Set to `1` to turn off the mounted drive prompt for paths such as `/Volumes/USB`. |
| `CLAUDE_CODE_DISABLE_MOUSE` | Set to `1` to disable mouse tracking in fullscreen rendering. |
| `CLAUDE_CODE_DISABLE_MOUSE_CLICKS` | Set to `1` to disable click, drag, and hover handling in fullscreen rendering while keeping mouse-wheel scrolling. |
| `CLAUDE_CODE_DISABLE_MTLS_RELOAD_ON_STALE_CONNECTION` | Set to `1` to stop Claude Code from re-reading the mTLS client certificate and key when an API request fails with a connection-level error, such as a connection reset or a TLS handshake error. |
| `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` | Set to any non-empty value, such as `1`, to disable nonessential network traffic: auto-updates, telemetry, error reporting, the `/feedback` command, Claude-drafted feedback, release notes, the PR and MR status badge c... |
| `CLAUDE_CODE_DISABLE_NONSTREAMING_FALLBACK` | Set to `1` to disable the non-streaming fallback when a streaming request fails mid-stream. |
| `CLAUDE_CODE_DISABLE_NOTIFICATION_PRESENCE_CHECK` | Set to `1` to keep receiving the `PushNotification` tool's desktop notification while you are typing in or focused on the terminal. |
| `CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL` | Set to `1` to disable automatic registration of the official plugin marketplace. |
| `CLAUDE_CODE_DISABLE_PERMISSION_PROMPT_NOTIFY_HOOKS` | Set to `1` to stop Claude Code from running your `Notification` hooks for unanswered permission requests in sessions where Claude Code sends them to the Agent SDK's `canUseTool` callback, which is how Claude Desktop a... |
| `CLAUDE_CODE_DISABLE_POLICY_SKILLS` | Set to `1` to skip loading skills from the system-wide managed skills directory. |
| `CLAUDE_CODE_DISABLE_POWERSHELL_CMD_RM_DENY` | Set to `1` to turn off the PowerShell tool check that denies the `cmd` built-ins `rd`, `rmdir`, `del`, and `erase` on a system path, such as a drive root or your home directory. |
| `CLAUDE_CODE_DISABLE_PROXY_SCHEME_REPAIR` | Set to `1` to have Claude Code stop at startup on a plain `host:port` in `HTTPS_PROXY` or `https_proxy` even when it starts with no terminal. |
| `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK` | Set to `1` to turn off the automatic model switch when a safety classifier flags a request, the behavior the `switchModelsOnFlag` setting controls |
| `CLAUDE_CODE_DISABLE_REPLAYED_THINKING_PROBE` | Except on a direct connection to the Claude API, Claude Code can retry a request twice after a `400` or `422` that it doesn't recognize. |
| `CLAUDE_CODE_DISABLE_RESPONSE_COMPRESSION` | Set to `1` to request uncompressed model responses if your proxy leaves compressed ones unfinished. |
| `CLAUDE_CODE_DISABLE_SHELL_HEAD_START` | Set to `1` to turn off the head start that can run your shell startup files while Claude writes the session's first Bash command, before that command's permission prompt. |
| `CLAUDE_CODE_DISABLE_SHIP` | Set to `1` to turn off `/ship` and `/steward`. |
| `CLAUDE_CODE_DISABLE_STREAM_DAMAGE_CHECK` | Set to `1` to turn off the check that fails a streamed response when a stream event's name is damaged or missing. |
| `CLAUDE_CODE_DISABLE_STRUCTURED_OUTPUTS` | Set to `1` to stop Claude Code from sending the structured-output `output_config.format` field and the `anthropic-beta` value that pairs with it, for an LLM gateway whose upstream rejects them. |
| `CLAUDE_CODE_DISABLE_SUBSTITUTION_RM_PROMPT` | Set to `1` to turn off the critical-path check for a recursive `rm` whose target is entirely the output of a command substitution, such as `rm -rf "$(cat target.txt)"`. |
| `CLAUDE_CODE_DISABLE_TERMINAL_TITLE` | Set to `1` to disable automatic terminal title updates based on conversation context. |
| `CLAUDE_CODE_DISABLE_THINKING` | Set to `1` to omit the `thinking` parameter from the API requests for the main conversation's turns, subagent turns, and the compaction summary. |
| `CLAUDE_CODE_DISABLE_ULTRAREVIEW_TRUST_CHECK` | Set to `1` so `claude ultrareview` doesn't exit with `Error: Workspace not trusted` when run without a terminal or with `CI=true`. |
| `CLAUDE_CODE_DISABLE_ULTRATHINK` | Set to `1` to turn the `ultrathink` keyword off. |
| `CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR` | Set to `1` to keep a `success` result's `is_error` field false when a `claude -p` or Agent SDK run finishes after auto mode couldn't check an action. |
| `CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT` | Set to `1` to skip proactive auto-compaction when Claude Code doesn't recognize the model ID, such as an LLM gateway alias. |
| `CLAUDE_CODE_DISABLE_VIRTUAL_SCROLL` | Set to `1` to disable virtual scrolling in fullscreen rendering and render every message in the transcript. |
| `CLAUDE_CODE_DISABLE_WEB_FETCH` | Set to `1` to turn off the WebFetch tool. |
| `CLAUDE_CODE_DISABLE_WINDOWS_SHELL_LAUNCHER` | Set to `1` to start PowerShell tool commands on Windows directly instead of through the `cmd.exe` launcher. |
| `CLAUDE_CODE_DISABLE_WORKFLOWS` | Set to `1` to disable workflows. |
| `CLAUDE_CODE_DROP_UNAVAILABLE_DEFERRED_TOOL` | Set to `1` to drop a deferred tool call whose tool isn't available when you resume with `-p`. |
| `CLAUDE_CODE_EFFORT_LEVEL` | Set the effort level for supported models. |
| `CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS` | Set to `1` to add `session_state_changed` messages, which carry the session's state, to the message stream. |
| `CLAUDE_CODE_ENABLE_AUTO_MODE` | Accepted for compatibility with older releases and has no effect. |
| `CLAUDE_CODE_ENABLE_AWAY_SUMMARY` | Override session recap availability. |
| `CLAUDE_CODE_ENABLE_BACKGROUND_PLUGIN_REFRESH` | Set to `1` to refresh plugin state at turn boundaries in non-interactive mode after a background install completes. |
| `CLAUDE_CODE_ENABLE_CFC` | Set to `1` to start a CLI session with Chrome integration on, or `0` to start with it off. |
| `CLAUDE_CODE_ENABLE_FEEDBACK_SURVEY_FOR_OTEL` | Set to `1` to route the "How is Claude doing?" session quality survey to your own OpenTelemetry collector when Anthropic-bound nonessential traffic is blocked. |
| `CLAUDE_CODE_ENABLE_FINE_GRAINED_TOOL_STREAMING` | Controls whether tool call inputs stream from the API as Claude generates them. |
| `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY` | Set to `1` to populate the `/model` picker from your gateway's `/v1/models` endpoint when `ANTHROPIC_BASE_URL` points at an Anthropic-compatible gateway such as LiteLLM, Kong, or an internal proxy. |
| `CLAUDE_CODE_ENABLE_OPUS_4_7_FAST_MODE` | Removed in v2.1.142, when the fast mode default moved from Opus 4.6 to Opus 4.7 |
| `CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION` | Set to `false` to turn off prompt suggestions, the grayed-out predictions that appear in your prompt input. |
| `CLAUDE_CODE_ENABLE_SHARE_BUNDLE` | Set to `1` to make `/share` save its report and the whole session transcript to a local archive under `~/.claude/feedback-bundles/` instead of sending the report to Anthropic. |
| `CLAUDE_CODE_ENABLE_TASKS` | Selects which task-tracking tools Claude Code provides in sessions that have them. |
| `CLAUDE_CODE_ENABLE_TELEMETRY` | Set to `1` to enable OpenTelemetry data collection for metrics and logging. |
| `CLAUDE_CODE_ENABLE_TODO_TOOLS` | Set to `1` to get the task-tracking tools on every model. |
| `CLAUDE_CODE_EVEN_MORE_DANGEROUSLY_SKIP_PERMISSIONS` | Set to `1` to run dangerous `rm` commands with no prompt in `bypassPermissions` mode, which removes a safety prompt for destructive deletes. |
| `CLAUDE_CODE_EXIT_AFTER_STOP_DELAY` | Time in milliseconds to wait after the query loop becomes idle before automatically exiting. |
| `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` | Set to `1` to enable agent teams. |
| `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE` | Set to `1` to start sessions in Code Mode, an experimental feature. |
| `CLAUDE_CODE_EXTRA_BODY` | JSON object to merge into the top level of model request bodies except on some requests outside the conversation, such as `/model` checks. |
| `CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS` | Override the default token limit for file reads, which is 25,000 tokens. |
| `CLAUDE_CODE_FORCE_SESSION_PERSISTENCE` | Set to `1` to save an interactive session and its prompt history as usual when you start it inside another Claude Code session |
| `CLAUDE_CODE_FORCE_STRIKETHROUGH` | Set to `1` to force strikethrough rendering for `~~text~~` in Claude's responses when your terminal supports it but is not auto-detected, such as over SSH without `TERM_PROGRAM` forwarded. |
| `CLAUDE_CODE_FORCE_SYNC_OUTPUT` | Set to `1` to force-enable DEC private mode 2026 synchronized output when your terminal supports it but is not auto-detected. |
| `CLAUDE_CODE_FORCE_TERMINAL_IMAGES` | Set to `1` to draw mod `Image` elements as pictures when your terminal draws kitty graphics protocol images with Unicode placeholders and you still see an `Image`'s dimmed `alt` text. |
| `CLAUDE_CODE_FORK_SUBAGENT` | Controls fork mode, which is on by default and lets Claude start forks on its own. |
| `CLAUDE_CODE_FORWARD_SUBAGENT_TEXT` | Set to `1` to emit subagent text and thinking blocks in `claude -p --output-format stream-json` output, the same behavior as the `--forward-subagent-text` flag. |
| `CLAUDE_CODE_FULL_SIGN_IN_LINK` | Set to `1` to print the full login URL. |
| `CLAUDE_CODE_GATEWAY_HINT_HEADERS` | Set to `1` to send the gateway hint headers, such as `x-claude-code-request-class` and `x-claude-code-compaction`, on a custom proxy or a third-party provider such as Amazon Bedrock or Claude Platform on AWS. |
| `CLAUDE_CODE_GATEWAY_MODEL_DISCOVERY_TIMEOUT_MS` | Timeout in milliseconds for the gateway model discovery request that `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY` turns on (default: `3000`). |
| `CLAUDE_CODE_GIT_BASH_PATH` | Windows only: path to the Git Bash executable (`bash.exe`). |
| `CLAUDE_CODE_GLOB_HIDDEN` | Set to `false` to exclude dotfiles from results when Claude invokes the Glob tool. |
| `CLAUDE_CODE_GLOB_NO_IGNORE` | Set to `false` to make the Glob tool respect `.gitignore` patterns. |
| `CLAUDE_CODE_GLOB_TIMEOUT_SECONDS` | Timeout in seconds for Glob and Grep tool searches. |
| `CLAUDE_CODE_GOAL_CHECKIN_MINUTES` | How many minutes background work can keep an active goal waiting before Claude Code asks Claude to check on it. |
| `CLAUDE_CODE_GZIP_REQUEST_BODIES` | Set to `0` to turn off gzip compression of Claude API, telemetry, and artifact publish request bodies sent to `api.anthropic.com`. |
| `CLAUDE_CODE_HIDE_CWD` | Set to `1` to hide the working directory in the startup logo. |
| `CLAUDE_CODE_IDE_HOST_OVERRIDE` | Override the host address used to connect to the IDE extension. |
| `CLAUDE_CODE_IDE_SKIP_AUTO_INSTALL` | Set to `1` to stop `/ide` from installing the IDE extension. |
| `CLAUDE_CODE_IDE_SKIP_VALID_CHECK` | Set to `1` to skip validation of IDE lockfile entries during connection. |
| `CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS` | Context size, in tokens, at which idle compaction applies to a conversation (default: `200000`). |
| `CLAUDE_CODE_LOOP_KEEPALIVE` | Set to `1` to run one extra iteration of an interactive self-paced `/loop` when its second or later iteration ends with nothing scheduled |
| `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` | How many subagents can be running in one session before the Agent tool refuses to spawn another (default: at least 20). |
| `CLAUDE_CODE_MAX_CONTEXT_TOKENS` | Override the context window size Claude Code assumes for the active model. |
| `CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH` | Maximum length in characters of MCP tool descriptions and MCP server instructions that Claude Code sends to the model. |
| `CLAUDE_CODE_MAX_OUTPUT_TOKENS` | Set the maximum number of output tokens for most requests. |
| `CLAUDE_CODE_MAX_RETRIES` | Override the number of times to retry failed API requests (default: 10). |
| `CLAUDE_CODE_MAX_SUBAGENTS_PER_SESSION` | Removed in v2.1.224 and now a no-op. |
| `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` | Number of subagent layers allowed below the main conversation (default: 3). |
| `CLAUDE_CODE_MAX_TURNS` | Cap the number of agentic turns when no explicit limit is passed. |
| `CLAUDE_CODE_MAX_WEB_SEARCHES_PER_SESSION` | Cap on WebSearch calls (default: 200). |
| `CLAUDE_CODE_MCP_ALLOWLIST_ENV` | Set to `1` to spawn stdio MCP servers with only a safe baseline environment plus the server's configured `env`, instead of inheriting your shell environment |
| `CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS` | Elapsed time in milliseconds before a still-running MCP tool call moves to a background task (default: 120000, or 2 minutes). |
| `CLAUDE_CODE_MCP_STARTUP_WAIT_MS` | How long in milliseconds the first turn of a non-interactive session waits for MCP servers that are still connecting, in place of the default first-turn wait. |
| `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT` | Idle timeout in milliseconds for MCP tool calls. |
| `CLAUDE_CODE_MESSAGING_SOCKET` | Set by Claude Code, not by you: in sessions that bind an inbox socket, Claude Code exports that socket's path to hooks and Bash commands when it binds the socket. |
| `CLAUDE_CODE_MESSAGING_TOKEN` | Set by Claude Code, not by you: in sessions that bind an inbox socket, Claude Code exports this per-session token to hooks and Bash commands alongside `CLAUDE_CODE_MESSAGING_SOCKET`. |
| `CLAUDE_CODE_NATIVE_CURSOR` | Set to `1` to show the terminal's own cursor at the input caret instead of a drawn block. |
| `CLAUDE_CODE_NEW_INIT` | Set to `1` to make `/init` run an interactive setup flow. |
| `CLAUDE_CODE_NONBLOCKING_STDOUT` | Set to `1` to write terminal output through a second non-blocking file descriptor, so a terminal that stops reading, such as a paused tmux control-mode pane or a stalled SSH connection, can't freeze Claude Code mid-se... |
| `CLAUDE_CODE_NONSTREAMING_TIMEOUT_RETRIES` | Limit how many times Claude Code re-sends a non-streaming request that times out. |
| `CLAUDE_CODE_NO_FLICKER` | Set to `1` to enable fullscreen rendering, a research preview that reduces flicker and keeps memory flat in long conversations. |
| `CLAUDE_CODE_OAUTH_REFRESH_TOKEN` | OAuth refresh token for claude.ai authentication. |
| `CLAUDE_CODE_OAUTH_SCOPES` | Space-separated OAuth scopes the refresh token was issued with, such as `"user:profile user:inference user:sessions:claude_code"`. |
| `CLAUDE_CODE_OAUTH_TOKEN` | OAuth access token for claude.ai authentication. |
| `CLAUDE_CODE_OPUS_4_6_FAST_MODE_OVERRIDE` | Removed in v2.1.160 and now a no-op. |
| `CLAUDE_CODE_OTEL_CONTENT_MAX_LENGTH` | Maximum length of content-bearing OpenTelemetry attributes (model responses, tool content, system prompts, raw API bodies), truncation marker included, in UTF-16 code units (default: 61440, i.e. 60 KB). |
| `CLAUDE_CODE_OTEL_DIAG_STDERR` | Set to `1` to write OpenTelemetry exporter diagnostic errors to stderr. |
| `CLAUDE_CODE_OTEL_FLUSH_TIMEOUT_MS` | Timeout in milliseconds for flushing pending OpenTelemetry spans (default: 5000). |
| `CLAUDE_CODE_OTEL_HEADERS_HELPER_DEBOUNCE_MS` | Interval for refreshing dynamic OpenTelemetry headers in milliseconds (default: 1740000 / 29 minutes). |
| `CLAUDE_CODE_OTEL_SHUTDOWN_TIMEOUT_MS` | Timeout in milliseconds for the OpenTelemetry exporter to finish on shutdown (default: 2000). |
| `CLAUDE_CODE_OVERLOADED_RETRY_BASE_DELAY_MS` | Starting delay in milliseconds of the backoff between retries of a request that the API rejects with a `529` overloaded error (default: 500). |
| `CLAUDE_CODE_OVERLOADED_RETRY_MAX_DELAY_MS` | Ceiling in milliseconds on the backoff between retries of a request that the API rejects with a `529` overloaded error (default: 32000). |
| `CLAUDE_CODE_PACKAGE_MANAGER_AUTO_UPDATE` | Set to `1` to let Claude Code run your package manager's upgrade command in the background when a new version is available. |
| `CLAUDE_CODE_PERFORCE_MODE` | Set to `1` to enable Perforce-aware write protection. |
| `CLAUDE_CODE_PLUGIN_CACHE_DIR` | Override the plugins root directory. |
| `CLAUDE_CODE_PLUGIN_DIRS` | Plugin directories to load for the session, each loaded the way a `--plugin-dir` flag loads it. |
| `CLAUDE_CODE_PLUGIN_DIR_WATCH` | Controls whether a mod reloads when its code changes. |
| `CLAUDE_CODE_PLUGIN_GIT_TIMEOUT_MS` | Timeout in milliseconds for cloning or refreshing a plugin marketplace (default: 120000). |
| `CLAUDE_CODE_PLUGIN_KEEP_MARKETPLACE_ON_FAILURE` | Set to `1` to skip the re-clone attempt and keep using the existing marketplace checkout when a marketplace refresh can't reach or authenticate to the remote. |
| `CLAUDE_CODE_PLUGIN_PREFER_HTTPS` | Set to `1` to clone GitHub `owner/repo` shorthand sources over HTTPS instead of SSH. |
| `CLAUDE_CODE_PLUGIN_SEED_DIR` | Path to one or more read-only plugin seed directories, separated by `:` on Unix or `;` on Windows. |
| `CLAUDE_CODE_POWERSHELL_RESPECT_EXECUTION_POLICY` | Set to `1` to stop Claude Code from passing `-ExecutionPolicy Bypass` when spawning PowerShell for tool calls, hooks, and status line commands, and respect the machine's effective execution policy instead. |
| `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` | Ceiling in milliseconds on idle waiting for background work, such as subagents and workflows, after the final turn in non-interactive mode with the `-p` flag. |
| `CLAUDE_CODE_PROCESS_WRAPPER` | Launch the processes Claude Code starts from its own binary, such as the background service that hosts agent view sessions, through a corporate launcher given as an argv prefix like `/opt/corp/launcher`. |
| `CLAUDE_CODE_PROJECT_DIR_NAME` | Set together with `CLAUDE_CONFIG_DIR` to choose the `projects/` directory name Claude Code stores that session's transcripts and auto memory under, in place of one derived from the working directory path. |
| `CLAUDE_CODE_PROMPT_CACHE_TTL` | Set `5m` or `1h`, the only values Claude Code accepts, to choose the prompt cache TTL for the main conversation: your interactive, `-p`, and SDK turns, plus the helpers that run inline with them. |
| `CLAUDE_CODE_PROPAGATE_TRACEPARENT` | Set to `1` to propagate W3C trace context when `ANTHROPIC_BASE_URL` points at a custom proxy. |
| `CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST` | Set by host platforms that embed Claude Code and manage model provider routing on its behalf. |
| `CLAUDE_CODE_PROXY_RESOLVES_HOSTS` | Set to `1` to allow the proxy to perform DNS resolution instead of the caller. |
| `CLAUDE_CODE_REMOTE` | Set automatically to `true` when Claude Code is running as a cloud session. |
| `CLAUDE_CODE_REMOTE_SESSION_ID` | Set automatically in cloud sessions to the current session's ID. |
| `CLAUDE_CODE_RESTRICTED` | Set to `1` to start the session in restricted mode, the same as passing `--restricted`. |
| `CLAUDE_CODE_RESUME_HINT_COMMAND` | In a wrapper script that starts Claude Code, set this to the name you type to run the wrapper, such as `mytool`. |
| `CLAUDE_CODE_RESUME_INTERRUPTED_TURN` | Set to `1` to automatically resume if the previous session ended mid-turn. |
| `CLAUDE_CODE_RESUME_INTERRUPTED_TURN_MAX_AGE_MS` | Maximum age in milliseconds of the last transcript message for a session that ended mid-turn to continue automatically on resume. |
| `CLAUDE_CODE_RESUME_PROMPT` | Override the continuation message Claude Code sends to Claude when `CLAUDE_CODE_RESUME_INTERRUPTED_TURN` continues an interrupted turn instead of resending its prompt, or when you resume a deferred tool call with `-p`. |
| `CLAUDE_CODE_RESUME_SHOWS_CUT_OFF_CALLS` | Set to `1` to keep interrupted tool calls, marked as cut off, in a turn that `CLAUDE_CODE_RESUME_INTERRUPTED_TURN` continues. |
| `CLAUDE_CODE_RETRY_WATCHDOG` | Set to `1` for unattended sessions. |
| `CLAUDE_CODE_RETRY_WATCHDOG_MAX_WAIT_MS` | Maximum time in milliseconds that each API request spends waiting out `429` and `529` errors when `CLAUDE_CODE_RETRY_WATCHDOG` is set. |
| `CLAUDE_CODE_RETRY_WATCHDOG_USAGE_LIMIT_RECHECK_MS` | Minimum interval in milliseconds between checks of whether a usage limit was already lifted, while a request waits for that limit to reset with `CLAUDE_CODE_RETRY_WATCHDOG` set. |
| `CLAUDE_CODE_SAFE_MODE` | Set to `1` to start in safe mode and troubleshoot a broken configuration. |
| `CLAUDE_CODE_SCRIPT_CAPS` | JSON object limiting how many times specific scripts may be invoked per session when `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB` is set. |
| `CLAUDE_CODE_SCROLL_SPEED` | Set the mouse wheel scroll multiplier in fullscreen rendering. |
| `CLAUDE_CODE_SEND_FEEDBACK` | Set to `0` to turn off Claude-drafted feedback for a session. |
| `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS` | Override the time budget in milliseconds for SessionEnd hooks. |
| `CLAUDE_CODE_SESSION_ID` | Set automatically to the current session ID in Bash and PowerShell tool subprocesses, hook command subprocesses, and stdio MCP server subprocesses. |
| `CLAUDE_CODE_SHELL` | Set the shell Claude Code uses to run Bash tool commands. |
| `CLAUDE_CODE_SHELL_PREFIX` | Command prefix that wraps shell commands Claude Code spawns: Bash tool calls, hook commands, status line commands, and stdio MCP server startup commands. |
| `CLAUDE_CODE_SIMPLE` | Set to `1` to run with a minimal system prompt and the Bash, file read, and file edit tools. |
| `CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT` | Choose between Claude Code's full system prompt and a shorter one with abbreviated tool descriptions. |
| `CLAUDE_CODE_SKIP_ANTHROPIC_AWS_AUTH` | Skip client-side authentication for Claude Platform on AWS, for gateways that sign requests themselves |
| `CLAUDE_CODE_SKIP_ANTHROPIC_GOOGLE_CLOUD_AUTH` | Skip Google Cloud authentication for Claude Models on Google Cloud (Anthropic managed), for gateways that attach the credentials themselves |
| `CLAUDE_CODE_SKIP_AWS_CRED_CACHE` | Set to `1` to turn off the in-process cache of credentials resolved from the AWS default credential provider chain, so Claude Code resolves the chain on every API request. |
| `CLAUDE_CODE_SKIP_BEDROCK_AUTH` | Skip AWS authentication for Amazon Bedrock (for example, when using an LLM gateway) |
| `CLAUDE_CODE_SKIP_FAST_MODE_NETWORK_ERRORS` | Set to `1` to treat a failed fast mode availability check as available, for networks that block the check's direct request to `api.anthropic.com`. |
| `CLAUDE_CODE_SKIP_FAST_MODE_ORG_CHECK` | Set to `1` to skip the client-side fast mode availability check, for proxies that intercept the check's request rather than refuse it |
| `CLAUDE_CODE_SKIP_FOUNDRY_AUTH` | Skip Azure authentication for Microsoft Foundry, for a proxy or gateway that injects its own `Authorization` header. |
| `CLAUDE_CODE_SKIP_MANTLE_AUTH` | Skip AWS authentication for Amazon Bedrock Mantle (for example, when using an LLM gateway) |
| `CLAUDE_CODE_SKIP_MODEL_ACCESS_MEMORY` | The startup model checks on Amazon Bedrock and Google Cloud's Agent Platform remember on this machine which models they found your account can't invoke, for up to a day. |
| `CLAUDE_CODE_SKIP_PROMPT_HISTORY` | Set to `1` to skip writing prompt history and session transcripts to disk. |
| `CLAUDE_CODE_SKIP_VERTEX_AUTH` | Skip Google authentication for Google Cloud's Agent Platform (for example, when using an LLM gateway) |
| `CLAUDE_CODE_STARTUP_FAILURE_RESULTS` | Set to `1` to have a session started with `--output-format stream-json` write a result message naming why Claude Code refused to start for startup failures that otherwise end with stderr alone. |
| `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP` | Maximum number of consecutive times a Stop or SubagentStop hook may block the turn from ending before Claude Code overrides it and ends the turn anyway (default: 8). |
| `CLAUDE_CODE_STRICT_INLINE_SHELL_RM_PROMPT` | Set to `1` to flag more of the `-c` scripts that Claude Code can't check, including ones that name neither `rm` nor `rmdir`. |
| `CLAUDE_CODE_SUBAGENT_EFFORT` | The default effort level for subagents and workflow agents: `low`, `medium`, `high`, `xhigh`, or `max`. |
| `CLAUDE_CODE_SUBAGENT_HISTORY` | Set to `0` to hide the **Earlier in this session** row in `/tasks`. |
| `CLAUDE_CODE_SUBAGENT_MODEL` | The default model for subagents, agent team teammates, and workflow agents that aren't assigned a model another way. |
| `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` | Set to `1` to force one model onto subagents, teammates, and workflow agents. |
| `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` | Set `5m` or `1h`, the only values Claude Code accepts, to choose the prompt cache TTL for requests outside the main conversation, such as subagents, workflows, and background work. |
| `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB` | Set to `1` to strip credentials from the environments of the subprocesses Claude Code starts, such as Bash commands, hooks, and stdio MCP servers. |
| `CLAUDE_CODE_SYNC_PLUGIN_INSTALL` | Set to `1` in non-interactive mode with the `-p` flag to wait for plugin installation to complete before the first query. |
| `CLAUDE_CODE_SYNC_PLUGIN_INSTALL_TIMEOUT_MS` | Timeout in milliseconds for the stage of synchronous plugin installation that includes adding marketplaces. |
| `CLAUDE_CODE_SYNC_SKILLS` | Set to `1` to make Claude Code download the skills enabled for your claude.ai account. |
| `CLAUDE_CODE_SYNC_SKILLS_INSTALL_TIMEOUT_MS` | Timeout in milliseconds for the skills resync that runs mid-session when an app built on the Agent SDK reloads skills (default: 30000). |
| `CLAUDE_CODE_SYNC_SKILLS_WAIT_TIMEOUT_MS` | Timeout in milliseconds for the first query to wait for the initial skill list when `CLAUDE_CODE_SYNC_SKILLS` is set (default: 5000). |
| `CLAUDE_CODE_SYNTAX_HIGHLIGHT` | Set to `false` to disable syntax highlighting in diff output. |
| `CLAUDE_CODE_TASK_LIST_ID` | Share a task list across sessions. |
| `CLAUDE_CODE_TMPDIR` | Override the temp directory used for internal temp files. |
| `CLAUDE_CODE_TMUX_TRUECOLOR` | Set to any non-empty value, such as `1`, to allow 24-bit truecolor output inside tmux. **Setting it to `0` or `false` still allows truecolor**, unlike most on/off variables; unset the variable to restore the 256-color... |
| `CLAUDE_CODE_TOOL_MEMORY_CGROUP_EXCLUDE` | On Linux and WSL, set to a comma-separated list of the kinds of processes Claude Code excludes from the tool memory cap, such as `mcp` or `lsp`. |
| `CLAUDE_CODE_TOOL_MEMORY_LIMIT` | On Linux and WSL, set to a size such as `4G` to cap the memory that Bash and PowerShell tool commands can use, and Monitor tool commands on v2.1.246 or later. |
| `CLAUDE_CODE_TRANSCRIPT_LOCAL_GC` | Set to `1` to limit how large the transcript file of a long `-p` or Agent SDK session grows. |
| `CLAUDE_CODE_USER_DIALOG_TIMEOUT_MS` | Deadline in milliseconds for the dialogs that `dialogExpiry` covers. |
| `CLAUDE_CODE_USE_ANTHROPIC_AWS` | Use Claude Platform on AWS |
| `CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD` | Use Claude Models on Google Cloud (Anthropic managed) |
| `CLAUDE_CODE_USE_BEDROCK` | Use Amazon Bedrock |
| `CLAUDE_CODE_USE_FOUNDRY` | Use Microsoft Foundry |
| `CLAUDE_CODE_USE_MANTLE` | Use the Amazon Bedrock Mantle endpoint |
| `CLAUDE_CODE_USE_POWERSHELL_TOOL` | Controls the PowerShell tool. |
| `CLAUDE_CODE_USE_VERTEX` | Use Google Cloud's Agent Platform |
| `CLAUDE_CODE_WARN_DISK_FREE_GIB` | Set to a whole number of GiB, such as `10`, to have Claude Code warn Claude when free space on the working directory's filesystem falls below that amount. |
| `CLAUDE_CODE_WARN_MEMORY_FREE_GIB` | On Linux and WSL, set to a whole number of GiB such as `4` to have Claude Code warn Claude when available memory falls below that amount. |
| `CLAUDE_CODE_WEBFETCH_CACHE_TTL_MS` | Set to the number of milliseconds WebFetch keeps each fetched page cached. |
| `CLAUDE_CODE_WEBFETCH_DEADLINE_MS` | Upper bound in milliseconds on how long WebFetch waits for a page to download, including any redirects it follows. |
| `CLAUDE_CODE_WEBFETCH_SILENCE_MS` | Upper bound in milliseconds on how long WebFetch waits with no data arriving before the fetch fails with a message such as `No data for 30s`. |
| `CLAUDE_CODE_WEB_SEARCH_REFILLS_PER_HOUR` | Rate at which a session's WebSearch limit refills, in calls per hour. |
| `CLAUDE_CODE_WORKER_CHECKIN_SCHEDULE` | When `CLAUDE_AUTO_BACKGROUND_TASKS` is set to `1`, how long Claude Code waits before each reminder to Claude to check on background subagents that are still running. |
| `CLAUDE_CODE_WORKFLOW_MAX_CONCURRENT_AGENTS` | How many agents a single workflow run executes at once, from `1` to `256`. |
| `CLAUDE_CODE_WORKFLOW_PREFIX_STAGGER_MS` | Upper bound in milliseconds on how long a workflow agent waits for a same-prefix sibling's first response to begin before sending its own first request. |
| `CLAUDE_CODE_YOU_SHOULD_KNOW_DEBUG` | Set to `1` to show, above the prompt, a line for each of the last three checks the You should know mod made in this session. |
| `CLAUDE_CONFIG_DIR` | Override the configuration directory (default: `~/.claude`). |
| `CLAUDE_EFFORT` | Set automatically in Bash tool subprocesses and hook commands to the effort level setting when the subprocess starts: `low`, `medium`, `high`, `xhigh`, or `max`. |
| `CLAUDE_ENABLE_BYTE_WATCHDOG` | Set to `1` to force-enable the byte-level streaming idle watchdog, or set to `0` to force-disable it. |
| `CLAUDE_ENABLE_BYTE_WATCHDOG_BEDROCK` | Set to `1` to enable the byte-level streaming idle watchdog on Amazon Bedrock `vnd.amazon.eventstream` responses, which also enables the first-byte deadline on Bedrock streaming requests. |
| `CLAUDE_ENABLE_STREAM_WATCHDOG` | Set to `0` to force-disable the event-level streaming idle watchdog, or set to `1` to force-enable it. |
| `CLAUDE_ENV_FILE` | Path to a shell script whose contents Claude Code runs before each Bash command in the same shell process, so exports in the file are visible to the command. |
| `CLAUDE_JOB_DIR` | Set by Claude Code in each background session to that session's `~/.claude/jobs/<id>` directory. |
| `CLAUDE_PID` | Claude Code sets this to its own process ID in the subprocesses it spawns: Bash and PowerShell tool commands and hook commands. |
| `CLAUDE_REMOTE_CONTROL_SESSION_NAME_PREFIX` | Prefix for auto-generated Remote Control session names when no explicit name is provided. |
| `CLAUDE_STREAM_FIRST_BYTE_TIMEOUT_MS` | Deadline in milliseconds for the first response byte of a streaming request, on the connections where the first-byte deadline runs. |
| `CLAUDE_STREAM_IDLE_TIMEOUT_MS` | Timeout in milliseconds before the event- and byte-level streaming idle watchdogs close a stalled connection. |
| `CLAUDE_SUBAGENT_BG_SHELL_MAX_MS` | Removed in v2.1.260 and now a no-op. |
| `DEBUG` | Set to `1` to enable debug mode, equivalent to launching with `--debug`. |
| `DISABLE_AUTOUPDATER` | Set to `1` to disable automatic background updates. |
| `DISABLE_AUTO_COMPACT` | Set to `1` to disable automatic compaction, along with idle compaction. |
| `DISABLE_COMPACT` | Set to `1` to disable all compaction, including `/compact` and the rewind menu's summarize options |
| `DISABLE_COST_WARNINGS` | Set to `1` to disable cost warning messages |
| `DISABLE_DOCTOR_COMMAND` | Set to `1` to hide the `/doctor` setup checkup skill and its `/checkup` alias. |
| `DISABLE_ERROR_REPORTING` | Set to any non-empty value, such as `1`, to opt out of error reporting. **Setting it to `0` or `false` still opts out**, unlike most on/off variables; unset the variable to turn error reporting back on |
| `DISABLE_EXTRA_USAGE_COMMAND` | Set to `1` to hide the `/usage-credits` command that lets users purchase additional usage beyond rate limits |
| `DISABLE_FEEDBACK_COMMAND` | Set to `1` to disable the `/feedback` command and Claude-drafted feedback. |
| `DISABLE_GROWTHBOOK` | Set to `1` to turn off feature-flag fetching. |
| `DISABLE_INSTALLATION_CHECKS` | Set to `1` to disable installation warnings. |
| `DISABLE_INSTALL_GITHUB_APP_COMMAND` | Set to `1` to hide the `/install-github-app` command. |
| `DISABLE_INTERLEAVED_THINKING` | Set to `1` to prevent sending the interleaved-thinking beta header. |
| `DISABLE_LOGIN_COMMAND` | Set to `1` to hide the `/login` command. |
| `DISABLE_LOGOUT_COMMAND` | Set to `1` to hide the `/logout` command |
| `DISABLE_PROMPT_CACHING` | Set to `1` to disable prompt caching for all models (takes precedence over per-model settings) |
| `DISABLE_PROMPT_CACHING_FABLE` | Set to `1` to disable prompt caching for Fable models |
| `DISABLE_PROMPT_CACHING_HAIKU` | Set to `1` to disable prompt caching for the default Haiku model, wherever it runs |
| `DISABLE_PROMPT_CACHING_OPUS` | Set to `1` to disable prompt caching for the default Opus model |
| `DISABLE_PROMPT_CACHING_SONNET` | Set to `1` to disable prompt caching for the default Sonnet model |
| `DISABLE_TELEMETRY` | Set to any non-empty value, such as `1`, to opt out of telemetry. **Setting it to `0` or `false` still opts out**, unlike most on/off variables; unset the variable to turn telemetry back on. |
| `DISABLE_UPDATES` | Set to `1` to block all updates including manual `claude update` and `claude install`. |
| `DISABLE_UPGRADE_COMMAND` | Set to `1` to hide the `/upgrade` command |
| `DO_NOT_TRACK` | Set to `1` to opt out of telemetry, with the same effect as `DISABLE_TELEMETRY`, including on feature-flag fetching. |
| `ENABLE_BETA_TRACING_DETAILED` | Set to `1`, and set `BETA_TRACING_ENDPOINT` to your OTLP/HTTP collector endpoint, to turn on detailed beta tracing, which adds content-bearing span attributes and the `claude_code.hook` span. |
| `ENABLE_CLAUDEAI_MCP_SERVERS` | Set to `false` to stop Claude Code from fetching claude.ai MCP servers. |
| `ENABLE_PROMPT_CACHING_1H` | Set to `1` to request a 1-hour prompt cache TTL instead of the default 5 minutes. |
| `ENABLE_PROMPT_CACHING_1H_BEDROCK` | Deprecated. |
| `ENABLE_TOOL_SEARCH` | Controls MCP tool search. |
| `FORCE_AUTOUPDATE_PLUGINS` | Set to `1` to force plugin auto-updates even when the main auto-updater is disabled via `DISABLE_AUTOUPDATER` |
| `FORCE_HYPERLINK` | Set to `1` to enable clickable OSC 8 hyperlinks when your terminal supports them but isn't auto-detected. |
| `FORCE_PROMPT_CACHING_5M` | Set to `1` to force the 5-minute prompt cache TTL even when 1-hour TTL would otherwise apply. |
| `HTTP_PROXY` | Specify HTTP proxy server for network connections |
| `HTTPS_PROXY` | Specify HTTPS proxy server for network connections |
| `IS_DEMO` | Set to any non-empty value, such as `1`, to enable demo mode: hides your email and organization name from the header and `/status` output, and skips onboarding. **Setting it to `0` or `false` still enables demo mode**... |
| `MAX_MCP_OUTPUT_TOKENS` | Maximum number of tokens allowed in MCP tool responses (default: 25000). |
| `MAX_STRUCTURED_OUTPUT_RETRIES` | Number of attempts Claude Code allows when the model's response fails validation against the `--json-schema` in non-interactive mode with the `-p` flag; after that many failed attempts with no valid output, the run fa... |
| `MAX_THINKING_TOKENS` | Fixed token budget for extended thinking. |
| `MCP_CLIENT_SECRET` | OAuth client secret for MCP servers that require pre-configured credentials. |
| `MCP_CONNECTION_NONBLOCKING` | Controls whether startup waits for MCP servers to connect before the first query. |
| `MCP_CONNECT_TIMEOUT_MS` | How long blocking MCP startup waits, in milliseconds, for the connection batch before snapshotting the tool list (default: 5000). |
| `MCP_DISCOVERY_CACHE` | Turns the MCP discovery cache on or off. |
| `MCP_DISCOVERY_CACHE_MAX_STALE_S` | Maximum age, in seconds, of a discovery-cache entry (default: 14400, or 4 hours). |
| `MCP_DISCOVERY_CACHE_STRIKES` | At a start where a discovery-cache entry is older than `MCP_DISCOVERY_CACHE_TTL_S`, Claude Code refreshes it in the background. |
| `MCP_DISCOVERY_CACHE_TTL_S` | Seconds for which Claude Code uses a discovery-cache entry without refreshing it (default: 900). |
| `MCP_OAUTH_CALLBACK_PORT` | Fixed port for the OAuth redirect callback, as an alternative to `--callback-port` when adding an MCP server with pre-configured credentials |
| `MCP_PROTOCOL_NEGOTIATION` | On the v2 MCP client runtime only, controls whether Claude Code probes servers for MCP protocol revision 2026-07-28. |
| `MCP_REMOTE_SERVER_CONNECTION_BATCH_SIZE` | Maximum number of remote MCP servers (HTTP/SSE) to connect in parallel during startup (default: 20) |
| `MCP_SDK_GENERATION` | Pin which MCP client runtime this process connects to MCP servers with: `v1`, built on MCP TypeScript SDK 1.x, or `v2`, built on MCP TypeScript SDK 2.0. |
| `MCP_SERVER_CONNECTION_BATCH_SIZE` | Maximum number of local MCP servers (stdio) to connect in parallel during startup (default: 3) |
| `MCP_TIMEOUT` | Timeout in milliseconds for MCP server startup (default: 30000, or 30 seconds) |
| `MCP_TOOL_TIMEOUT` | Timeout in milliseconds for MCP tool execution (default: 100000000, about 28 hours). |
| `NO_PROXY` | List of domains and IPs to which requests will be directly issued, bypassing proxy |
| `OTEL_ATTRIBUTE_VALUE_LENGTH_LIMIT` | Standard OpenTelemetry SDK limit on attribute value length. |
| `OTEL_LOG_ASSISTANT_RESPONSES` | Set to `1` to include the model's response text on `assistant_response` OpenTelemetry log events. |
| `OTEL_LOG_MANAGED_SETTINGS` | Set to `1` to add the redacted managed settings, and a SHA-256 digest of the settings before redaction, to `managed_settings_resolved` OpenTelemetry log events. |
| `OTEL_LOG_RAW_API_BODIES` | Emit Anthropic Messages API request and response JSON as `api_request_body` / `api_response_body` log events. |
| `OTEL_LOG_TOOL_CONTENT` | Set to `1` to include tool content in the `tool.output` OpenTelemetry span event. |
| `OTEL_LOG_TOOL_DETAILS` | Set to `1` to include tool input arguments; MCP server names; user-authored workflow names; raw error strings on tool failures; the refusal `category` on `api_refusal` events; real agent, skill, plugin, and MCP server... |
| `OTEL_LOG_USER_PROMPTS` | Set to `1` to include user prompt text in OpenTelemetry traces and logs. |
| `OTEL_METRICS_INCLUDE_ACCOUNT_UUID` | Set to `false` to exclude account UUID from metric and event attributes (default: included). |
| `OTEL_METRICS_INCLUDE_ENTRYPOINT` | Set to `true` to include the session entrypoint in metric and event attributes (default: excluded). |
| `OTEL_METRICS_INCLUDE_REPOSITORY` | Set to `true` to tag OpenTelemetry metrics and events with `vcs.*` attributes identifying the session's repository (default: excluded). |
| `OTEL_METRICS_INCLUDE_RESOURCE_ATTRIBUTES` | As of v2.1.161, Claude Code attaches `OTEL_RESOURCE_ATTRIBUTES` keys to metric datapoint labels. |
| `OTEL_METRICS_INCLUDE_SESSION_ID` | Set to `false` to exclude session ID from metric and event attributes (default: included). |
| `OTEL_METRICS_INCLUDE_VERSION` | Set to `true` to include Claude Code version in metric and event attributes (default: excluded). |
| `OTEL_RESOURCE_INCLUDE_HOST` | Set to `1` to add the machine's name and ID to OpenTelemetry resource attributes as `host.name` and `host.id` (default: excluded). |
| `SLASH_COMMAND_TOOL_CHAR_BUDGET` | Override the character budget for skill metadata shown to the Skill tool. |
| `TASK_MAX_OUTPUT_LENGTH` | Removed in v2.1.277 and now a no-op, together with the `TaskOutput` tool it sized. |
| `USE_BUILTIN_RIPGREP` | Set to `0` to use system-installed `rg` instead of `rg` included with Claude Code |
| `VERTEX_REGION_CLAUDE_3_5_HAIKU` | Override region for Claude 3.5 Haiku when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_3_5_SONNET` | Override region for Claude 3.5 Sonnet when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_3_7_SONNET` | Override region for Claude 3.7 Sonnet when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_4_0_OPUS` | Override region for Claude Opus 4 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_4_0_SONNET` | Override region for Claude Sonnet 4 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_4_1_OPUS` | Override region for Claude Opus 4.1 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_4_5_OPUS` | Override region for Claude Opus 4.5 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_4_5_SONNET` | Override region for Claude Sonnet 4.5 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_4_6_OPUS` | Override region for Claude Opus 4.6 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_4_6_SONNET` | Override region for Claude Sonnet 4.6 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_4_7_OPUS` | Override region for Claude Opus 4.7 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_4_8_OPUS` | Override region for Claude Opus 4.8 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_5_5_OPUS` | Override region for Claude Opus 5.5 when using Google Cloud's Agent Platform. |
| `VERTEX_REGION_CLAUDE_5_5_SONNET` | Override region for Claude Sonnet 5.5 when using Google Cloud's Agent Platform. |
| `VERTEX_REGION_CLAUDE_5_OPUS` | Override region for Claude Opus 5 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_5_SONNET` | Override region for Claude Sonnet 5 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_FABLE_5` | Override region for Claude Fable 5 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_FABLE_5_1` | Override region for Claude Fable 5.1 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_FABLE_5_2` | Override region for Claude Fable 5.2 when using Google Cloud's Agent Platform. |
| `VERTEX_REGION_CLAUDE_HAIKU_4_5` | Override region for Claude Haiku 4.5 when using Google Cloud's Agent Platform |
| `VERTEX_REGION_CLAUDE_HAIKU_5_5` | Override region for Claude Haiku 5.5 when using Google Cloud's Agent Platform. |

### Subprocess environment scrub

With `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1`, Claude Code removes credentials from subprocess environments (Bash commands, hooks, stdio MCP servers) while keeping them for its own API calls. It recognises credentials by variable name or value shape: `ANTHROPIC_API_KEY`, `AWS_SECRET_ACCESS_KEY`, `NPM_TOKEN`, `DB_PASSWORD`, a `DATABASE_URL` with a password, and `CLAUDE_CONFIG_DIR` are removed; passwords are cut from `PIP_INDEX_URL`/`NPM_CONFIG_REGISTRY`; `GITHUB_TOKEN`/`GH_TOKEN` (and enterprise variants), `HTTP(S)_PROXY`, and `GIT_CONFIG_*` are left in place. On Linux it also runs Bash in an isolated PID namespace (`ps`/`kill` cannot see host processes). Treat it as one layer alongside narrow permission rules.

### Feature-flag fetching

Claude Code fetches feature flags from Anthropic. The fetch is skipped when `CLAUDE_CODE_DISABLE_FEATURE_FLAGS`, `DISABLE_TELEMETRY`, `DO_NOT_TRACK` or `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` is set, on third-party providers (Bedrock, Vertex/Agent Platform, Foundry, Claude Platform on AWS) unless `CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST` is set, and in Claude apps gateway sessions. Flag-gated features then become unavailable, including Remote Control, `claude import`, `/skill-doctor`, skills from MCP servers, `claude mcp add --web`, and MCP tasks outside interactive sessions. Flags fetched in a session are cached on disk, so a brand-new install or CI container may lack flag-gated features in its first session.

## Gotchas

- `/config` does not list every key; most keys must be edited in a file.
- A key in the wrong scope is silently ignored (with a warning for some). Check the Scope column before committing a key to `.claude/settings.json`.
- If `~/.claude/settings.json` is read-only (for example generated by a dotfiles tool), choices saved with `/model` or `/config` last only for the current session.
- "Yes, and don't ask again" writes an `allow` rule to the local file; it does not outrank an `ask` rule from project or managed settings.
- The system prompt is not published; use `CLAUDE.md` or `--append-system-prompt` for standing instructions.

## Sources

- Settings files and precedence: <https://code.claude.com/docs/en/settings.md> (formerly <https://docs.claude.com/en/docs/claude-code/settings>)
- All settings (key reference): <https://code.claude.com/docs/en/settings-reference.md>
- Environment variables: <https://code.claude.com/docs/en/env-vars.md>
- Deploy managed settings: <https://code.claude.com/docs/en/managed-settings.md>
- Example settings files: <https://code.claude.com/docs/en/settings-example.md>
- Claude directory reference: <https://code.claude.com/docs/en/claude-directory.md>
