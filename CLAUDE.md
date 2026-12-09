# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Vernier

This repository is Vernier, a set of Claude Code files (core instructions, agent, skills, Node hooks) installed into `~/.claude` by script. It re-implements Gentle-AI's engineering workflow (ODD in product phase 1, RDD in phase 2) on top of Claude Code's native features. Plan: `docs/roadmap.md` (milestones M0–M7).

## Current state

Product phase 1 is complete (M0, M1, M2, M4; M3 cancelled). M5 measures every piece against Claude Code's native features: native memory (M5.1), native `code-review` (M5.3) and `general-purpose` subagents (M5.4) replaced Vernier's versions; `odd-explorer` stays (M5.2). Vernier is moving from a plugin to script installation (`docs/decisions/m5-distribution.md`, roadmap 5.12): until that lands, the working code is still the plugin in `plugins/vernier/` (`hooks/vernier.js`, `instructions/core.md` locked by `tests/core.lock`, `tests/`, `evals/`).

```sh
scripts/check.sh                          # current plugin checks (validate, mod tests, core lock)
```

Editing `plugins/vernier/instructions/core.md` on purpose means updating its lock in the same commit: `git hash-object plugins/vernier/instructions/core.md > plugins/vernier/tests/core.lock`.

## Design constraints

These come from `docs/roadmap.md` § Principles (revised in `docs/decisions/m5-distribution.md`) and bind every change:

- **Minimal dependencies.** Claude Code primitives (CLAUDE.md, rules, agents, skills, hooks), plain Node with no npm packages for hooks and the installer, and `git`. No npm or pip packages, binaries, network services or telemetry.
- **Installed by script, inside marked boundaries.** `install.sh` symlinks into `~/.claude` and backs up what it replaces; it edits `CLAUDE.md` and `settings.json` only inside Vernier's marked block and entries, and `uninstall.sh` removes exactly that. Tests and evals install into a temporary or fixture directory, never the real `~/.claude`; installing there needs the user's confirmation.
- **Never set `bypassPermissions`.**
- **Rewritten, not copied.** Re-express Gentle-AI and gentle-shell behaviour in our own words and code; credit upstream (MIT) in the README. cds-skills is exempt (same author), but its TUI skill's impeccable credit (`skills/tui/NOTICE.md`) must travel with it.
- **Prompts follow `docs/prompting/`**, and each agent's model and effort follow `docs/decisions/agent-models.md` (subagent effort pinned to `medium` in frontmatter).
- **Native first.** A piece survives only when an eval with and without it shows it beats Claude Code's native behaviour; a tie goes to native.
- **Every behaviour is tested:** hook and installer code by `node --test`, prompt behaviour by evals.

## Knowledge base

`docs/` is the project's reference for Claude Code and its plugin system. Start at `docs/README.md`.

- `docs/plugins/`: plugin manifest, layout, components, marketplaces, lifecycle, mods and a full example.
- `docs/claude-code/`: one page per Claude Code capability (subagents, hooks, skills, commands, MCP, settings, permissions, memory and rules, CLI, SDK, integrations, and more).
- `docs/prompting/`: prompt-writing rules for agents, skills, hooks and injected sections, plus evaluation.
- `docs/models/`: the Claude 5 lineup and how to choose a model per role.
- `docs/decisions/`: decision records. Spike results and design choices go here (the roadmap requires a record per M0 spike).
- `docs/upstream/`: analyses of the three upstream projects.

Before designing or changing a plugin component, read the matching page. Each page cites its official sources. Claims marked **unverified** need checking before you rely on them. When Claude Code changes, update the page and its Sources section. When a decision changes, revise its record and say so in place (see the dated revision in `docs/decisions/agent-models.md`), and keep `docs/README.md`'s tables in step with new pages.

## Upstream references

`reference/` is gitignored and holds three upstream clones this plugin takes as reference. Read them for ideas and patterns, but never edit or commit them. To update one, run `git -C reference/<name> pull`.

- `reference/gentle-ai/`: https://github.com/Gentleman-Programming/gentle-ai, the installer that configures existing agents (ODD, RDD, Engram, CodeGraph). Analysis: `docs/upstream/gentle-ai.md`.
- `reference/gentle-shell/`: https://github.com/Gentleman-Programming/gentle-shell, a coding agent built on Pi that brings changes, tasks and the engineering workflow together. A complement to gentle-ai. Analysis: `docs/upstream/gentle-shell.md`.
- `reference/cds-skills/`: https://github.com/carsimax/cds-skills, the author's own earlier Claude Code plugin (`cds`, MIT). Its agents, skills, hook logic, tests and evals may be **ported and adapted** rather than rewritten. Where it conflicts with the roadmap or a decision record, **Vernier's plan wins**. Analysis, mapping and resolved conflicts: `docs/upstream/cds-skills.md`.

The roadmap's "Gentle-AI → native mapping" table says which native piece replaces each upstream piece and in which milestone.

## Conventions

- Commit messages use Conventional Commits prefixes (`docs: …`, as in the history).
