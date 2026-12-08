# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Vernier

This repository is Vernier (plugin id `vernier`; commands appear as `/vernier:<command>`), a Claude Code plugin under construction. It re-implements Gentle-AI's engineering workflow (ODD in product phase 1, RDD in phase 2) plus native memory. Plan: `docs/roadmap.md` (milestones M0–M6).

## Current state

Product phase 1 is complete: milestones M0, M1, M2 (native memory, since replaced by Claude Code's auto memory in M5.1) and M4 (ODD integration) are done (`docs/decisions/m0-*.md` to `m4-*.md`), and M3 (native code index) was cancelled after a spike (`docs/decisions/m3-search-spike.md`). Next is M5 (refinement and hardening against native Claude Code features, ending with the 0.1.0 release), then M6 (RDD). The repository root is a marketplace (`.claude-plugin/marketplace.json`), and the plugin lives in `plugins/vernier/`: manifest, `hooks/vernier.js` (the mod), `instructions/core.md` (the always-on core, injected by a `SessionStart` hook and locked by `tests/core.lock`), `tests/`, `evals/`.

```sh
scripts/check.sh                          # validate --strict, mod tests, core digest lock
scripts/check.sh --eval                   # also the eval suite (real model calls)
claude --plugin-dir plugins/vernier       # load the plugin for a session
```

Editing `instructions/core.md` on purpose means updating its lock in the same commit: `git hash-object plugins/vernier/instructions/core.md > plugins/vernier/tests/core.lock`.

## Design constraints

These come from `docs/roadmap.md` § Principles and bind every change:

- **Zero third-party dependencies.** Only Claude Code primitives (agents, skills, commands, hooks, output styles, mods), the mods runtime and its `$` API, and `git`. No npm or pip packages, binaries, Python or Node runtimes, network services or telemetry.
- **The mods runtime is the engine.** Logic is mod JavaScript: files through `$.fs`, git through `$.process.run`, state through `$.store`, tools through `$.tool.register` with bodies at `tool.run`. Keep each hook under 10 s of its own CPU time and each file under 4 MiB (`docs/decisions/m0-runtime-limits.md`).
- **Installed only as a plugin.** Never write to `~/.claude/CLAUDE.md` or `settings.json`; instructions reach the model through the plugin's `SessionStart` hook (user-tier mods cannot change the system prompt) and through each agent's own file.
- **Never set `bypassPermissions`.**
- **Rewritten, not copied.** Re-express Gentle-AI and gentle-shell behaviour in our own words and code; credit upstream (MIT) in the README. cds-skills is exempt (same author), but its TUI skill's impeccable credit (`skills/tui/NOTICE.md`) must travel with it.
- **Prompts follow `docs/prompting/`**, and each agent's model and effort follow `docs/decisions/agent-models.md` (subagent effort pinned to `medium` in frontmatter).
- **Every behaviour is tested:** mod code by `claude plugin test`, prompt behaviour by `claude plugin eval`.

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
