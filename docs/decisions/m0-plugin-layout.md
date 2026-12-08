# Decision: plugin layout, minimum version and checks (M0.1, M0.6)

Status: accepted (2026-12-07). Measured on Claude Code 2.1.339 (macOS arm64).

## Layout

The repository root is a **marketplace**, and the plugin lives in `plugins/vernier/`, as in cds-skills.

```text
.claude-plugin/marketplace.json   marketplace "vernier", one entry: ./plugins/vernier
plugins/vernier/
├── .claude-plugin/plugin.json
├── hooks/hooks.json              mod module + SessionStart command hook
├── hooks/vernier.js              the hooks module
├── instructions/core.md          always-on instruction core (single source)
├── tests/*.test.ts               claude plugin test
├── tests/core.lock               git blob digest of instructions/core.md
└── evals/<case>/                 claude plugin eval
scripts/check.sh                  every check in one script
```

Why not the repository root as the plugin:

- `claude plugin validate --strict` fails on a `CLAUDE.md` at the plugin root (`CLAUDE.md at the plugin root is not loaded as project context`), and this repository needs its `CLAUDE.md`.
- A plugin is copied whole into `~/.claude/plugins/cache/` on install. At the root, `docs/` (about 3,000 lines) would ship to every user.

A root `LICENSE` (MIT) covers the plugin in its subfolder; the validator's directory checks accept it.

## Minimum version

`engines: { "claude-code": ">=2.1.339" }`, the version every M0 spike ran on. The features M0 uses need less (mods 2.1.287, `engines` 2.1.323), but nothing older was measured. Lower it only after running `scripts/check.sh --eval` on the older version.

## Checks (M0.6)

`scripts/check.sh` runs, and stops at the first failure:

1. `claude plugin validate --strict .` (marketplace and plugin) and `claude plugin validate --strict plugins/vernier`.
2. `claude plugin test plugins/vernier` (mod unit tests).
3. The instruction digest lock (see [instruction delivery](./m0-instruction-delivery.md#digest-lock-m04b)).
4. With `--eval` only: `claude plugin eval plugins/vernier --allow-tools mcp__vernier__about --ablation none --no-publish`. It makes real model calls, so it is opt-in. A case that calls a Vernier tool needs that tool in `--allow-tools`, or the tool is refused (`not granted`).

What the test kit allows (found while writing the first test):

- A test file imports only code (`.ts`, `.js`, …). Importing `plugin.json` or a `.md` fails (`is not named like code and was not loaded`).
- `$` in a test is the engine, not a mod's `$`: there is no `$.fs`. A mod's `$.fs.read` becomes an `fs.read` event that the test answers with `on('fs.read', () => ({ value: text }))`. The answer must be wrapped in `{ value }`.
