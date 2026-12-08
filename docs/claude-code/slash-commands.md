# Slash commands

> Status: written from the official Claude Code commands reference, skills page, MCP page and plugin components page, fetched on 2026-12-07 (see [Sources](#sources)). The built-in list changes frequently and some commands depend on platform, plan, provider or feature flags; run `/help` or type `/` to see what your installation offers.

## Overview

Commands control Claude Code from inside a session. Type `/` to open the command menu, or `/` plus letters to filter.

- A command is recognized **only at the start of a message**. Text after the name becomes its arguments.
- At the terminal prompt you can chain up to six skills: `/skill-a /skill-b do XYZ` loads both and passes the trailing text to each.
- A command sent while Claude is responding is queued until the turn ends, except commands that run immediately (such as `/status`, `/tasks`, `/usage`; dialog commands like `/theme` and `/help` in fullscreen rendering).

There are four kinds of commands:

| Kind | Source | Example |
| :- | :- | :- |
| Built-in command | Fixed logic coded into the CLI | `/clear`, `/model` |
| Bundled skill | Prompt-based skill shipped with Claude Code | `/code-review`, `/loop` |
| Bundled workflow | Dynamic workflow fanning out across subagents | `/deep-research` |
| Custom command / skill | Your `.claude/commands/`, `.claude/skills/`, plugins, MCP prompts | `/deploy`, `/my-plugin:review` |

## Built-in commands and bundled skills

`<arg>` = required, `[arg]` = optional. **Skill** marks a bundled skill, **Workflow** a bundled workflow. Not every command appears for every user.

| Command | Purpose |
| :- | :- |
| `/access` | Read-only list of verification programs your account is in (subscription, v2.1.334+) |
| `/add-dir <path>` | Add a working directory for file access (most `.claude/` config is not discovered from it); runs `DirectoryAdded` hooks |
| `/advisor [model\|off]` | Enable/disable the advisor tool that consults a second model |
| `/agents` | Prints a reminder to create/manage subagents by asking Claude or editing `.claude/agents/` / `~/.claude/agents/` (interactive manager on v2.1.197 and earlier) |
| `/artifact-capabilities` | **Skill.** Reference for runtime capabilities of published artifacts |
| `/artifact-diagramming` | **Skill.** Diagramming guidance for artifacts |
| `/artifacts` | List artifacts you own or that are shared with you; attach, open or copy a link |
| `/auto-mode-setup` | Draft `autoMode.environment` entries and save them to user settings |
| `/autocompact [auto\|<tokens>]` | Set the auto-compact window (for example `500k`), saved to user settings |
| `/autofix-pr [prompt]` | Spawn a cloud session that watches the branch's PR and pushes fixes for CI failures and review comments |
| `/background [prompt]` | Detach the session to run as a background agent. Alias `/bg` |
| `/batch <instruction>` | **Skill.** Decompose a large change into 5-30 units, each run by a background subagent in its own worktree |
| `/branch [name]` | Branch the conversation at this point and switch into the branch |
| `/btw [question]` | Side question about the session, not added to history |
| `/bug [report]` | Report a bug / share the conversation after a consent screen. Alias `/share` |
| `/cd <path>` | Move the session to another working directory, keeping the conversation |
| `/chrome` | Configure Claude in Chrome settings |
| `/claude-api [subcommand]` | **Skill.** Claude API and Managed Agents reference for your project's language |
| `/claude-approvals [request]` | **Skill.** Edit, explain or tune a Claude Approvals policy or classifier |
| `/claude-in-chrome [task]` | **Skill.** Carry out a task in your browser through Claude in Chrome |
| `/clear [name]` | Start a new conversation with empty context. Aliases `/reset`, `/new` |
| `/code-review [level] [--fix] [--comment] [--max-findings ...] [target]` | **Skill.** Review the diff, PR, branch or path for correctness bugs; `ultra` runs a cloud review. Alias `/review` |
| `/color [color\|default]` | Set the prompt bar color for the session |
| `/compact [instructions]` | Summarize the conversation to free context, with optional focus instructions |
| `/config [key=value ...]` | Open Settings, or set values directly (`/config theme=dark`). Alias `/settings` |
| `/context [all]` | Visualize context usage as a colored grid with optimization suggestions |
| `/copy [N]` | Copy the last (or Nth-latest) response, with a block picker |
| `/cost` | Alias for `/usage` |
| `/dataviz [request]` | **Skill.** Design guidance for charts, graphs and dashboards |
| `/debug [description]` | **Skill.** Enable debug logging for the session and troubleshoot from the log |
| `/deep-research <question>` | **Workflow.** Fan out web searches and synthesize a cited report |
| `/design [brief]` | **Skill.** Draft UI mockups as artboards on a Claude Design artifact |
| `/design consent`, `/design revoke` | Grant or withdraw Claude access to Claude Design |
| `/design-login` | Authorize design-system access for `/design-sync` |
| `/design-sync [hint]` | **Skill.** Publish the repo's React design system as a Design System artifact |
| `/desktop` | Continue the session in the Desktop app. Alias `/app` |
| `/diff` | Review working-tree changes, including Claude's edits |
| `/doctor [prompt-audit [path]]` | **Skill.** Setup checkup that diagnoses and proposes fixes. Alias `/checkup` |
| `/effort [level\|auto\|status\|ultracode [on\|off]]` | Set the effort level (`low`...`xhigh`, `max`, `auto`) or toggle ultracode |
| `/exit` | Exit the CLI (detaches from an attached background session). Alias `/quit` |
| `/export [filename]` | Export the conversation as plain text |
| `/fast [on\|off]` | Toggle fast mode |
| `/feedback [report]` | Send product feedback (same dialog as `/bug`) |
| `/fewer-permission-prompts` | **Skill.** Scan transcripts and add a read-only allowlist to project settings |
| `/focus` | Toggle focus view (last prompt, tool summary, final response) |
| `/fork [prompt]` | Copy the conversation into a new background session (or start a forked subagent when agent view is off) |
| `/goal [condition\|clear]` | Keep Claude working across turns until a condition is met (built on a session-scoped prompt Stop hook) |
| `/heapdump` | Write a heap snapshot and memory breakdown (hidden; type in full) |
| `/help` | Show help and available commands |
| `/hooks` | Read-only browser of configured hooks |
| `/ide` | Manage IDE integrations and show status |
| `/import [codex\|gemini\|cursor] [--dry-run] [--yes]` | Import configuration from Codex, Gemini CLI or Cursor |
| `/init` | Generate a starter `CLAUDE.md` (`CLAUDE_CODE_NEW_INIT=1` for an interactive flow covering skills, hooks, memory) |
| `/insights` | HTML report analyzing your recent sessions |
| `/install-github-app` | Install the Claude GitHub App and optionally set up GitHub Actions |
| `/install-slack-app` | Install the Claude Slack app |
| `/keybindings` | Open your keyboard shortcuts file |
| `/list-agents` | List subagents, teammates and sessions Claude can message. Alias `/peers` |
| `/login` | Sign in to your Anthropic account |
| `/logout` | Sign out |
| `/loop [interval] [prompt]` | **Skill.** Run a prompt repeatedly while the session stays open. Alias `/proactive` |
| `/mcp [(reconnect\|enable\|disable) (<server>\|all)]` | Manage MCP connections and OAuth |
| `/memory` | Edit CLAUDE.md files and manage auto memory |
| `/mobile` | QR code for the mobile app. Aliases `/ios`, `/android` |
| `/model [model]` | Switch model (saved as default; `s` in the picker for session-only); arrows adjust effort |
| `/motion [brief]` | **Skill.** Make an animation as a Claude Motion artifact (Desktop/cloud only) |
| `/output-style [style]` | List or switch output styles |
| `/passes` | Share a free week of Claude Code (eligible accounts) |
| `/permissions` | Manage allow/ask/deny rules, working directories, auto mode rules. Alias `/allowed-tools` |
| `/plan [description]` | Enter plan mode, optionally starting a task |
| `/plugin [subcommand]` | Manage plugins (`list`, `install`, `enable`, `disable`...) |
| `/plugin-authoring` | Load the mod-writing reference (skill from a built-in plugin) |
| `/powerup` | Interactive feature lessons |
| `/pr-comments [PR]` | Removed in v2.1.91; ask Claude directly |
| `/privacy-settings` | View/update privacy settings (Pro, Max, Ultra) |
| `/radio` | Open Claude FM lo-fi radio |
| `/rate-limit-options` | Options when a usage limit blocks a request |
| `/recap` | One-line summary of the session |
| `/release-notes` | Changelog in an interactive version picker |
| `/reload-plugins [--force]` | Reload active plugins without restarting |
| `/reload-skills` | Re-scan skill and command directories |
| `/remote-control` | Make the session available for Remote Control. Alias `/rc` |
| `/remote-env` | Choose the default cloud environment |
| `/rename [name]` | Rename the session |
| `/restart` | Restart and resume to apply an installed update. Alias `/update` |
| `/resume [session]` | Resume a conversation by ID/name or open the picker. Alias `/continue` |
| `/review [...]` | Alias of `/code-review` |
| `/rewind` | Rewind conversation and/or code to a checkpoint. Aliases `/checkpoint`, `/undo` |
| `/run` | **Skill.** Launch and drive the project's app to see a change working |
| `/run-skill-generator` | **Skill.** Write a per-project skill teaching `/run` and `/verify` how to launch the app |
| `/sandbox` | Toggle sandbox mode |
| `/schedule [description]` | Create/update/list/run cloud scheduled tasks. Alias `/routines` |
| `/scroll-speed` | Adjust mouse wheel scroll speed (fullscreen only) |
| `/security-review` | Analyze the branch diff against origin's default branch for vulnerabilities |
| `/setup-bedrock` | Amazon Bedrock setup wizard (hidden until `CLAUDE_CODE_USE_BEDROCK=1`) |
| `/setup-vertex` | Google Cloud Agent Platform setup wizard (hidden until `CLAUDE_CODE_USE_VERTEX=1`) |
| `/ship [level] [pr] [+bot]` | **Skill.** Commit, push, open a PR, review it, then watch and fix. `/ship stop` ends the watch |
| `/ship:review` | Alias for `/code-review` |
| `/simplify [target]` | **Skill.** Four parallel agents review changed code for reuse, simplification, efficiency, abstraction (not bugs) |
| `/skill-doctor` | Context cost and usage of each skill |
| `/skills` | List skills; `t` sorts by tokens; `Space`/`Enter` cycles visibility (`skillOverrides`) |
| `/slides [brief]` | **Skill.** Make a Claude Slides presentation artifact |
| `/stats` | Alias for `/usage` (Stats tab) |
| `/status` | Settings on the Status tab: version, model, account, connectivity |
| `/statusline` | Configure the status line |
| `/steward [pr] [+bot]` | **Skill.** Watch an open PR and push fixes without the initial review. Alias `/ship:steward` |
| `/stickers` | Check sticker availability |
| `/stop` | Stop the attached background session |
| `/subtask <task>` | Spawn a forked subagent that inherits the conversation and reports back |
| `/tasks` | View and manage background work, including finished subagents. Alias `/bashes` |
| `/team-onboarding` | Generate a team onboarding guide from your usage history |
| `/teleport` | Pull a cloud session into this terminal. Alias `/tp` |
| `/terminal-setup` | Install a Shift+Enter newline keybinding (and related terminal fixes) |
| `/theme` | Change the color theme |
| `/tui [classic\|fullscreen]` | Set the terminal UI renderer and relaunch |
| `/ultraplan <prompt>` | Removed; use plan mode |
| `/ultrareview [PR or branch]` | Deep multi-agent cloud review (alias of `/code-review ultra`) |
| `/update-config [request]` | **Skill.** Describe a settings change (permission, env var, hook) and Claude edits `settings.json` |
| `/upgrade` | Open the plan upgrade page |
| `/usage` | Session cost, plan limits and activity stats. Aliases `/cost`, `/stats` |
| `/usage-credits` | Configure or request usage credits (formerly `/extra-usage`) |
| `/verify` | **Skill.** Build, run and observe the app to confirm a change works (cannot be invoked by Claude on its own) |
| `/vim` | Removed in v2.1.92; use `/config` -> Editor mode |
| `/voice [hold\|tap\|off]` | Toggle voice dictation |
| `/web-setup` | Connect GitHub for cloud sessions using local `gh` credentials |
| `/whiteboard [brief]` | **Skill.** Make a Claude Whiteboards artifact |
| `/workflow-authoring` | **Skill.** Reference for writing dynamic workflow scripts |
| `/workflows` | Workflow progress view (watch, pause, resume, save) |

Menu behavior: the top suggestion is highlighted only on a name/alias match (separators `:`, `_`, `-` ignored); after a typo nothing is highlighted and `Enter` reports "Unknown command"; hidden commands (such as `/heapdump`) appear only once typed in full.

## Custom commands

### Commands are now skills

Custom slash commands have been **merged into skills**. Both of these create `/deploy`:

- `.claude/commands/deploy.md` (legacy single-file command)
- `.claude/skills/deploy/SKILL.md` (skill; preferred for new work because it can carry supporting files)

If both exist, the skill wins. Command files keep working, accept the same frontmatter as skills except `name` and `paths`, and **Claude can invoke them automatically** unless you set `disable-model-invocation: true`. Full details are in [skills.md](./skills.md).

### Locations

| Scope | Path | Command |
| :- | :- | :- |
| Project | `.claude/commands/<name>.md` | `/<name>` |
| Personal | `~/.claude/commands/<name>.md` | `/<name>` |
| Added directory | `.claude/commands/` inside an `--add-dir` directory (not watched; restart after edits) | `/<name>` |
| Plugin | `<plugin>/commands/<name>.md` | `/<plugin>:<name>` |

The personal path `~/.claude/commands/` is referenced in the skills docs ("personal skills or command files in `~/.claude/`") but not given as an explicit table row in the current docs; treat it as the personal counterpart of `.claude/commands/` (unverified detail).

### Namespacing

- Subdirectories become `:`-separated segments: `.claude/commands/frontend/component.md` -> `/frontend:component`.
- Plugin commands are prefixed with the plugin name: `commands/db/migrate.md` in `my-plugin` -> `/my-plugin:db:migrate`.
- Plugins can also define commands in `plugin.json` under the `commands` key (path, array of paths, or a map of name -> `source` file or inline `content`):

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

See [../plugins/components.md](../plugins/components.md).

### Frontmatter

Command files take the skill frontmatter (except `name` and `paths`). The fields most relevant to commands:

| Field | Description |
| :- | :- |
| `description` | Shown in the `/` menu; used by Claude to decide when to invoke. Defaults to the first non-empty line |
| `argument-hint` | Autocomplete hint, for example `[issue-number]` or `[pr-number] [priority]` |
| `arguments` | Named positional arguments for `$name` substitution |
| `allowed-tools` | Tools usable without permission prompts while the command runs, for example `Bash(git add *) Bash(git commit *)` |
| `disallowed-tools` | Tools removed while the command is active |
| `model` | Model for the turn when you run the command (or `inherit`) |
| `effort` | Effort level for the rest of the turn |
| `disable-model-invocation` | `true` prevents Claude from running it on its own |
| `user-invocable` | `false` hides it from the `/` menu (Claude-only) |
| `context`, `agent`, `background` | Run in a forked subagent (`context: fork`) |
| `hooks`, `shell` | Lifecycle hooks; shell for `!` commands |

See the [full frontmatter reference](./skills.md#frontmatter-reference).

### Arguments

| Placeholder | Meaning |
| :- | :- |
| `$ARGUMENTS` | Everything after the command name, as typed. If no placeholder consumes the arguments, they are appended as `ARGUMENTS: <value>` |
| `$ARGUMENTS[N]` or `$N` | 0-based positional argument: `$0` is the first, `$1` the second |
| `$name` | Named argument from `arguments:` |

Note the indexing: in the current docs `$0` is the **first** argument and `$1` the second (older community material often assumes `$1` is the first). Multi-word values need quotes: `/cmd "hello world" x`. Escape a literal dollar as `\$1.00`.

### Bash execution with `!`

`` !`command` `` (at line start or after whitespace) runs a shell command before the content reaches Claude and inlines its output. Multi-line: a fenced block opened with ` ```! `. Commands must be allowed by permission rules or `allowed-tools`, otherwise the invocation aborts; a non-zero exit aborts it too. `PreToolUse` hooks do not see these commands (use `PreSkillShellCommand`). `disableSkillShellExecution: true` turns the feature off for non-managed commands. Details: [skills.md](./skills.md#dynamic-context-injection--commands).

### File references with `@`

Unverified: the current skills page does not describe `@path` file references for local commands explicitly. It only states that `@` references are **not** attached for MCP-provided skills and can reach Claude as literal text for synced claude.ai skills, which implies local commands and skills do process them. Prefer `${CLAUDE_SKILL_DIR}` / `${CLAUDE_PROJECT_DIR}` paths plus an instruction to read the file, or a `!` command such as `` !`cat path` ``, when you need guaranteed behavior.

### Example: commit command

```markdown
---
description: Stage and commit the current changes with a conventional message
argument-hint: [scope]
allowed-tools: Bash(git add *) Bash(git commit *) Bash(git status *) Bash(git diff *)
disable-model-invocation: true
---

## Context

- Status: !`git status --short`
- Diff: !`git diff HEAD`

## Task

Write a Conventional Commit message for the changes above (scope: $ARGUMENTS),
stage the relevant files and commit.
```

### Example: namespaced review command with positional arguments

`.claude/commands/review/pr.md` -> `/review:pr 456 high`

```markdown
---
description: Review a pull request with a given priority
argument-hint: [pr-number] [priority]
allowed-tools: Bash(gh *)
---

Review PR #$0 with priority $1.

PR diff: !`gh pr diff $0`
```

Unverified detail: whether positional placeholders are substituted inside `!` command lines before the command runs is not stated explicitly in the docs; the docs say substitution happens over the skill content and `!` runs once over the original file. Test before relying on it.

### Invocation and permissions

- Type `/name args` at the start of a message to run it directly. Mentioning `/name` later in a sentence only permits Claude to run it in that response.
- Claude invokes commands and skills through the `Skill` tool; control with permission rules `Skill(name)` / `Skill(name *)`, or deny `Skill` entirely.
- `UserPromptExpansion` hooks fire when a typed command expands (`command_name`, `command_args`); `UserPromptSubmit` receives the line as typed. See [hooks.md](./hooks.md).

## Plugin commands and skills

Enabled plugins contribute `commands/*.md` and `skills/*/SKILL.md`, invoked as `/plugin-name:name`. A plugin skill or command with a unique short name may also be reachable by its bare name when nothing else uses it. Manage plugins with `/plugin` and apply changes with `/reload-plugins`.

## MCP prompts as commands

MCP servers can expose **prompts** that appear as commands:

- Listed in the `/` menu as `/servername:promptname (MCP)`.
- Also runnable as `/mcp__servername__promptname`; characters in the server name outside `A-Z a-z 0-9 _ -` are replaced with `_`.
- Arguments are space-separated after the command and parsed per the prompt's declared parameters: `/mcp__github__pr_review 456`, `/mcp__jira__create_issue login-bug high`.
- Prompts are discovered dynamically from connected servers and their result is injected into the conversation.
- A server named `anthropic-skills` does not expose its prompts (reserved name).
- `UserPromptExpansion` hooks see these with `expansion_type: "mcp_prompt"`.

## Gotchas

- Commands only work at the start of a message.
- A skill and a command with the same name: the skill wins. Your skill can replace a built-in command in a local terminal, but not its aliases.
- Names `ship`, `ship-local`, `steward` are taken by bundled skills where available; `anthropic-skills` and `synced` are reserved.
- Without `disable-model-invocation: true`, Claude may run your command on its own, including side-effecting ones.
- `allowed-tools` grants apply even in `-p` runs in untrusted folders; review repository commands.
- `$0` is the first positional argument.

## Related

- [skills.md](./skills.md) - full frontmatter, substitutions, `!` injection, `context: fork`
- [subagents.md](./subagents.md) - `/agents`, `/tasks`, `/subtask`, `/fork`
- [hooks.md](./hooks.md) - `/hooks`, `UserPromptExpansion`, `PreSkillShellCommand`
- [settings.md](./settings.md) - `skillOverrides`, `disableSkillShellExecution`
- [../plugins/components.md](../plugins/components.md) - plugin `commands/` and `skills/`

## Sources

- https://code.claude.com/docs/en/commands
- https://code.claude.com/docs/en/skills (https://docs.claude.com/en/docs/claude-code/slash-commands now serves this page)
- https://code.claude.com/docs/en/mcp (section "Use MCP prompts as commands")
- https://code.claude.com/docs/en/plugins/components (section "Commands")
