# Agent Skills

> Status: written from the official Claude Code skills documentation fetched on 2026-12-07 (see [Sources](#sources)). Version gates are quoted from the docs; verify against your installed version.

## What a skill is

A skill is a directory with a `SKILL.md` file: YAML frontmatter that says **when** to use it, plus Markdown instructions that say **what** to do. Claude can load a skill automatically when its description matches the task, and you can run it directly as `/skill-name`.

Create a skill when you keep pasting the same instructions, checklist or procedure into chat, or when a CLAUDE.md section has grown into a procedure. Unlike CLAUDE.md, a skill body loads only when used, so long reference material costs almost nothing until needed.

Claude Code skills follow the open [Agent Skills](https://agentskills.io) standard and extend it with invocation control, subagent execution (`context: fork`) and dynamic context injection.

### Skills and slash commands

**Custom commands have been merged into skills.** Files in `.claude/commands/*.md` still work, accept the same frontmatter (except `name` and `paths`), and Claude can invoke them too. A skill and a command with the same name: the skill wins. Prefer skills for new work because they support supporting files. Converting is a move: `.claude/commands/deploy.md` becomes `.claude/skills/deploy/SKILL.md` and you still type `/deploy`. See [slash-commands.md](./slash-commands.md).

## Progressive disclosure

Skills load in layers so they cost little context until needed:

1. **Listing** (always in context): each skill's name and `description` (+ `when_to_use`), truncated at 1,536 characters per skill. The whole listing has a budget of about 1% of the model's context window; when it overflows, descriptions of the least-invoked skills are dropped first (names stay).
2. **Body** (on invocation): the rendered `SKILL.md` enters the conversation as one message and **stays** across later turns. It is not re-read; re-invoking with identical content adds only a short "already loaded" note.
3. **Supporting files** (on demand): Claude reads `reference.md`, examples, etc. only when `SKILL.md` points to them; scripts are executed rather than loaded.

After auto-compaction, the most recent invocation of each skill is re-attached (first 5,000 tokens each, 25,000 tokens combined, most recent first). Put the most important instructions near the top.

Tuning: `skillListingBudgetFraction` (for example `0.02`) or `SLASH_COMMAND_TOOL_CHAR_BUDGET`; `/doctor` estimates listing cost; `/skill-doctor` (v2.1.252+) reports per-skill cost and usage.

## Where skills live

| Location | Path | Loads in |
| :- | :- | :- |
| Enterprise | `.claude/skills/<name>/SKILL.md` in the managed settings directory | All users where deployed |
| Personal | `~/.claude/skills/<name>/SKILL.md` | All your projects on this machine (not Cowork/cloud sessions) |
| Project | `.claude/skills/<name>/SKILL.md` | This repository (commit it) |
| Nested | `<subdir>/.claude/skills/<name>/SKILL.md` | Sessions started in/below `<subdir>`, or once Claude touches files there |
| Additional directory | `.claude/skills/` in an `--add-dir` directory | That session |
| Plugin | `<plugin>/skills/<name>/SKILL.md` | Where the plugin is enabled, as `/plugin-name:skill-name` |
| claude.ai account | Skills enabled on your account | Cowork, cloud, and signed-in terminal sessions (synced to `~/.claude/skills/synced/`) |
| Legacy command file | `.claude/commands/<name>.md` | Same scopes as above |

Rules:

- Project skills are discovered from the start directory **up to the repository root** (monorepo friendly). In a linked worktree, the search stops at the worktree root (falls back to the main checkout's skills on v2.1.277+ if the worktree has none).
- Nested skills below the start directory load the first time Claude reads/edits a file there (or via `/add-dir`, v2.1.257+).
- Skill folders may be symlinks (enterprise, personal, project).
- Reserved names: `synced` (any case) and `anthropic-skills` / `anthropic-skills:*` outside plugins do not load.
- Names containing zero-width, control, bidi, private-use characters, odd whitespace, `<` or `>` are refused.
- A personal/project skill folder with `.claude-plugin/plugin.json` can be loaded as a plugin `<name>@skills-dir`.
- Cowork and cloud sessions do not read `~/.claude/skills/`; enable the skill on your claude.ai account or commit it to the repo.

### Name conflicts

| Same name in | Which one runs |
| :- | :- |
| Enterprise vs personal vs project | Enterprise > personal > project |
| Your skill vs a bundled skill | Yours (aliases of the bundled skill still reach the bundled one) |
| Your skill vs a built-in command | In a local terminal, yours replaces the command but not its aliases |
| Skill vs `.claude/commands/` file | The skill |
| Root vs nested skill | Both load; nested one is `/apps/web:deploy` |
| Project vs added-directory skill | Project; added one runs as `/<dir>:<name>` (v2.1.309+) |
| Plugin skill vs any of the above | Both (plugin skills are namespaced) |
| Synced claude.ai skill vs any other | The other; synced runs as `/anthropic-skills:<name>` |
| A skill or command named `ship`, `ship-local`, `steward` | The bundled `/ship` / `/steward` where available; yours does not load |

### Command name derivation

| Layout | Command |
| :- | :- |
| `.claude/skills/deploy-staging/SKILL.md` | `/deploy-staging` (or `/deploy` with `name: deploy`) |
| `.claude/commands/deploy.md` | `/deploy` |
| `.claude/commands/frontend/component.md` | `/frontend:component` |
| `my-plugin/skills/review/SKILL.md` | `/my-plugin:review` (or `/my-plugin:fancy` with `name: fancy`) |
| `my-plugin/SKILL.md` (plugin root) | `/my-plugin:<name>`, falling back to the plugin directory name |

## SKILL.md format

```yaml
---
name: my-skill
description: What this skill does and when to use it
disable-model-invocation: true
allowed-tools: Read Grep
---

Your skill instructions here...
```

- Frontmatter is read only if the opening `---` is the **first line**.
- Malformed YAML: the skill still loads with **no fields** (so `/name` works but Claude cannot match the description). Run `claude --debug` or `claude plugin validate .claude/skills` (v2.1.233+).
- Unknown fields are ignored silently. Field names are lowercase-hyphenated (except `when_to_use`).
- Booleans accept `true/false`, `yes/no`, `on/off`, `1/0`.
- Keep `SKILL.md` under about 500 lines; move details to supporting files.

### Frontmatter reference

All fields are optional; `description` is recommended.

| Field | Description |
| :- | :- |
| `name` | Command name shown in the `/` menu. Defaults to the directory name. Not supported in `.claude/commands/` files |
| `description` | What the skill does and when to use it; Claude matches on it. Defaults to the first non-empty body line. Put the key use case first (1,536-character cap with `when_to_use`). `<` and `>` display as `&lt;`/`&gt;` |
| `when_to_use` | Extra trigger context (phrases, example requests), appended to `description` |
| `argument-hint` | Autocomplete hint, for example `[issue-number]` or `[filename] [format]` |
| `arguments` | Named positional arguments (space-separated string or YAML list) for `$name` substitution |
| `disable-model-invocation` | `true`: Claude cannot invoke it on its own; description is removed from context; cannot be preloaded into subagents or run by scheduled tasks. Default `false` |
| `user-invocable` | `false`: hidden from the `/` menu and not runnable by typing `/name`; only Claude invokes it. Default `true` |
| `allowed-tools` | Tools Claude may use **without asking** while the skill is active (space/comma string or YAML list) |
| `disallowed-tools` | Tools removed from Claude's pool while the skill is active |
| `model` | Model for the turn when **you** run `/name` (`/model` values or `inherit`). With `context: fork`, the forked subagent's model |
| `effort` | `low`, `medium`, `high`, `xhigh`, `max` for the rest of the turn (or the fork's effort with `context: fork`) |
| `context` | `fork`: run in a separate subagent context |
| `agent` | Subagent type for `context: fork` (`Explore`, `Plan`, `general-purpose`, or a custom agent). Default `general-purpose` |
| `background` | Only with `context: fork`: `false` waits for the result in the invoking turn. Default `true` |
| `hooks` | Hooks scoped to the skill's lifecycle (YAML map keyed by event); see [hooks.md](./hooks.md) |
| `paths` | Glob patterns (relative to the primary working directory) that activate the skill. Not supported in `.claude/commands/` files |
| `shell` | `bash` (default) or `powershell` for `` !`cmd` `` and ` ```! ` blocks |
| `metadata` | Free-form map for your own tooling; ignored by Claude Code |
| `license` | Agent Skills spec field; accepted, not acted on |
| `compatibility` | Agent Skills spec field (up to 500 characters); accepted, not acted on |

**Portability**: claude.ai uploads, the Skills API and `package_skill.py` accept only `name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools`; any other key is a hard error (`Unexpected key(s) in SKILL.md frontmatter`). Claude Code-only body features (`!` injection) do not work there.

## Invocation

### Who can invoke

| Frontmatter | You | Claude | Context loading |
| :- | :- | :- | :- |
| (default) | Yes | Yes | Description always; full skill on invocation |
| `disable-model-invocation: true` | Yes | Not on its own | Description **not** in context; full skill on invocation |
| `user-invocable: false` | No | Yes | Description always; full skill on invocation |

Use `disable-model-invocation: true` for side-effecting workflows (`/deploy`, `/commit`, `/send-slack-message`). Use `user-invocable: false` for background knowledge that is not a meaningful action.

### Model invocation vs user invocation

- **Model invocation**: Claude calls the `Skill` tool when the description matches. Some built-ins (`/init`, `/security-review`) are also reachable through the Skill tool; others such as `/compact` are not.
- **User invocation**: type `/skill-name [args]` at the **start** of the message to run it directly. Writing `/deploy` later in plain text (as a separate word) does not run it; it grants Claude permission to run it in that response.
- **Stacking** (terminal only): `/write-tests /fix-issue 123` expands up to six skills and passes `123` to each. In `-p` and the SDK only the first loads.

### Restricting skill access with permissions

```text
# deny rule: disable all skills
Skill

# allow rules (skip the prompt)
Skill(commit)
Skill(review-pr *)

# deny specific skills
Skill(deploy *)
```

`Skill(name)` is exact, `Skill(name *)` is a prefix with any arguments.

### `skillOverrides`

Visibility without editing the skill (written by the `/skills` menu: `Space` cycles, `Esc` saves to `.claude/settings.local.json`):

| Value | Listed to Claude | In `/` menu |
| :- | :- | :- |
| `"on"` | Name and description | Yes |
| `"name-only"` | Name only | Yes |
| `"user-invocable-only"` | Hidden | Yes |
| `"off"` | Hidden | Hidden |

```json
{ "skillOverrides": { "legacy-context": "name-only", "deploy": "off" } }
```

Plugin skills are not affected by `skillOverrides`; manage them through `/plugin`.

## Arguments and substitutions

| Variable | Meaning |
| :- | :- |
| `$ARGUMENTS` | Full argument string as typed. If no placeholder receives arguments, Claude Code appends `ARGUMENTS: <value>` |
| `$ARGUMENTS[N]` / `$N` | 0-based positional argument (`$0` is the first). Shell-style quoting: `/s "hello world" x` gives `$0 = hello world` |
| `$name` | Named argument from the `arguments` field |
| `${CLAUDE_SESSION_ID}` | Current session ID |
| `${CLAUDE_EFFORT}` | Current effort level |
| `${CLAUDE_SKILL_DIR}` | Directory containing this `SKILL.md` (for plugin skills, the skill subdirectory) |
| `${CLAUDE_PROJECT_DIR}` | Project root |
| `${CLAUDE_PLUGIN_ROOT}` / `${CLAUDE_PLUGIN_DATA}` | Plugin root / persistent data dir (plugin skills only) |

Notes:

- A missing indexed argument (`$2` with one argument) stays literal; a missing named argument becomes empty.
- Argument values containing `$1` or `$ARGUMENTS` are inserted literally (no re-expansion).
- Escape a literal `$` before a digit/`ARGUMENTS`/argument name with a single backslash: `\$1.00`.
- `${CLAUDE_SKILL_DIR}` and `${CLAUDE_PROJECT_DIR}` are also substituted inside Bash rules in `allowed-tools`, which lets a skill pre-approve its own bundled script:

```yaml
---
name: render-chart
description: Render a chart from a CSV file
allowed-tools: Bash("${CLAUDE_SKILL_DIR}/scripts/render.sh" *)
---

Run `"${CLAUDE_SKILL_DIR}/scripts/render.sh" <csv-file>` to render the chart.
```

## Pre-approving tools (`allowed-tools`)

- The grant lasts until you send a message after the invoking turn ends (main conversation). For session-wide approval use permission rules.
- Unlisted tools remain available under normal permissions; to remove tools use `disallowed-tools`.
- In auto mode the classifier can still block a listed Bash/PowerShell command.
- **Security**: a project skill's `allowed-tools` applies even in `-p` runs in untrusted folders. Review repository skills before running Claude Code there. `allowManagedPermissionRulesOnly` makes Claude Code ignore `allowed-tools` in personal and project skills (v2.1.282+).
- If managed settings lock hooks to plugins (`strictPluginOnlyCustomization` with `hooks`), a personal/project skill declaring `hooks` loses its `allowed-tools` pre-approval.

```yaml
---
name: commit
description: Stage and commit the current changes
disable-model-invocation: true
allowed-tools: Bash(git add *) Bash(git commit *) Bash(git status *)
---
```

## Dynamic context injection (`!` commands)

`` !`<command>` `` runs a shell command **before** the skill content reaches Claude and replaces the placeholder with its output. The inline form is recognized only at line start or after whitespace. Multi-line commands use a fenced block opened with ` ```! `:

````markdown
## Environment
```!
node --version
git status --short
```
````

Behavior:

- Runs once over the original file; output is not re-scanned.
- Runs through the Bash tool (or PowerShell per `shell`), in the session's current directory, with the 2-minute Bash timeout; stderr is merged into stdout with bash.
- **A failing command aborts the whole invocation** (`Shell command failed for pattern "..."`). Exit 1 from search/compare commands is tolerated; append `|| true` to others that may exit non-zero.
- Injected commands **never prompt**: they are checked against permission rules, and outside auto mode anything other than "allow" aborts the invocation. Pre-approve them with `allowed-tools`.
- `PreToolUse` hooks do **not** fire for injected commands; use the `PreSkillShellCommand` hook event.
- `"disableSkillShellExecution": true` replaces each command with `[shell command execution disabled by policy]` for user, project, plugin, synced and added-directory skills (bundled and managed skills are unaffected).
- Including the word `ultrathink` in skill content requests deeper reasoning.

## Run a skill in a subagent (`context: fork`)

`context: fork` starts a new subagent of the type in `agent` and gives it the skill content as its prompt. Despite the name, it is **not** a fork of the conversation: the subagent does not see your history, so the skill must be self-contained and must contain an actionable task (pure guidelines return nothing useful).

- Runs in the **background** by default; set `background: false` to wait. It also waits in VS Code chat, `-p`, the SDK, with `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1`, and for scheduled tasks.
- A backgrounded fork gets the **reduced background tool set**; use `background: false` if steps need other tools.
- Its edits are outside checkpoints: `/rewind` will not restore them; use git.

| Approach | System prompt | Task | Also loads |
| :- | :- | :- | :- |
| Skill with `context: fork` | From the agent type | SKILL.md content | CLAUDE.md per the agent's startup rules (Explore/Plan load none) |
| Subagent with `skills:` field | Subagent body | Claude's delegation message | Preloaded skills + CLAUDE.md |

```yaml
---
name: deep-research
description: Research a topic thoroughly
context: fork
agent: Explore
---

Research $ARGUMENTS thoroughly:

1. Find relevant files using Glob and Grep
2. Read and analyze the code
3. Summarize findings with specific file references
```

See [subagents.md](./subagents.md).

## Supporting files and scripts

```text
my-skill/
├── SKILL.md        (required: overview and navigation)
├── reference.md    (detailed docs, loaded when needed)
├── examples.md     (usage examples, loaded when needed)
└── scripts/
    └── helper.py   (executed, not loaded)
```

Reference them from `SKILL.md` so Claude knows what each contains:

```markdown
## Additional resources

- For complete API details, see [reference.md](reference.md)
- For usage examples, see [examples.md](examples.md)
```

Use `${CLAUDE_SKILL_DIR}` for script paths so they resolve regardless of the working directory.

## Hooks in skills

Skill frontmatter `hooks` register when the skill is invoked and are removed on exit, `/clear` or `/resume`. The `once: true` handler field (only honored in skill frontmatter) removes a hook after its first successful run. Each skill source may register at most 1,024 hooks per session (v2.1.304+). See [hooks.md](./hooks.md#hooks-in-skill-frontmatter).

## Live reload and removal

- Changes under `~/.claude/skills/`, `.claude/skills/`, and `--add-dir` skill directories are picked up during the session (not in bare mode). If not, run `/reload-skills`.
- A `SessionStart` hook that installs skills can return `reloadSkills: true`.
- Remove: delete the directory (personal/project), disable the plugin, turn off the synced skill on claude.ai, or use `disableBundledSkills` / `skillOverrides` for bundled ones.

## Bundled skills

Claude Code ships prompt-based bundled skills such as `/doctor`, `/code-review`, `/batch`, `/debug`, `/loop`, `/claude-api` (the full list, marked **Skill**, is in [slash-commands.md](./slash-commands.md)). Turn them off with `disableBundledSkills`. Some are feature-gated (for example `/workflow-authoring` with dynamic workflows).

## Skills from MCP servers

MCP servers can provide skills (v2.1.331+). For those, `allowed-tools`, `disallowed-tools`, `hooks`, `model`, `effort`, `context`, `agent`, `background`, `shell`, `paths`, `metadata` are ignored, `!` commands do not run, `@` references are not attached, and `${CLAUDE_*}` placeholders are not substituted.

## Examples

### Reference skill (model-invoked knowledge)

```yaml
---
name: api-conventions
description: API design patterns for this codebase. Use when writing or reviewing HTTP endpoints.
---

When writing API endpoints:
- Use RESTful naming conventions
- Return consistent error formats
- Include request validation
```

### Task skill with arguments

```yaml
---
name: fix-issue
description: Fix a GitHub issue
argument-hint: [issue-number]
disable-model-invocation: true
---

Fix GitHub issue $ARGUMENTS following our coding standards.

1. Read the issue description
2. Implement the fix
3. Write tests
4. Create a commit
```

### Named arguments

```yaml
---
name: migrate-component
description: Migrate a component from one language to another
arguments: [component, from, to]
---

Migrate the $component component from $from to $to.
Preserve all existing behavior and tests.
```

### Live diff summary

```yaml
---
description: Summarizes uncommitted changes and flags anything risky. Use when the user asks what changed, wants a commit message, or asks to review their diff.
---

## Current changes

!`git diff HEAD`

## Instructions

Summarize the changes above in two or three bullets, then list risks.
If the diff is empty, say there are no uncommitted changes.
```

### PR summary in a forked Explore agent

```yaml
---
name: pr-summary
description: Summarize changes in a pull request
context: fork
agent: Explore
allowed-tools: Bash(gh *)
---

## Pull request context
- PR diff: !`gh pr diff`
- PR comments: !`gh pr view --comments`
- Changed files: !`gh pr diff --name-only`

## Your task
Summarize this pull request...
```

## Troubleshooting

- **Not triggering**: put natural keywords in `description`; ask "What skills are available?"; invoke directly; check refused names; check `paths`; check YAML parse errors with `--debug`.
- **Triggers too often**: make the description more specific or add `disable-model-invocation: true`.
- **Claude stops following it**: rules that must always hold belong in a [hook](./hooks.md); phrase guidance as standing instructions; re-invoke after compaction.
- **Descriptions cut short**: too many skills for the listing budget; see [Progressive disclosure](#progressive-disclosure).
- **Personal skills disappeared**: check `~/.claude/skills/.trash/`.

## Related

- [slash-commands.md](./slash-commands.md) - built-in commands and legacy `.claude/commands/`
- [subagents.md](./subagents.md) - `skills:` preloading, agent types for `context: fork`
- [hooks.md](./hooks.md) - skill frontmatter hooks, `PreSkillShellCommand`, `UserPromptExpansion`
- [settings.md](./settings.md) - `skillOverrides`, `disableSkillShellExecution`, `disableBundledSkills`
- [../plugins/components.md](../plugins/components.md) - shipping skills in a plugin

## Sources

- https://code.claude.com/docs/en/skills (redirect target of https://docs.claude.com/en/docs/claude-code/skills)
- https://code.claude.com/docs/en/slash-commands (serves the same skills page)
- https://agentskills.io (Agent Skills open standard, referenced by the docs; not fetched)
