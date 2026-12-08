# Claude Code plugins

This section documents Claude Code plugins: what they are, how they are laid out, the manifest schema, every component type, marketplaces, the install/update lifecycle, mods (plugins that change Claude Code's own interface and behaviour), and a complete sample plugin.

All content was researched from the official documentation at `code.claude.com/docs` (retrieved 2026-12-07). Claims that could not be confirmed from an official page are marked **unverified**. Many features carry a minimum Claude Code version; those are noted where the docs give one.

## What a plugin is

A Claude Code plugin is a directory of components that Claude Code installs and loads as one unit. Components include:

- **Skills** (`skills/<name>/SKILL.md`) and legacy **commands** (`commands/*.md`)
- **Agents** / subagents (`agents/*.md`)
- **Hooks** (`hooks/hooks.json`), including a **hooks module** that turns the plugin into a **mod**
- **MCP servers** (`.mcp.json`) and **LSP servers** (`.lsp.json`)
- **Output styles**, **themes**, **monitors**, **workflows**, **channels**, and **executables** (`bin/`)

A plugin usually has a manifest at `.claude-plugin/plugin.json`. The manifest is optional; only `name` is required inside it.

Every component is namespaced under the plugin name: a skill `review` in plugin `my-plugin` runs as `/my-plugin:review`, an agent `reviewer` becomes `my-plugin:reviewer`, an MCP server `db` appears as `plugin:my-plugin:db`.

Most plugins come from a **marketplace**, a catalog file (`.claude-plugin/marketplace.json`) that lists plugins and where to fetch each one. Plugins are installed by id: `plugin-name@marketplace-name`.

### When to use a plugin

Skills, subagents, hooks, and MCP servers all work on their own (for example from `~/.claude/skills/` or `.claude/settings.json`). Use a plugin when you want to package several of them as one unit, share them, install them across many projects, or publish versioned releases.

### What an enabled plugin costs

- **Context**: the name and description of every model-invocable skill, agent, and command is in Claude's context on every turn.
- **Processes**: plugin MCP servers run alongside every session where the plugin is enabled; hooks fire on their events.
- **Permissions**: plugin code runs with your user privileges. See [lifecycle.md](lifecycle.md#trust-and-security).

## Index

| Page | Contents |
| :- | :- |
| [manifest.md](manifest.md) | `.claude-plugin/plugin.json`: every field, types, required/optional, path rules, `userConfig`, `channels`, `dependencies`, validation |
| [structure.md](structure.md) | Directory layout, default locations vs. custom paths, how manifest keys replace/add/merge, `${CLAUDE_PLUGIN_ROOT}` and other variables, naming |
| [components.md](components.md) | Every component type (skills, commands, agents, hooks, MCP, LSP, output styles, themes, monitors, workflows, channels, executables, mods) and how each is declared |
| [marketplaces.md](marketplaces.md) | `marketplace.json` schema, plugin source types, marketplace source types, hosting, `extraKnownMarketplaces`, `enabledPlugins`, org policy, trust |
| [lifecycle.md](lifecycle.md) | Installing, scopes, enabling/disabling, `/plugin` and `claude plugin` subcommands, updates, versioning, debugging, validation, local testing, evals, publishing |
| [mods.md](mods.md) | Mods: hooks modules written in JS/TS that draw panes, bands, toasts, status lines, register commands and tools (`$.tool.register`), and intercept tool calls |
| [examples.md](examples.md) | A complete, realistic sample plugin tree with every component type and full file contents |

## Related capability pages

Pages about each capability outside the plugin context live in `docs/claude-code/`:

- [Subagents](../claude-code/subagents.md)
- [Hooks](../claude-code/hooks.md)
- [Skills](../claude-code/skills.md)
- [Slash commands](../claude-code/slash-commands.md)
- [MCP](../claude-code/mcp.md)
- [Output styles](../claude-code/output-styles.md)
- [Status line](../claude-code/statusline.md)
- [Settings](../claude-code/settings.md)
- [Memory and rules](../claude-code/memory-and-rules.md)

## Quick start

```bash
# Scaffold a plugin that loads in every session (~/.claude/skills/<name>/)
claude plugin init my-helper --with skills hooks

# Or develop a plugin in any folder and load it for one session
claude --plugin-dir ./my-plugin

# Check it
claude plugin validate ./my-plugin --strict

# Inside a running session, pick up edits
/reload-plugins
```

## Sources

- Plugins overview: https://code.claude.com/docs/en/plugins/overview
- Create a plugin: https://code.claude.com/docs/en/plugins/create
- Add components to a plugin: https://code.claude.com/docs/en/plugins/components
- Plugin manifest reference: https://code.claude.com/docs/en/plugins/manifest-reference
- Documentation index: https://code.claude.com/docs/llms.txt
