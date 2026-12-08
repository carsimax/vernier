# Prompting

## What it is

This section collects Anthropic's guidance on writing prompts for current Claude models (Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5), focused on the prompts a Claude Code plugin is made of: agent system prompts, skill descriptions and bodies, commands, rules files, hook context and tool descriptions. Model facts are in [../models/README.md](../models/README.md).

| Page | Covers |
|---|---|
| [techniques.md](./techniques.md) | General techniques: clarity, context, examples, XML, roles, long context, output format, prefill status, tool use, parallel calls, thinking and effort, chaining, over-engineering, hallucinations, migration notes |
| [agentic-prompting.md](./agentic-prompting.md) | Context engineering, workflows versus agents, instruction-file style and anti-patterns, subagent prompts and delegation briefs, skill descriptions, tool descriptions, hook-injected context, long-horizon work |
| [evaluation.md](./evaluation.md) | Success criteria, eval design, grading, LLM-as-judge, `claude plugin eval`, skill-creator |

## Checklist

The rules below are the ones most likely to matter for a plugin. Each is backed by a source cited on the linked page.

### Before writing

- [ ] Write the success criterion and a few test prompts first, including one that must not trigger the component. ([evaluation.md](./evaluation.md))
- [ ] Decide whether the rule is a judgment (prompt) or an invariant (hook, permission rule, sandbox). Prompts are followed nearly always, never guaranteed. ([agentic-prompting.md](./agentic-prompting.md#deterministic-versus-prompt-instructions))
- [ ] Include only what Claude cannot find by reading the repo or would rediscover every session.

### Writing

- [ ] Be clear and direct; pass the "colleague with minimal context" test.
- [ ] Give the reason behind a constraint; Claude generalizes from it.
- [ ] Say what to do rather than what not to do.
- [ ] Use plain wording. No ALL CAPS, IMPORTANT, CRITICAL or stacked MUSTs: current models over-apply emphasized rules.
- [ ] Avoid bare "never"; state the scope and the exception ("ask before deleting files").
- [ ] Remove contradictions and stale cautions; one source of truth per rule.
- [ ] Use 3 to 5 diverse examples in `<example>` tags when format or tone matters.
- [ ] Use XML tags or Markdown headers to separate instructions, context and input.
- [ ] Put long documents first and the question last.
- [ ] Use one term per concept; no time-sensitive statements.
- [ ] Put the most important instructions at the top of a skill (compaction can keep only the start).

### Thinking, effort and output

- [ ] Control depth with `effort` (frontmatter or session), not with "think hard" or "think less" wording.
- [ ] Never ask the model to write its reasoning in the response; current models can refuse with `reasoning_extraction`.
- [ ] Do not rely on assistant prefill (400 error on current models); use structured outputs or explicit format instructions.
- [ ] Ask explicitly for summaries, progress updates or a fuller ("ambitious") result when you want them; current models are concise and literal.

### Agents, skills and tools

- [ ] Skill and agent descriptions: third person, what it does plus when to use it, real trigger words, key use case first (1,536-character listing cap in Claude Code).
- [ ] Skill body under 500 lines; detail in files linked one level deep; scripts for deterministic steps.
- [ ] Enforce tool limits with `tools:` frontmatter, not prose.
- [ ] Delegation briefs state goal, known context, scope, files, verification command, output format and length, and stop condition.
- [ ] Delegate for parallelism, isolation or independent review, not for a smarter answer; multi-agent runs cost many times more tokens.
- [ ] Tool descriptions: unambiguous parameter names, examples, boundaries with similar tools, errors that explain the fix; say when the tool applies (forced `tool_choice` is unavailable on current models).
- [ ] Hook `additionalContext`: short factual statements, not imperative pseudo-system commands; avoid per-step injections after tool results.
- [ ] Agents that act: include scope ("stop and report when done and checked"), verification ("run a real check"), and confirmation for destructive or shared-state actions.
- [ ] Long tasks: a checklist or JSON state file, git as checkpoint, a completion condition, and a `Stop` hook or `/goal` for enforcement.

### Testing

- [ ] Run each component with and without the plugin (`claude plugin eval`, baseline arm) and drop components with no measurable `Δ`.
- [ ] Test on every model the plugin may run on; Haiku needs more explicit steps than Opus.
- [ ] Read transcripts before changing graders; suspect a small judge when correct outputs fail.
- [ ] Re-run the suite on each new model release and rerun the effort sweep.

## Related

- [../models/README.md](../models/README.md), [../models/choosing.md](../models/choosing.md)
- [../claude-code/subagents.md](../claude-code/subagents.md), [../claude-code/skills.md](../claude-code/skills.md), [../claude-code/memory-and-rules.md](../claude-code/memory-and-rules.md), [../claude-code/hooks.md](../claude-code/hooks.md), [../claude-code/interactive-features.md](../claude-code/interactive-features.md)
- [../plugins/lifecycle.md](../plugins/lifecycle.md)

## Sources

- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices
- https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
- https://code.claude.com/docs/en/best-practices
- https://code.claude.com/docs/en/plugin-evals
- https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
- https://www.anthropic.com/engineering/writing-tools-for-agents
- https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents
