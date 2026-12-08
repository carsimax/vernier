# Vernier

Vernier is a Claude Code plugin that adds a disciplined engineering workflow on top of Claude Code: Organic Driven Development (ODD) first, then Receipt-Driven Development (RDD), with native memory and a native code index. It has zero third-party dependencies: everything runs on Claude Code's own primitives, its mods runtime and `git`.

**Status: milestone M1 in progress.** This build delivers the ODD protocol at session start (steps, task size, high-risk items, the Risk line, delegation rules) and ships three agents: `odd-explorer` (read-only mapping), `odd-writer` (bounded edits inside allowed surfaces) and `odd-verifier` (independent checks for high-risk changes). Two tools: `mcp__vernier__risk_assess` classifies the current change as passive, medium or high risk, and `mcp__vernier__about` reports the installed version. A mod guard keeps each agent on its allowed models. Runtime enforcement, risk assessment and the tracking skills follow.

## Install

```sh
claude plugin marketplace add carsimax/vernier
claude plugin install vernier@vernier
```

Or load it for one session from a clone: `claude --plugin-dir plugins/vernier`.

Requires Claude Code 2.1.339 or later. Where mods do not run (Desktop WSL and SSH sessions), Vernier still delivers its instructions but registers no tools.

## Credits

Vernier re-expresses, in its own words and code, the engineering workflow of [Gentle-AI](https://github.com/Gentleman-Programming/gentle-ai) and [gentle-shell](https://github.com/Gentleman-Programming/gentle-shell) by Gentleman Programming (both MIT). It also adapts parts of [cds-skills](https://github.com/carsimax/cds-skills) (MIT, same author).

## License

MIT. See [LICENSE](../../LICENSE).
