# Output styles

An output style is a set of instructions that sets Claude's role, tone and response format for every response in a session. It changes the instructions Claude Code sends with each request (system-prompt level), unlike `CLAUDE.md`, which is delivered as a user message. It is guidance, not enforcement: for guaranteed behaviour use [hooks](./hooks.md) or [permissions](./permissions.md).

Related: [memory-and-rules.md](./memory-and-rules.md), [settings.md](./settings.md) (`outputStyle` key), [../plugins/components.md](../plugins/components.md) (plugin `output-styles/`).

> Source snapshot: <https://code.claude.com/docs/en/output-styles> fetched 2026-12-07.

## Built-in styles

| Style | What changes | Use it when |
| :- | :- | :- |
| `default` | No style instructions; standard software-engineering system prompt | Normal coding |
| Proactive | Starts work immediately, makes reasonable assumptions on routine decisions, does not enter plan mode unless asked; still checks before destructive or production-affecting actions | You prefer correcting course over answering routine questions |
| Concise | First sentence states the result; no preamble, narration or recap; simple answers in 1-3 sentences (full length for requested detail, errors, failing tests, security warnings, destructive confirmations) | Default replies are too long |
| Explanatory | Adds `★ Insight` blocks (2-3 points) explaining choices | Learning a codebase |
| Learning | Insight blocks plus `TODO(human)` markers where you write the code; Claude stops and waits ("Learn by Doing") | Hands-on practice |

Proactive does **not** change the permission mode; prompts still appear according to the mode. (Unverified, from memory of older releases: earlier docs listed only Default, Explanatory and Learning. The current docs list all five.)

## Selecting a style

| Method | Where it saves |
| :- | :- |
| `/output-style <style>` (case-insensitive; no argument lists styles and marks the current one) | `.claude/settings.local.json` |
| `/config` > **Output style** | `.claude/settings.local.json` |
| VS Code: `/` command menu > **Output styles** (v2.1.257+) | `.claude/settings.local.json` |
| Edit `outputStyle` in any settings file (case must match, for example `"Explanatory"`) | That file |

```json
{
  "outputStyle": "Explanatory"
}
```

- Set `outputStyle` in `~/.claude/settings.json` for a cross-project default; project files take precedence.
- `/output-style` also works in `-p`, Agent SDK sessions and Remote Control (built-in styles only there) since v2.1.269.
- A mid-session switch applies from the next message (since v2.1.251; earlier versions needed `/clear` or a new session). The switch costs a prompt-cache miss on the next request.
- Desktop app: `/config` opens app settings; edit `outputStyle` in a settings file instead.

## Custom styles

A custom style is a Markdown file: YAML frontmatter plus the instructions. The file name becomes the style name unless `name` is set.

| Level | Location |
| :- | :- |
| User | `~/.claude/output-styles/*.md` |
| Project | `.claude/output-styles/*.md` (every such directory between the working directory and the repo root; the nearest wins on name clashes) |
| Managed | `.claude/output-styles/` inside the managed settings directory |
| Plugin | `output-styles/` in the plugin root |

```markdown
---
name: Diagrams first
description: Lead every explanation with a diagram
keep-coding-instructions: true
---
When explaining code, architecture, or data flow, start with a Mermaid diagram
showing the structure, then explain in prose.

## Diagram conventions
Use `flowchart TD` for control flow and `sequenceDiagram` for request paths.
Keep diagrams under 15 nodes.
```

### Frontmatter reference

All fields are optional; names are lowercase-hyphenated; misspelled fields are silently ignored; unparsable YAML loads the style under its file name with no fields (see `claude --debug`).

| Field | Default | Description |
| :- | :- | :- |
| `name` | File name | Name shown in the `/config` picker and used by `/output-style` |
| `description` | none | Shown in the picker |
| `keep-coding-instructions` | `false` | Keep Claude Code's built-in software-engineering section of the full system prompt alongside the style |
| `force-for-plugin` | `false` | Plugin styles only: apply automatically while the plugin is enabled, overriding the user's `outputStyle`; first loaded plugin wins if several set it |

In the terminal, style files are read at startup: restart Claude Code after creating or editing one.

## How styles work

- The active style's instructions are sent with every request.
- On the **full** system prompt, a custom style drops Claude Code's built-in software-engineering instructions (scoping changes, comments, verification) unless `keep-coding-instructions: true`. The shorter system prompt does not contain that section, so the field has no effect there; set `CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT=0` to force the full prompt.
- Styles apply to the main conversation and to forks. Other subagents use their own system prompt and are unaffected.
- Styles add input tokens (mitigated by prompt caching). Explanatory and Learning increase output tokens; Concise reduces them.

## Choosing the right mechanism

| You want | Use |
| :- | :- |
| Every response in a certain voice/length/format, or a different role | Output style |
| Project conventions, commands, structure | [CLAUDE.md](./memory-and-rules.md) |
| Instructions for one kind of task | [Skill](./skills.md) |
| Something that must always happen | [Hook](./hooks.md) |
| Focused helper with own model/tools | [Subagent](./subagents.md) |
| One-off addition to the system prompt at launch | `--append-system-prompt` |

## Sources

- Output styles: <https://code.claude.com/docs/en/output-styles> (formerly <https://docs.claude.com/en/docs/claude-code/output-styles>)
- All settings (`outputStyle`): <https://code.claude.com/docs/en/settings-reference.md>
