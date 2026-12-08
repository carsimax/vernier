# Vernier

This repository is Vernier (plugin id `vernier`), a Claude Code plugin under construction. Plan: `docs/roadmap.md`.

## Knowledge base

`docs/` is the project's reference for Claude Code and its plugin system. Start at `docs/README.md`.

- `docs/plugins/`: plugin manifest, layout, components, marketplaces, lifecycle, mods and a full example.
- `docs/claude-code/`: one page per Claude Code capability (subagents, hooks, skills, commands, MCP, settings, permissions, memory and rules, CLI, SDK, integrations, and more).

Before designing or changing a plugin component, read the matching page. Each page cites its official sources. Claims marked **unverified** need checking before you rely on them. When Claude Code changes, update the page and its Sources section.

## Upstream reference

`reference/gentle-ai/` is a gitignored clone of https://github.com/Gentleman-Programming/gentle-ai, the upstream this plugin takes as its reference. Read it for ideas and patterns, but never edit it or commit it. To update it, run `git -C reference/gentle-ai pull`.
