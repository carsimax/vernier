# Vernier

A Claude Code plugin that brings a disciplined engineering workflow (ODD, then RDD), native memory and a native code index, with zero third-party dependencies. Work in progress; see the [roadmap](./docs/roadmap.md).

Inspired by [Gentle-AI](https://github.com/Gentleman-Programming/gentle-ai) and [gentle-shell](https://github.com/Gentleman-Programming/gentle-shell) (both MIT), rewritten from scratch as a Claude Code plugin. Parts are adapted from [cds-skills](https://github.com/carsimax/cds-skills) (MIT, same author).

## Install

```sh
/plugin install vernier --marketplace carsimax/vernier
```

The plugin lives in [`plugins/vernier/`](./plugins/vernier/README.md); this repository root is its marketplace. Run `scripts/check.sh` for the full test suite.

## Knowledge base

[`docs/`](./docs/README.md) documents everything a Claude Code plugin can contain and every Claude Code capability it can build on: subagents, hooks, skills, slash commands, MCP servers, output styles, mods, memory and rules, settings, permissions, the CLI, the SDK and integrations.
