# Vernier

This repository is Vernier (plugin id `vernier`), a Claude Code plugin under construction. Plan: `docs/roadmap.md`.

## Knowledge base

`docs/` is the project's reference for Claude Code and its plugin system. Start at `docs/README.md`.

- `docs/plugins/`: plugin manifest, layout, components, marketplaces, lifecycle, mods and a full example.
- `docs/claude-code/`: one page per Claude Code capability (subagents, hooks, skills, commands, MCP, settings, permissions, memory and rules, CLI, SDK, integrations, and more).

Before designing or changing a plugin component, read the matching page. Each page cites its official sources. Claims marked **unverified** need checking before you rely on them. When Claude Code changes, update the page and its Sources section.

## Upstream references

`reference/` is gitignored and holds two upstream clones this plugin takes as reference. Read them for ideas and patterns, but never edit or commit them. To update one, run `git -C reference/<name> pull`.

- `reference/gentle-ai/`: https://github.com/Gentleman-Programming/gentle-ai, the installer that configures existing agents (ODD, RDD, Engram, CodeGraph). Analysis: `docs/upstream/gentle-ai.md`.
- `reference/gentle-shell/`: https://github.com/Gentleman-Programming/gentle-shell, a coding agent built on Pi that brings changes, tasks and the engineering workflow together. A complement to gentle-ai.
