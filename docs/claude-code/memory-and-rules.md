# Memory and rules

Claude Code starts each session with an empty context window. Two mechanisms carry knowledge across sessions:

- **CLAUDE.md files** (and, optionally, `AGENTS.md`): instructions you write. Includes `.claude/rules/*.md` rule files.
- **Auto memory**: notes Claude writes for itself under `~/.claude/projects/<project>/memory/`.

Both are **context, not enforced configuration**. CLAUDE.md content is delivered as a user message after the system prompt, not inside the system prompt. Anything that must always or never happen belongs in [permissions](./permissions.md) (`permissions.deny`), [sandboxing](./permissions.md#sandboxing), or a [hook](./hooks.md) (for example `PreToolUse`).

Related: [settings.md](./settings.md) (memory-related keys), [output-styles.md](./output-styles.md) (system-prompt-level changes), [hooks.md](./hooks.md) (`InstructionsLoaded`), [../plugins/components.md](../plugins/components.md).

> Source snapshot: official docs at `code.claude.com/docs/en/memory` fetched 2026-12-07. Version numbers quoted are from the docs.

## CLAUDE.md vs auto memory

| | CLAUDE.md files | Auto memory |
| :- | :- | :- |
| Who writes it | You | Claude |
| Contains | Instructions and rules | Learnings and patterns |
| Scope | Project, user, or organization | Per repository, shared across worktrees |
| Loaded | Every session | When auto memory is on: first 200 lines or 25 KB of `MEMORY.md` |
| Use for | Coding standards, workflows, architecture | Preferences, corrections, context not derivable from code |

## The CLAUDE.md hierarchy

Listed in load order, broadest first (later content appears later in context):

| Scope | Location | Purpose | Shared with |
| :- | :- | :- | :- |
| Managed policy | macOS `/Library/Application Support/ClaudeCode/CLAUDE.md`; Linux/WSL `/etc/claude-code/CLAUDE.md`; Windows `C:\Program Files\ClaudeCode\CLAUDE.md` | Organization-wide instructions deployed by IT | All users on the machine |
| User | `~/.claude/CLAUDE.md` | Personal preferences for all projects | Only you |
| Project | `./CLAUDE.md` or `./.claude/CLAUDE.md` | Team instructions, committed to git | Team via source control |
| Local | `./CLAUDE.local.md` | Personal project-specific notes; add to `.gitignore` yourself | Only you, this project |

Managed content can also be inlined with the managed-only settings key `claudeMd` (a string; newlines as `\n`). It has the same precedence as the managed file and is ignored in user, project and local settings:

```json
{
  "claudeMd": "Always run `make lint` before committing.\nNever push directly to main."
}
```

### How files are discovered and loaded

1. **Ancestors, at launch.** Claude Code loads `CLAUDE.md` and `CLAUDE.local.md` from the current working directory and every directory above it. Starting in `foo/bar/` loads `foo/CLAUDE.md` and `foo/bar/CLAUDE.md` (plus any `CLAUDE.local.md` next to them).
2. **Concatenation, not override.** All discovered files are concatenated. Order is from the filesystem root down to the working directory, so the nearest file is read last. Within one directory, `CLAUDE.local.md` is appended after `CLAUDE.md`.
3. **Subdirectories, on demand.** `CLAUDE.md`/`CLAUDE.local.md` files below the working directory are loaded the first time Claude reads, writes or edits a file in that subdirectory (including Bash reads that "count as a read", such as `cat` or `head` on one file). A `Loaded <path>` line appears in the terminal when this happens.
4. **HTML comments stripped.** Block-level `<!-- ... -->` comments are removed before injection (comments inside code blocks are kept). Use them for maintainer notes that cost no tokens.
5. **Additional directories.** Files in directories added with `--add-dir` are **not** loaded unless `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1` is set. With it, the added directory's `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md` and non-path-scoped `.claude/rules/*.md` load.
6. **`--setting-sources`.** Excluding `project` skips project rules; excluding `local` skips `CLAUDE.local.md`.
7. **Compaction.** After `/compact`, the project-root CLAUDE.md is re-read from disk and re-injected. Nested CLAUDE.md files and path-scoped rules reload on demand when matching files are touched again. Instructions given only in chat are lost.

### Size limits

| What | Limit |
| :- | :- |
| Recommended CLAUDE.md length | Under 200 lines per file (startup and `/status` warn when exceeded, and when the combined total is too large) |
| Any CLAUDE.md file | Skipped entirely above 4 MiB |
| On-demand files (subdirectory CLAUDE.md/CLAUDE.local.md and their imports, subdirectory rules, path-scoped rules) | Truncated above 40,000 characters (200K context) or 150,000 characters (1M context; 200,000 on Opus 4.6 / Sonnet 4.6). Claude receives the start plus a note to Read the rest (v2.1.309+) |
| Auto memory `MEMORY.md` | First 200 lines or 25 KB loaded |

Imports do not reduce context cost: imported files load together with the file that imports them.

## Imports with `@path`

```text
See @README for project overview and @package.json for available npm commands.

# Additional Instructions
- git workflow @docs/git-instructions.md
```

- Relative and absolute paths are allowed. Relative paths resolve against the **importing file**, not the working directory. `~` works (`@~/.claude/my-project-instructions.md`).
- Recursive imports up to a maximum depth of **four hops**.
- Paths with spaces: escape each space with a backslash (`@Design\ Docs/api-conventions.md`). Quoted paths are not imported at all.
- Imports inside Markdown code spans and fenced code blocks are ignored. Write `` `@README` `` to mention a path without importing it.
- **External imports** (paths resolving outside the working directory) in project-level memory files trigger a one-time approval dialog per project listing the files. If declined, they stay disabled and the dialog does not reappear. User-scope files (`~/.claude/CLAUDE.md`, `~/.claude/rules/`) load their imports without a dialog, except in desktop Cowork sessions, which skip external imports from user-scope files.
- Tip: a gitignored `CLAUDE.local.md` exists only in the worktree where you created it. To share personal instructions across worktrees, import a file from your home directory instead.

## Rules: `.claude/rules/`

Rule files are Markdown files that modularise instructions. All `.md` files are discovered **recursively** (subfolders such as `frontend/` are fine).

```text
your-project/
└── .claude/
    ├── CLAUDE.md
    └── rules/
        ├── code-style.md
        ├── testing.md
        └── security.md
```

| Location | Applies to | Load order |
| :- | :- | :- |
| `~/.claude/rules/**/*.md` | Every project on the machine | Before project rules |
| `<project>/.claude/rules/**/*.md` | The project | After user rules |
| `<subdir>/.claude/rules/**/*.md` | That subtree | On demand |

- Rules **without** `paths` frontmatter load at launch with the same priority as `.claude/CLAUDE.md`.
- User and project rules do not override each other; on conflict Claude may follow either.

### Path-scoped rules (`paths` frontmatter)

```markdown
---
paths:
  - "src/api/**/*.ts"
  - "src/**/*.{ts,tsx}"
---
# API Development Rules
- All API endpoints must include input validation
```

| Field | Required | Description |
| :- | :- | :- |
| `paths` | No | Glob patterns. YAML list or comma-separated string. The **only** frontmatter field read; other fields are ignored silently. Frontmatter is stripped before loading. |

- A path-scoped rule loads when Claude uses Read, Write or Edit on a matching file, or reads it via a Bash command that counts as a read. Symlinked paths into the project also match.
- Base directory for patterns: for project rules, the directory containing the rule's `.claude` folder; for user rules, the session's primary working directory.
- Pattern examples: `**/*.ts` (anywhere), `src/**/*` (all under `src/`), `*.md` (anywhere), `/*.md` (base directory only), `src/components/*.tsx` (that directory only).
- `[` starts a bracket expression; an invalid one (for example `photos [2024/**`) matches nothing. Escape a literal bracket inside single quotes: `'photos \[2024/**'`.
- Brace expansion is budgeted: 1,000 expanded patterns and 4 MiB per rule. Patterns over budget are used unexpanded (and match nothing).
- Invalid YAML frontmatter is ignored and the rule loads as if unscoped; `claude --debug` shows the parse error.
- Path-scoped rules in `--add-dir` directories never load.
- For sibling worktrees, start in that worktree or move with `/cd`.

### Sharing rules with symlinks

`.claude/rules/` supports symlinks (circular links are detected):

```bash
ln -s ~/shared-claude-rules .claude/rules/shared
ln -s ~/company-standards/security.md .claude/rules/security.md
```

A symlink whose target is outside the working directory is treated as an external import: it waits for the per-project approval dialog, and after approval only rules without `paths` load from it. Symlinks to network paths (UNC `\\server\share`, `/net`, `/Network`) are not followed (`\\wsl$` is not considered a network path). To share rules without approval, put them in `~/.claude/rules/`.

### Rules vs skills

Rules load every session (or whenever matching files are touched). Multi-step procedures or task-specific guidance that need not be in context all the time belong in [skills](./skills.md), which load only when invoked or judged relevant.

## Excluding files: `claudeMdExcludes`

```json
{
  "claudeMdExcludes": [
    "**/monorepo/CLAUDE.md",
    "/home/user/monorepo/other-team/.claude/rules/**"
  ]
}
```

- Glob patterns or absolute paths matched against absolute file paths. Arrays merge across all settings layers. Typically placed in `.claude/settings.local.json`.
- The managed CLAUDE.md cannot be excluded.
- For symlinked rule files, a pattern matching either the link path or the target excludes it (v2.1.239+).

## AGENTS.md support

Claude Code can read `AGENTS.md` directly (v2.1.277+) through a built-in plugin, `cc-plugin-agents-md@builtin` (ID `agents-md@builtin` before v2.1.285).

| Repository has | Claude reads (default) |
| :- | :- |
| `AGENTS.md` and no `CLAUDE.md`/`.claude/CLAUDE.md`/`CLAUDE.local.md` in cwd or above | `AGENTS.md` (and `.claude/AGENTS.md`) in cwd and ancestors at start; subdirectory `AGENTS.md` on demand |
| Both `AGENTS.md` and a `CLAUDE.md`/`CLAUDE.local.md` | CLAUDE.md files only |
| `CLAUDE.md` containing `@AGENTS.md` | CLAUDE.md with AGENTS.md via the import |

`~/.claude/CLAUDE.md`, the managed CLAUDE.md and `.claude/rules/` do not count for that check. `AGENTS.local.md`, `AGENTS.override.md` and `.agents/` are never read.

The **Project instructions** option in `/config` (or `pluginConfigs` in user, `--settings` or managed settings; ignored in project/local files) selects:

| Value | Effect |
| :- | :- |
| `claude-md-or-agents-md` | Default, as in the table above |
| `claude-md-and-agents-md` | Both; per directory CLAUDE.md first, then AGENTS.md; no double loading |
| `claude-md` | CLAUDE.md only |
| `managed-only` | Only managed CLAUDE.md and auto memory at launch; on-demand subdirectory files and path-scoped rules still load |

```json
{
  "pluginConfigs": {
    "cc-plugin-agents-md@builtin": {
      "options": { "instructionFiles": "claude-md-and-agents-md" }
    }
  }
}
```

Differences for an `AGENTS.md` read through this setting: `InstructionsLoaded` hooks do not fire; `--add-dir` directories do not load their `AGENTS.md`; external imports load only if already approved. Portable alternative: a `CLAUDE.md` containing `@AGENTS.md` plus Claude-specific notes, or a `CLAUDE.md -> AGENTS.md` symlink (avoid symlinks on Windows; Edit/Write refuse to write through a symlink).

`/init` generates a starter CLAUDE.md (or suggests improvements to an existing one) and imports Cursor (`.cursor/rules/`, `.cursorrules`) and Copilot (`.github/copilot-instructions.md`) instructions. With `CLAUDE_CODE_NEW_INIT=1` it runs an interactive multi-phase flow and also reads `AGENTS.md`, `.devin/rules/`, `.windsurf/rules/`, `.windsurfrules`, `.clinerules`. `/import` copies another agent's configuration (instructions, MCP servers, commands, subagents, skills).

## Auto memory

Claude saves notes of four `type`s (recorded in each memory file's frontmatter): `user`, `feedback`, `project`, `reference`. It skips anything derivable from the code or already in CLAUDE.md.

| Aspect | Behaviour |
| :- | :- |
| Default | On in local sessions; off by default in self-hosted environment sessions |
| Toggle | `/memory` toggle (writes `autoMemoryEnabled` to `~/.claude/settings.json`); per project `"autoMemoryEnabled": false`; env `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` |
| Cannot be re-enabled from | Background sessions, or sessions started by another Claude Code session |
| Location | `~/.claude/projects/<project>/memory/`, `<project>` derived from the git repository (all worktrees and subdirectories share one); outside git, the project root |
| Custom location | `autoMemoryDirectory` (absolute or `~/` path; any settings scope; in project files it is subject to workspace trust) or `CLAUDE_CODE_PROJECT_DIR_NAME` with `CLAUDE_CONFIG_DIR` |
| Files | `MEMORY.md` index (one line per memory, loaded at start, 200 lines / 25 KB) plus topic files read on demand |
| Timestamps | A `modified` ISO 8601 frontmatter field is recorded on writes to files that start with frontmatter |
| Retention | Excluded from the `cleanupPeriodDays` transcript sweep; machine-local, not synced |
| Subagents | Main-conversation memory is not loaded into subagents (forks excepted); subagents can have their own via the `memory` frontmatter field ([subagents.md](./subagents.md)) |

When `MEMORY.md` nears its limit, Claude Code reminds Claude to shorten it; when over, the write succeeds but returns an error asking Claude to rewrite the index.

Asking Claude to "remember" something saves it to auto memory. To put it in CLAUDE.md, ask explicitly ("add this to CLAUDE.md") or edit the file.

## `/memory` and the `#` shortcut

`/memory` lists CLAUDE.md, CLAUDE.local.md and other memory locations across user and project scopes (including files that do not exist yet; selecting one creates it), toggles auto memory, and opens the auto memory folder. Files open in your configured editor.

**The `#` quick-add shortcut** (start a prompt with `#` to append to memory) appeared in older Claude Code releases. It is **not documented** in the current Interactive mode or Memory pages (the documented prompt prefixes are `/`, `!`, `@`, `:` and `?`). Treat it as unverified/removed.

## Debugging

- `/context all` lists loaded files under **Memory files** (in fullscreen, `/context` collapses the list).
- `/status` warns about oversized instruction files.
- `/doctor prompt-audit [path]` (v2.1.283+) audits CLAUDE.md, CLAUDE.local.md, AGENTS.md, rules, skills, commands, subagents and output styles for outdated or conflicting content.
- The `InstructionsLoaded` hook fires when a CLAUDE.md or `.claude/rules/*.md` file is loaded (at start and lazily) and can log why ([hooks.md](./hooks.md)).
- An `Instruction file not loaded` notice is documented in the errors page.
- If your CLAUDE.md defines commit/PR rules, disable the built-in ones with `includeGitInstructions` and set `attribution`.
- For system-prompt-level instructions, use `--append-system-prompt` or an [output style](./output-styles.md).

## Writing guidance (from the docs)

- Concrete and verifiable: "Use 2-space indentation", "Run `npm test` before committing", "API handlers live in `src/api/handlers/`".
- Under 200 lines; headers and bullets; remove contradictions (Claude may pick either side arbitrarily).
- Add an entry when Claude repeats a mistake, a review catches missing context, or you retype the same correction.
- Use managed settings for enforcement (`permissions.deny`, `sandbox.enabled`, `env`, `forceLoginMethod`) and managed CLAUDE.md for behavioural guidance.

## Sources

- How Claude remembers your project: <https://code.claude.com/docs/en/memory> (formerly <https://docs.claude.com/en/docs/claude-code/memory>)
- All settings (`claudeMd`, `claudeMdExcludes`, `autoMemoryEnabled`, `autoMemoryDirectory`): <https://code.claude.com/docs/en/settings-reference.md>
- Hooks reference (`InstructionsLoaded`): <https://code.claude.com/docs/en/hooks.md>
- Interactive mode (prompt prefixes): <https://code.claude.com/docs/en/interactive-mode.md>
