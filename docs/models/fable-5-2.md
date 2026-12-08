# Claude Fable 5.2

## What it is

Claude Fable 5.2 (`claude-fable-5-2`, released November 9, 2026) is "Anthropic's most capable model open to all customers", built "for demanding reasoning and long-horizon agentic work". Anthropic does not recommend it as a starting point: "For most workloads, start with the latest Claude Opus model, and move to Claude Fable 5.2 when your evals on a Claude Opus model at higher effort still don't meet your requirements." Its sibling Claude Mythos 5.2 has the same capabilities and price but is limited to verified organizations.

| Spec | Value |
|---|---|
| Context window / max output | 1M / 128K tokens |
| Price | $8 input, $40 output per MTok; cache write $10 (5 min) or $16 (1 h); cache read $0.20 (2.5% of input); Batch $4 / $20 |
| Fast mode | $16 / $80 per MTok |
| Thinking | Adaptive, always on; the only thinking mode |
| Effort | low, medium, high, xhigh, max; API default `high` |
| Knowledge cutoff | Jun 2026 |
| Latency tier | Moderate |
| Platforms | Claude API, Bedrock `bedrock-runtime` only (`global.anthropic.claude-fable-5-2` or `us.`), Claude Platform on AWS, Google Cloud (both), Microsoft Foundry (Anthropic-hosted) |
| Data retention | Requires 30-day retention; not available under legacy zero data retention unless authorized |
| Retirement | Not sooner than November 9, 2027 |

Typical uses named by Anthropic: "agent sessions that run for hours, multistep deep research, and analysis carried through to a finished document, spreadsheet, or deck."

## API constraints

- `temperature`, `top_p`, `top_k`: omit them (400 error).
- Forced tool use (`tool_choice` `any` or `tool`): 400 error. Use `auto` plus strict tool use, or JSON outputs.
- Prefix check: changing `system`, `tools` or any earlier message invalidates later thinking blocks and returns a 400 error ("The block is bound to a different conversation"). Claude Code, the Agent SDK and Managed Agents already keep history append-only.
- Only Fable 5.2 and Mythos 5.2 read Fable 5.2 thinking blocks. Moving a conversation from Fable 5.2 to any other model loses its reasoning for those turns.
- `computer_20251124` rejected outside Bedrock; the advisor for a Fable 5.2 executor must be Fable 5.2 or Mythos 5.2.

## Behaviour quirks and prompting differences

From "Prompting Claude Fable 5.2":

- **Effort.** Start at `high`; "You get most of the capability gain when using `high` effort." `low` suits quick back-and-forth, well-specified tasks and "intelligent and fast subagents"; `medium` suits interactive coding and everyday knowledge work; `xhigh` for the hardest measured work; `max` for ceiling tests and open-ended problems such as mathematics. At `high` and above the model "thinks before almost every reply, including a reply to a greeting." Effort has little effect on reply length; use prompting for length and tone.
- **Thinking-reduction lines do not work.** "Answer directly without deliberating" did not stop thinking at `medium` and above. Lower effort instead.
- **Early stopping.** On long multistep tasks it sometimes ends a turn by listing what remains, offering to continue, or stopping at an ordinary obstacle, more often at `low` and `medium`. Anthropic publishes a "Finishing work" system-prompt block: be persistent, diagnose ordinary obstacles (errors, timeouts, locked files, failing tools) and work through them, leave deliberate blockers alone and report them, and keep confirmation for risky or destructive actions. With it, about half as many replayed sessions ended with continuable work, at about 30 percent more output tokens.
- **Approvals.** Reply with exactly what you approve ("Yes, run the migration on the staging database") rather than "continue". Approval rules must name the specific actions; a rule listing "sending messages to people outside this conversation" made the model hold back about half its routine requests to colleagues.
- **Code ownership.** When the prompt says nothing about ownership, the model adds to the existing structure even if that duplicates code. "You are the owner and long-term maintainer of this codebase, and its design is up to you." raised consolidation from under 10 percent to about 75 percent of runs, but also raised output tokens by 70 to 80 percent and produced unrequested changes. A scope-limiting rule ("No drive-by refactors") does not cancel the ownership sentence. Leave it out when the user owns the code.
- **Silent long turns.** It sometimes writes little user-facing text and may make its first tool call without saying what it will do. Use `display: "updates"`, a harness reminder, or a system-prompt line asking for an opening line, brief updates and a self-contained closing recap (about 20 percent more output tokens).
- **Subagents.** Delegation depends on the harness: rare with a minimal subagent tool, ready in products whose prompts invite delegation. At `xhigh` and `max` it used subagents to review its own work. Early testers had good results using it as planner and orchestrator for other models. If it over-delegates, first remove standing "delegate" instructions from system prompts, skills and agent files, then make the subagent tool description state what a subagent costs and when delegation is worth it (a longer cost-focused description roughly halved subagent count at `high`).
- **Caution that piles up.** It follows instructions closely, so old cautions in memory, notes and instruction files ("never retry") cause unnecessary approval requests, mostly in multi-agent setups. Remove outdated notes, list the routine steps that need no approval, narrow stopping conditions, and "Be explicit about exceptions": the model treats an instruction containing "never" as absolute, so write "ask for approval before deleting files" instead of "never delete files".
- **Instructions written for earlier models.** Reconsider standing delegation lines, token budgets shown to the model (removing a large budget lowered cost with equal results), harness code that edits earlier turns, "treat that answer as done" lines, instructions to think less, and hard style rules ("one instruction per sentence, in 20 words or fewer" makes prose choppy).
- **Reports.** Final reports are read by people who did not see the tool calls. Anthropic's "Communicating clearly" block asks for writing for "an intelligent but low-context reader", key points first, no invented terms, mostly ASD-STE100 Simplified Technical English, prose where ideas connect and bullets for separate items.
- **Refusals.** Categories `cyber`, `bio`, `frontier_llm`, `reasoning_extraction`, `general_harms`. Remove prompt, skill or tool-description text that asks for reasoning in the response.

