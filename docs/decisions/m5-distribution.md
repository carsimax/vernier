# Decision: install Vernier with scripts, not as a plugin (M5)

Status: accepted (2026-12-08), by the user's direction. It supersedes roadmap principles 1 to 3 and 7 as written for the plugin.

## Context

The M5 comparisons kept less of Vernier than phase 1 built:
- [M5.1](./m5-memory.md): native auto memory replaced Vernier's memory.
- [M5.3](./m5-review.md): native `code-review` replaced `odd-verifier`.
- [M5.4](./m5-writer.md): `general-purpose` tied `odd-writer`.

What still adds value is instructions (the core), one cheap agent (`odd-explorer`), skills and one reminder hook. None of these needs the plugin's mod engine.

Vernier is for the author's personal use for now. A plugin wraps each piece in a namespace (`vernier:`), a marketplace, a mod runtime and the mod's limits, which are listed below. Copying the pieces into `~/.claude` is easier to manage.

## Decision

Vernier becomes a set of files installed into `~/.claude` by `install.sh` and removed by `uninstall.sh`. The plugin form is removed entirely: the marketplace, `plugin.json`, the mod (`hooks/vernier.js`), its MCP tools and `claude plugin test`/`eval`.

| Piece | Installed to | Content |
|---|---|---|
| Core instructions | `~/.claude/vernier/core.md`, imported from a marked block in `~/.claude/CLAUDE.md` (`@~/.claude/vernier/core.md`) | The ODD core, without plugin names or `mcp__vernier__*` tools |
| Rules | `~/.claude/rules/` | Only path-scoped rules with a measured gain; none yet |
| Agents | `~/.claude/agents/` | `odd-explorer` (haiku, [M5.2](./m5-explorer.md)) |
| Skills | `~/.claude/skills/` | `odd-tracking`, `verify-method`, `test-first`, `work-unit-commits`, `issue-creation`, `comment-writer`; the `status` and `resume` commands become the skills `odd-status` and `odd-resume`, because `/status` is built in |
| Hooks | `~/.claude/settings.json`, merged into a marked set of entries | The `code-review` reminder as a classic `Stop` hook in Node that reads the transcript; others only as M5.6 and M5.7 decide |

- **Runtime.** Hooks and the installer are plain Node with no npm packages, chosen by the user. Node replaces the mod runtime and `$` API, and `git` stays.
- **Install.** Files are symlinked from the repository, so `git pull` updates them. Anything the installer would replace is backed up first. `CLAUDE.md` and `settings.json` are edited only inside Vernier's marked block or entries. The target directory can be changed, so tests never touch the real `~/.claude`.
- **Tests.** Hook and installer code is covered by `node --test`. Prompt behaviour is covered by a Vernier eval runner: it installs into a fixture repository's `.claude/` (project scope), runs `claude -p` and grades with regex, tool-use and LLM-judge graders.
- **Lost with the mod.**
  - `risk_assess`: unused in the long M5.3 runs.
  - `odd_phase`, `odd_status` and `about`.
  - Admission: it goes with `odd-writer`.
  - Exploration, backstop and commit-slice notices: measured in M5.7, and ported as classic hooks only if they win.
  - The guard: compared with permission deny rules in M5.6.
  - Classic hooks were closed to a user-tier mod ([M1.9](./m1-notices.md)); in `settings.json` they run.

## Consequences

- **Principles change.** "Installed only as a plugin", "never write `CLAUDE.md` or `settings.json`" and "the mods runtime is the engine" are replaced by the rules above. "No permission bypass" and "rewritten, not copied" stay. The repository's `CLAUDE.md` and the roadmap change in the same commit as this record.
- **M6 (RDD) is redesigned.** It assumed a mod engine and will be planned as Node scripts and hooks.
- **Phases:**
  1. This record.
  2. The `claude/` tree, `install.sh` and `uninstall.sh` with tests.
  3. The `Stop` hook.
  4. The eval runner.
  5. Removal of `plugins/` and the marketplace.
  6. Install into the real `~/.claude`, after the user confirms.
