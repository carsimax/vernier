# Permissions, sandboxing and authentication

Claude Code decides whether each tool call runs, prompts, or is refused from four inputs: the **permission mode**, **permission rules** (`allow` / `ask` / `deny`), **hooks** (and mods), and the optional OS-level **sandbox** around shell commands. Permission rules are enforced by Claude Code, not by the model: instructions in `CLAUDE.md` or the prompt do not change them.

Related: [settings.md](./settings.md) (where `permissions` and `sandbox` keys live, precedence, full key table), [hooks.md](./hooks.md) (`PreToolUse`, `PermissionRequest`), [mcp.md](./mcp.md) (MCP tool naming), [memory-and-rules.md](./memory-and-rules.md).

> Source snapshot: official docs at `code.claude.com/docs/en/` (permissions, permission-modes, sandboxing, security, authentication) fetched 2026-12-07. Version numbers are quoted from the docs.

## Default approval behaviour

| Tool type | Example | Approval required (Manual mode) | "Yes, and don't ask again" |
| :- | :- | :- | :- |
| Read-only | Read, Grep | No, inside working directories | n/a |
| Bash | Shell commands | Yes, except built-in read-only commands | Permanent per repository and command |
| File modification | Edit, Write | Yes (except Claude Code's own plan and auto memory files) | Until session end |
| Web fetch | WebFetch | Yes, except preapproved documentation domains | Permanent per repository and domain |
| Web search | WebSearch | Yes | Permanent per repository |

Permanent approvals are saved as `allow` rules in `.claude/settings.local.json` at the git repository root (main checkout for worktrees). Compound commands save one rule per subcommand that needed approval. On most prompts, `Tab` on Yes/No opens a comment field that is sent to Claude with the answer.

## Permission modes

| Mode | What runs without asking | Best for |
| :- | :- | :- |
| `default` (labelled **Manual**; alias `manual`) | Reads inside working directories and actions needing no approval | Sensitive work, unfamiliar code |
| `acceptEdits` | Reads, file edits, and `mkdir`, `touch`, `rm`, `rmdir`, `mv`, `cp`, `sed` on in-scope paths | Iterating while reviewing via `git diff` |
| `plan` | Reads and read-only commands (plus classifier-approved commands when auto mode is available and `useAutoModeDuringPlan` is on); no source edits until the plan is approved | Exploring before changing |
| `auto` | Everything, with a background classifier reviewing actions | Long tasks, fewer prompts |
| `dontAsk` | Reads and pre-approved tools; anything that would prompt is denied | Locked-down CI and scripts |
| `bypassPermissions` | Everything (except the list below) | Isolated containers/VMs only |

Notes:

- Since v2.1.283, `auto` is the built-in starting mode for interactive terminal and VS Code sessions when available. Auto mode requires a supported model (Anthropic API: Opus 4.6+, Sonnet 4.6+, Haiku 5.5, Fable; Bedrock/Vertex/Foundry/gateway: Sonnet 5+, Opus 4.7+, Haiku 5.5, Fable) and can be disabled by admins.
- **Switching** (CLI): `Shift+Tab` cycles `default` -> `acceptEdits` -> `plan` -> optional modes (`bypassPermissions` first, `auto` last). From `auto`, the first press goes to `default`. `bypassPermissions` joins the cycle only when started with `--permission-mode bypassPermissions`, `--dangerously-skip-permissions`, `--allow-dangerously-skip-permissions`, or `defaultMode: "bypassPermissions"` in user, `--settings` or managed settings. `dontAsk` is never in the cycle. Status-bar labels: `⏸ manual mode on`, `⏵⏵ accept edits on`, `⏸ plan mode on`, `⏵⏵ auto mode on`, `⏵⏵ don't ask on`, `⏵⏵ bypass permissions on`.
- **Starting mode**: `claude --permission-mode <mode>` or `permissions.defaultMode`. `auto` and `bypassPermissions` do not take effect from project or local settings.
- **Disabling**: `permissions.disableBypassPermissionsMode: "disable"` and `disableAutoMode: "disable"` (most useful in managed settings; usable from any scope).
- `permissions.denyInsteadOfPrompting: true` (user or managed settings, or `--settings`) denies any call that would wait on a prompt, while keeping the current mode. Useful for unattended sessions.
- Cloud sessions ignore `dontAsk` and `bypassPermissions` set in settings files.

### Actions no mode auto-approves

Even in `bypassPermissions`: tools matched by an explicit `ask` rule; connector tools an organization set to `ask`; `AskUserQuestion` and MCP tools marked `requiresUserInteraction`; the first file transfer to a connector (other than Google Drive, Gmail, Microsoft 365); recognised `rm`/`rmdir` **critical-path removals** (root, home, working directory...) and commands flagged `Dangerous rm operation not ruled out`; cross-session messaging safeguards; reads/writes blocked by `permissions.blockReadsOutsideWorkingDirectories` / `blockWritesOutsideWorkingDirectories`.

### Protected paths

| Mode | Writes to protected paths |
| :- | :- |
| `default`, `acceptEdits` | Prompted |
| `plan` | Classifier when auto mode is available, else prompted |
| `auto` | Classifier decides |
| `dontAsk` | Denied |
| `bypassPermissions` | Allowed |

Protected directories: `.git`, `.config/git`, `.vscode`, `.idea`, `.husky`, `.cargo`, `.devcontainer`, `.yarn`, `.mvn`, `.claude` (except `.claude/worktrees/`, the session's plan files, background-session scratch dirs, and Markdown in auto memory / agent memory directories), `--plugin-dir` directories, `~/.claude/dev-mods/`. Protected files include shell rc files (`.bashrc`, `.zshrc`, `.profile`, `.envrc`...), `.gitconfig`, `.gitmodules`, package-manager configs (`.npmrc`, `.yarnrc*`, `bunfig.toml`...), `.pre-commit-config.yaml`, lefthook files, `.devcontainer.json`, `.mcp.json`, `.claude.json`, server-managed settings copies, and files passed to `--settings`, `--mcp-config`, `--agents`. `permissions.allow` rules (for example `Edit(.claude/**)`) do **not** pre-approve protected-path writes; prompts offer a session-scoped "allow Claude to edit files in this project's .claude folder" option instead.

## Rule evaluation

- Rules live in `permissions.allow`, `permissions.ask`, `permissions.deny` in any settings file, plus `--allowedTools` / `--disallowedTools` on the CLI. Manage interactively with `/permissions` (shows each rule's source file; edits apply from the next tool call).
- **Order: deny, then ask, then allow.** First match wins; specificity does not matter. `Bash(aws *)` in deny blocks `aws s3 ls` even if `Bash(aws s3 ls)` is allowed. An `ask` rule prompts even when a narrower `allow` matches.
- Rules from all levels are **merged**. A deny at any level (user, project, managed, CLI) cannot be overridden by an allow at another level. `allowManagedPermissionRulesOnly` (managed) makes managed settings the only source of rules.
- A **bare tool name in deny** (`Bash`, `Bash(*)`, `"*"`, `"mcp__*"`) removes the tool from Claude's context entirely. A scoped deny (`Bash(rm *)`) leaves the tool visible and refuses matching calls.
- Project `permissions.allow` and `additionalDirectories` apply only after **workspace trust** is accepted; `deny` and `ask` apply immediately.
- Use canonical tool names (for example `TaskStop`, not the UI label "Stop Task"). Unknown names in deny/ask produce a startup warning.

## Rule syntax

Format: `Tool` or `Tool(specifier)`.

| Rule | Effect |
| :- | :- |
| `Bash` / `Bash(*)` | All Bash commands |
| `Bash(npm run build)` | Exactly that command |
| `Read(./.env)` | Reading `.env` in the current directory |
| `WebFetch(domain:example.com)` | Fetches to example.com |
| `mcp__github__*` | All tools from the `github` MCP server |
| `Agent(Explore)` | The Explore subagent |

**Input-parameter matching** (deny and ask only, built-in tools only): `Tool(param:value)`, for example `Agent(model:opus)`, `Agent(isolation:worktree)`, `Bash(run_in_background:true)`. One parameter per rule, top-level scalar fields only, `*` wildcard allowed, literal comparison before normalisation, omitted parameters never match. Primary content fields (`command`, `file_path`, `path`, `notebook_path`, `url`) cannot be matched this way. To match parameters on MCP tools use `--disallowedTools` (settings files skip `mcp__` rules with parentheses).

**Tool-name globs**: deny/ask accept globs in the tool-name position (`"*"`, `"mcp__*"`). Allow rules accept globs only after a literal `mcp__<server>__` prefix (`mcp__puppeteer__*`, `mcp__github__get_*`); unanchored allow globs are ignored.

### Bash

- `*` matches any text including spaces. Everything before the first `*` is matched literally, so put the wildcard **after the subcommand**: `Bash(git log *)` allows only `git log`; `Bash(git *)` allows all git.
- `Bash(ls *)` matches `ls` and `ls -la` but not `lsof`; `Bash(ls*)` also matches `lsof`. A trailing ` *` also matches the bare command (when it is the only wildcard). `Bash(ls:*)` is equivalent to `Bash(ls *)` (`:*` only at the end).
- **Compound commands**: separators `&&`, `||`, `;`, `|`, `|&`, `&`, newline. Every subcommand must be allowed (or read-only). Deny/ask rules match any subcommand, including inside subshells, `$(...)` and loop bodies.
- **Stripped wrappers** before matching: `timeout`, `time`, `nice`, `nohup`, `stdbuf`, `command`, `builtin`, `noglob`, bare `xargs`, and leading assignments of known-safe env vars (deny/ask match past any assignment). Not stripped: `direnv exec`, `devbox run`, `mise exec`, `npx`, `docker exec`: write rules that include both runner and inner command.
- Exec wrappers (`watch`, `setsid`, `ionice`, `flock`) and `find` with `-exec`, `-delete`, `-fprint`, `-files0-from` cannot be approved by prefix rules.
- **Not a security boundary**: `Bash(curl *)` does not stop `/usr/bin/curl ...` or `sh -c 'curl ...'`; `Bash(git push *)` does not stop `git -C . push`. Use the sandbox or a `PreToolUse` hook for real enforcement. Argument-constraining patterns (for example URL prefixes) are fragile.
- **Read-only commands** (`ls`, `cat`, `echo`, `pwd`, `head`, `tail`, `grep`, `find`, `wc`, `which`, `diff`, `stat`, `du`, `cd`, read-only `git`...) run without prompts in every mode, with exceptions (unquoted globs on write-capable commands, `cd` + `git` into another directory, unparseable or >10,000-character commands, etc.).
- **Redirections**: `>`/`>>`/`2>` targets are checked against `Edit` rules, protected paths and working directories; `<` targets against `Read` rules (v2.1.257+); `tee` targets too (v2.1.269+).

### PowerShell

Same shape as Bash (`PowerShell(Get-ChildItem *)`). Aliases are canonicalised (`gci`, `ls`, `dir`), matching is case-insensitive, and compound commands are split on `|`, `;`, `&&`, `||` (PS 7+).

### Read and Edit

- `Edit` rules cover all built-in editing tools. `Read` deny rules apply best-effort to Grep, Glob, `@` mentions, pasted image paths, directory listings and IDE context, and also block Edit/Write on the same path (not NotebookEdit).
- `Write(path)`, `NotebookEdit(path)`, `Glob(path)`, `Grep(path)` with a path never match; use `Edit(...)` or `Read(...)`.
- `.claudeignore` has no effect; use `Read` deny rules.
- Patterns use **gitignore** syntax:

| Pattern | Meaning | Example |
| :- | :- | :- |
| `//path` | Absolute from filesystem root | `Read(//Users/alice/secrets/**)` |
| `~/path` | From home directory | `Read(~/Documents/*.pdf)` |
| `/path` | Relative to the settings source | `Edit(/src/**/*.ts)` |
| `path`, `./path` | Relative to current directory | `Read(*.env)` |

`/path` anchoring by source: project or local settings -> primary working directory; user settings -> `~/.claude/`; `--settings <file>` -> that file's directory; CLI flags -> primary working directory. So `Read(/secrets/**)` in user settings blocks `~/.claude/secrets/**`, not a project folder. On Windows, paths are normalised to `/c/Users/...` (use `//c/**/.env`).

Depth: bare names match at any depth (`Read(.env)` == `Read(**/.env)`). `src/**` in an **allow** rule matches only `<cwd>/src`; in **deny/ask** it matches any `src` directory at any depth. `!` negations in deny/ask carve exceptions out of earlier rules from the same source only.

Symlinks: allow rules need both the requested path and target to match; deny rules apply if either matches. Edit/Write refuse to write through a symlinked file. Reads from network paths (UNC, `/net`) always prompt (v2.1.292+), regardless of allow rules or hooks.

> Warning: `Edit(*)`/`Read(*)` allow rules are not a reliable way to confine file tools to the working directories. Use `permissions.blockReadsOutsideWorkingDirectories` / `blockWritesOutsideWorkingDirectories`.

### WebFetch

| Rule | Matches |
| :- | :- |
| `WebFetch(domain:example.com)` | `example.com` only |
| `WebFetch(domain:*.example.com)` | Any subdomain depth, not the apex |
| `WebFetch(domain:example.*)` | `example.org`, not `example.evil.com` (wildcard does not cross dots) |
| `WebFetch(domain:*)` | Every domain; also added to the sandbox allow/deny domain list |
| `WebFetch` (bare) | Every fetch; does not touch the sandbox domain list; in deny, removes the tool |

Matching is case-insensitive; wildcards need v2.1.172+. WebFetch rules do not stop `curl`/`wget` in Bash.

### MCP

- `mcp__<server>` or `mcp__<server>__*`: all tools of a server. `mcp__<server>__<tool>`: one tool.
- Allow rules for MCP tools take no specifier.
- Server names with `.` or spaces become `_` (`my.server` -> `mcp__my_server__*`). Plugin servers use `mcp__plugin_<plugin>_<server>__*`. claude.ai connectors appear as `mcp__claude_ai_<server>__<tool>`. Names containing `__` or ending in `_` need the `__*` form.
- Connector tools an organization set to `ask` always prompt, even in `auto`/`bypassPermissions`.

### Agent and Cd

- `Agent(Explore)`, `Agent(Plan)`, `Agent(my-custom-agent)` control subagent use; deny to forbid.
- `Cd(...)` rules govern the user-run `/cd` command only. Bare `Cd` deny disables `/cd`; any `Cd` allow rule switches `/cd` to allowlist mode. `*` matches one segment, `**` many (`Cd(~/code/**)`).

## Hooks and permissions

`PreToolUse` hooks run before the permission prompt and can deny, force a prompt, or allow. Deny and ask rules are still evaluated regardless of a hook's `"allow"`. A blocking hook (exit code 2) wins over allow rules, so "allow all Bash, block a few with a hook" is a supported pattern. In plan mode, a hook `"allow"` has no effect on non-read-only calls (except `ExitPlanMode`). Installed mods handling `tool.check` run after hooks; with managed settings or a Team/Enterprise login they cannot override deny/ask rules or hook blocks, but without those they can (see the docs before relying on rules against mods). See [hooks.md](./hooks.md).

## Working directories

- The launch directory is the primary working directory. Extend with `--add-dir <path>`, `/add-dir`, or `permissions.additionalDirectories`. Files there follow the same rules (reads without prompt; edits per mode).
- `/cd <path>` moves the session: loads the new directory's CLAUDE.md, project settings, hooks, `.mcp.json` and local MCP servers, plugins, skills, subagents and `env` (v2.1.246+), after a trust prompt.
- **Additional directories grant file access, not configuration.** From `--add-dir`/`/add-dir` directories only: skills (live reload), commands, subagents, and the `enabledPlugins`/`extraKnownMarketplaces` settings keys load; CLAUDE.md/rules only with `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`. Directories listed in `permissions.additionalDirectories` load no configuration.
- `permissions.blockReadsOutsideWorkingDirectories` / `blockWritesOutsideWorkingDirectories` (v2.1.314+ for writes) make file tools refuse outside paths in every mode, including `bypassPermissions`. They do not limit shell commands, MCP tools or hooks (use the sandbox).

## Workspace trust

- In interactive sessions, Claude Code shows a trust dialog for untrusted folders. Trust is keyed on the git repository root (or the start directory outside git); in the home directory it is held for the session only.
- `claude -p` and SDK sessions show no dialog: hooks, `env`, `apiKeyHelper` and `.mcp.json` servers from the repo are used, but project `permissions.allow` / `additionalDirectories` are not (a `this workspace has not been trusted` warning is printed).
- `.claude/settings.local.json` is trusted automatically unless it is tracked in git or `.claude` is a symlink.
- Trust can be set by hand with `projects["<path>"].hasTrustDialogAccepted: true` in `~/.claude.json`.
- For `claude -p` in an untrusted repository consider `--setting-sources user`, `--bare`, `--settings '{"disableAllHooks": true}'`, and `disabledMcpjsonServers`.

## Sandboxing

The sandbox wraps **shell commands** (Bash, PowerShell, Monitor) and their child processes in OS-level isolation. It is off by default. It is built on the open-source `@anthropic-ai/sandbox-runtime` package.

| Platform | Mechanism |
| :- | :- |
| macOS | Built-in Seatbelt |
| Linux, WSL2 | `bubblewrap` + `socat` (optional seccomp filter via `npm install -g @anthropic-ai/sandbox-runtime`) |
| Native Windows | Not supported; commands run unsandboxed (use WSL2) |

Default boundary when on:

| Access | Default | Change with |
| :- | :- | :- |
| Writes | Working directory, per-user temp dir, added directories; protected paths stay write-denied | `sandbox.filesystem.allowWrite` / `denyWrite` |
| Reads | Most of the machine, including `~/.ssh`, `~/.aws/credentials` | `sandbox.filesystem.denyRead` / `allowRead`, `sandbox.credentials` |
| Network | Only through a local proxy; allowed domains start empty, unknown hosts prompt (or go to the classifier in auto mode) | `sandbox.network.allowedDomains` / `deniedDomains` / `strictAllowlist` |
| Environment | Inherited, including secrets | `sandbox.credentials`, `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB` |

**Not sandboxed**: built-in Read/Edit/Write/WebFetch/WebSearch (governed by permission rules), hooks, local MCP servers, plugin monitors, LSP servers, status line and other helper commands, mods, commands typed at the `!` prompt (most sessions), `excludedCommands`, and unsandboxed retries.

**Setup**: run `/sandbox` (tabs: Mode, Overrides, Config, plus Dependencies on Linux when something is missing). The chosen mode is saved to `.claude/settings.local.json`. For all projects set `sandbox.enabled: true` in user settings. One session: `claude --settings '{"sandbox": {"enabled": true, "allowUnsandboxedCommands": false}}'`.

**Modes**:

- **Auto-allow**: sandboxed commands run without a prompt (`sandbox.autoAllowBashIfSandboxed`, default `false` since v2.1.324). Deny rules, critical-path `rm`, and content-scoped ask rules (`Bash(git push *)`) still apply; a bare `Bash` ask rule is skipped for sandboxed commands (but not in plan mode). Commands like `FOO=bar npm test`, `make CC=clang`, `eval ...` still go through the permission flow.
- **Regular permissions**: all commands still go through the normal prompts.
- **Unsandboxed retry**: after a sandbox failure Claude may retry with `dangerouslyDisableSandbox`; prompted in Manual/acceptEdits, classifier in auto, denied in dontAsk, allowed in bypass. Disable with `sandbox.allowUnsandboxedCommands: false` ("strict sandbox mode").

**Verification**: ask Claude (not `!`) to run `touch ~/sandbox-probe` (should fail) and `curl --noproxy '*' https://example.com` (should fail to resolve).

**Failure mode**: if the platform or dependencies are unavailable, Claude Code runs unsandboxed unless `sandbox.failIfUnavailable: true`.

Permissions and sandbox paths/domains are merged into the final sandbox configuration. The full list of `sandbox.*` keys (filesystem, network, credentials masking, proxy ports, TLS termination, `excludedCommands`, `ignoreViolations`, Linux/macOS tweaks) is in the [settings key table](./settings.md#sandbox-settings).

## Managed policies

Administrators enforce policy through managed settings (see [settings.md](./settings.md#managed-settings-locations)). Permission-relevant managed keys include `permissions.deny`, `permissions.disableBypassPermissionsMode`, `disableAutoMode`, `allowManagedPermissionRulesOnly`, `sandbox.enabled` + `sandbox.failIfUnavailable`, `sandbox.network.allowManagedDomainsOnly`, `sandbox.filesystem.allowManagedReadPathsOnly`, `forceLoginMethod`, `forceLoginOrgUUID`, and MCP allow/deny lists ([mcp.md](./mcp.md#managed-mcp)). A managed deny cannot be overridden by `--allowedTools`. Starter configurations: <https://github.com/anthropics/claude-code/tree/main/examples/settings>.

## Relevant CLI flags

| Flag | Purpose |
| :- | :- |
| `--permission-mode <mode>` | Start in `default`/`manual`, `acceptEdits`, `plan`, `auto`, `dontAsk`, `bypassPermissions` |
| `--dangerously-skip-permissions` | Same as `--permission-mode bypassPermissions` |
| `--allow-dangerously-skip-permissions` | Adds bypass mode to the `Shift+Tab` cycle without activating it |
| `--allowedTools` / `--allowed-tools` | Extra allow rules for the session |
| `--disallowedTools` / `--disallowed-tools` | Extra deny rules (bare names remove tools) |
| `--tools` | Restrict the built-in tool set (`""`, `"default"`, `"Bash,Edit,Read"`) |
| `--add-dir` | Additional working directories |
| `--permission-prompt-tool mcp__<server>__<tool>` | Delegate permission prompts to an MCP tool in non-interactive mode |
| `--restricted` | Evaluation-harness mode: removes WebFetch and command-running built-ins, confines file tools |
| `--setting-sources user,project,local` | Choose which settings files load |

## Authentication notes

Credential selection order when several are present:

1. Cloud provider credentials when `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX` or `CLAUDE_CODE_USE_FOUNDRY` is set (a signed-in Claude apps gateway session outranks these).
2. `ANTHROPIC_AUTH_TOKEN` (sent as `Authorization: Bearer`).
3. `ANTHROPIC_API_KEY` (sent as `X-Api-Key`; interactive sessions ask once to approve it).
4. `apiKeyHelper` script output (warning after 10 s; failures error within three attempts).
5. `CLAUDE_CODE_OAUTH_TOKEN` (long-lived token from `claude setup-token`, for CI).
6. Anthropic profile / Workload Identity Federation credentials (`ANTHROPIC_PROFILE`, `ANTHROPIC_FEDERATION_RULE_ID` + `ANTHROPIC_ORGANIZATION_ID`).
7. Subscription OAuth from `/login` (default for Pro, Max, Ultra, Team, Enterprise).

Credential storage: macOS Keychain (fallback `~/.claude/.credentials.json`, mode `0600`); Linux `~/.claude/.credentials.json` (`0600`); Windows `%USERPROFILE%\.claude\.credentials.json`. With `CLAUDE_CONFIG_DIR` set, the file and Keychain entry are keyed to that directory. `/status` shows the active method. A stale `ANTHROPIC_API_KEY` overrides a subscription login: `unset ANTHROPIC_API_KEY`. Cloud sessions always use subscription credentials. Organizations can restrict login with managed `forceLoginMethod` / `forceLoginOrgUUID`. "IAM" on the docs site now redirects to the Authentication page; cloud-provider IAM (Bedrock, Vertex, Claude Platform on AWS) is covered on the provider-specific pages and is out of scope here.

## Security notes

- Prompt-injection defences: permission prompts, network command approval, WebFetch page summarisation by a separate model call, workspace trust and `.mcp.json` approval, command-injection detection (unparseable commands prompt), fail-closed matching.
- Windows: avoid enabling WebDAV or letting Claude access `\\*` paths.
- Run `bypassPermissions` only in containers/VMs, as a non-root user.
- Report suspicious behaviour with `/feedback`.

## Sources

- Configure permissions: <https://code.claude.com/docs/en/permissions.md>
- Permission modes: <https://code.claude.com/docs/en/permission-modes.md>
- Sandboxing: <https://code.claude.com/docs/en/sandboxing.md> (formerly <https://docs.claude.com/en/docs/claude-code/sandboxing>)
- Security: <https://code.claude.com/docs/en/security.md>
- Authentication (target of `/iam`): <https://code.claude.com/docs/en/authentication.md>
- CLI reference: <https://code.claude.com/docs/en/cli-reference.md>
- All settings: <https://code.claude.com/docs/en/settings-reference.md>