Anthropic's migration order: set effort to `high` explicitly and also eval at `medium` and `xhigh`; read every system prompt, skill, agent file, memory file and note you carry over; run the longest agentic tasks and note early stops, unneeded approvals, silence, over-delegation and additive coding; then add one fix at a time and measure its effect and token cost.

## How Claude Code uses it

- **Never the default.** Select it with `/model fable` or `claude --model fable` (Fable 5.2 from v2.1.321). In Claude apps gateway sessions, `fable` resolves to Fable 5; use `/model claude-fable-5-2` there.
- **Default effort in Claude Code is `medium`** (the API default is `high`).
- **Usage credits:** Fable usage can bill to usage credits; the `/model` picker shows "Requires usage credits" on the Fable row when it does.
- **Explore subagent:** when the parent session runs Fable, the built-in Explore agent runs on the `opus` alias (with a Claude subscription, Console or LLM gateway) rather than on Fable. See [../claude-code/subagents.md](../claude-code/subagents.md).
- **Fast mode** on Fable 5.2 needs Claude Code v2.1.321 or later and must be turned on while using Fable 5.2.
- **Safety fallback:** biology-flagged requests re-run on Opus 5, cybersecurity-flagged requests on Opus 4.8.

## Recommended use inside a plugin

- Do not make Fable 5.2 the default for any plugin agent. It costs twice Opus 5.5 per token, may require usage credits, and is not available on Bedrock `bedrock-mantle`.
- Offer it as an opt-in for roles where measured quality on Opus 5.5 at `xhigh` falls short: a planner or architect for very large changes, deep research synthesis, or a final independent reviewer for high-risk work.
- If a plugin targets Fable 5.2, audit every skill and agent prompt for standing delegation lines, absolute "never" rules, visible-reasoning instructions and hard style limits before shipping.

## Related

- [README.md](./README.md), [choosing.md](./choosing.md), [opus-5-5.md](./opus-5-5.md)
- [../prompting/agentic-prompting.md](../prompting/agentic-prompting.md)

## Sources

- https://platform.claude.com/docs/en/models/fable-5-2/overview
- https://platform.claude.com/docs/en/models/fable-5-2/whats-new-fable-5-2
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2
- https://platform.claude.com/docs/en/build-with-claude/effort
- https://platform.claude.com/docs/en/build-with-claude/fast-mode
- https://platform.claude.com/docs/en/about-claude/models/choosing-a-model
- https://code.claude.com/docs/en/model-config
- https://code.claude.com/docs/en/fast-mode
- Announcement linked from the model page: https://www.anthropic.com/claude-fable-and-mythos-5-2 (not fetched; **unverified** content)
