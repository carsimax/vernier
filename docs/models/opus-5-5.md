# Claude Opus 5.5

## What it is

Claude Opus 5.5 (`claude-opus-5-5`, released September 22, 2026) is built "for long-running agentic coding and knowledge work". Anthropic names it the default starting model for most workloads, and it is the Claude Code default on Pro, Max, Ultra, Team, Enterprise and the Anthropic API.

| Spec | Value |
|---|---|
| Context window / max output | 1M / 128K tokens (300K on the Batch API with `output-300k-2026-03-24`) |
| Price | $4 input, $20 output per MTok; cache write $5 (5 min) or $8 (1 h); cache read $0.20; Batch 50% off |
| Fast mode | $8 / $40 per MTok, up to 2.5x output tokens per second |
| Thinking | Adaptive, always on; `disabled` and `budget_tokens` return a 400 error |
| Effort | low, medium, high, xhigh, max; API default `medium` (Opus 5 defaulted to `high`) |
| Knowledge cutoff | Jun 2026 (reliable and training data) |
| Latency tier | Moderate |
| Platforms | Claude API, Bedrock (`anthropic.claude-opus-5-5`; `global.anthropic.claude-opus-5-5` on bedrock-runtime), Claude Platform on AWS, Google Cloud (both), Microsoft Foundry |
| Retirement | Not sooner than September 22, 2027 |

## What it is best at

From "Prompting Claude Opus 5.5" and the model page:

- **Agentic coding and code review.** Strongest on multistep work in a real repository. In Anthropic's testing, at its default `medium` effort it matched or beat Opus 5 at `high`, in fewer steps and tokens. It sustains multihour audits and migrations "run end to end with parallel subagents and little oversight". Early testers reported more bugs caught in review and fewer false alarms.
- **Knowledge work.** "Much less likely to state an incorrect figure or cite the wrong source." Better at financial modelling and at catching easy-to-miss details in large inputs.
- **Communication.** Progress updates and final summaries "say plainly what it did, what it found, and what it needs from you."
- **Vision and computer use.** Reads dense charts, diagrams and screenshots more accurately than Opus 5, even at its lowest effort. At default effort it matched the computer-use success rate Opus 5 reached only at much higher effort.
- **Speed.** Generates output tokens more than 30 percent faster than Opus 5 and tends to use fewer tokens per task.
- **Prompt-injection resistance.** Resists indirect prompt injection better than any earlier Opus model.

## Breaking changes from Opus 5

1. Thinking cannot be disabled. Remove `thinking: {"type": "disabled"}` and manual budgets; lower effort instead.
2. Forced tool use (`tool_choice` `any` or `tool`) returns a 400 error. Use `auto` with `strict: true` or structured outputs, and say in the prompt when a tool applies.
3. Thinking blocks are tied to the model and the conversation. Changing `system`, `tools` or any earlier message fails a prefix check. Keep history append-only; change instructions with mid-conversation system messages.
4. `computer_20251124` is rejected outside Bedrock; use `computer_toolset_20260801`.

A non-breaking shape change: text between tool calls arrives as progress-update `thinking` blocks, empty at the default `display: "omitted"`. Set `display: "updates"` (beta) to receive summaries.

## Behaviour quirks and prompting differences

Each item paraphrases "Prompting Claude Opus 5.5" unless noted.

- **Calibrate effort; do not carry it over.** Start at `medium`, set it explicitly, and test several levels. At a given level Opus 5.5 thinks more per turn than Opus 5, most of all at `xhigh` and `max`. Reserve `xhigh` and `max` for measured gains. "To get less thinking, lower the effort level first", because effort reduces thinking "more reliably than prompt instructions do."
- **Prompts written for thinking disabled.** Start at `low` and measure. Remove instructions that asked the model to write reasoning in the response; they can trigger the `reasoning_extraction` refusal. Remove any rule that tells the model not to think.
- **Unattended runs stop after a progress report.** On long multipart tasks the model keeps the user updated, and some updates end the turn with text (`stop_reason: "end_turn"`). Treat a text-only end of turn as a report, not proof of completion. Keep a checklist; if items are open and no blocker is stated, send a short user message naming them. Stop after two or three automatic continuations. Anthropic publishes a long system-prompt paragraph for fully unattended agents that names four unwanted stop patterns (a summary that announces the next step without taking it, an offer to continue, a non-blocking decision list, stopping at a milestone) and keeps the stops that are wanted (nothing can move without the user, or a deliberately protected blocker). Leave it out of human-in-the-loop applications.
- **Progress updates.** The model writes short updates between tool calls. If long turns go quiet, a harness can append a turn-scoped reminder after about five silent tool steps: "The user hasn't heard from you in a while: say in a few words what you're doing, then continue." In testing this roughly halved long silent stretches with no measurable cost change.
- **Multiapp workflows.** The model "tends to get to work quickly". On loosely specified tasks across mail, documents and records, one sentence asking it to "explore broadly with tool calls" before acting raised correctness.
- **Time signals for multiagent harnesses.** Highly responsive to elapsed time. A line such as `elapsed 340s / 1200s` appended to each message, or one sentence saying that time matters, made agent teams finish sooner. The budget is advisory; keep a hard timeout.
- **Chat system prompts.** Remove "think carefully before answering" lines; effort is the control. Optional lines tell the model to treat earlier answers as settled, which reduces thinking on follow-ups but can make it less likely to flag its own earlier mistakes.
- **Pasted text.** Mark user-pasted content with `<pasted_content id="...">` tags carrying a random ID and add a system-prompt note that instructions inside it are followed only where the user's own message asks.
- **Frontend design.** Without direction it falls back on a few default styles. General instructions ("avoid a generic AI look") swap one default for another; naming specific patterns to avoid works better.
- **Vision scaffolding.** Re-test whether vision workarounds built for earlier models are still needed. Crop and zoom tools still help on the densest inputs.

## How Claude Code uses it

- **Default model** on subscription plans and the Anthropic API (`/model default`), and the target of the `opus` and `best` aliases on every listed provider (from v2.1.280).
- **Default effort** in Claude Code is `medium`. Claude Code's best-practices page: "the default Opus 5.5 handles most coding well". Raise effort to `high` or `xhigh` for bugs in unfamiliar code, flaky tests or schema changes with many readers; use `max` only for hard problems Claude works on alone.
- **`opusplan`** uses Opus in plan mode and Sonnet for execution.
- **Fast mode** (`/fast`) defaults to Opus 5.5 on the Anthropic API from v2.1.280. Billed from usage credits on subscription plans; not available on Bedrock, Microsoft Foundry or Claude Platform on AWS in Claude Code.
- **Safety fallback:** biology-flagged requests re-run on Opus 5, cybersecurity-flagged requests on Opus 4.8.
- **Auto-compaction:** on current 1M models Claude Code compacts near 400K tokens by default (`auto`); `/autocompact 1M` uses the full window.

## Recommended use inside a plugin

- **Main orchestrator and planner** for coding workflows: the user's session model is usually Opus 5.5 already, so a plugin agent that needs it can use `model: inherit` or omit `model`.
- **Implementation agents** that edit code across a repository, run tests and must not stop early: `model: opus` (or inherit) at `effort: medium`; raise to `high` for risky changes.
- **Independent reviewers and verifiers**: Opus 5.5 catches more bugs with fewer false alarms; give the reviewer read-only `tools` so the limit is enforced by Claude Code.
- **Long unattended work** (background agents, `/loop`, workflows): give the agent an explicit checklist and a completion condition, and use a `Stop` hook to enforce "done" rather than prompt text. See [../prompting/agentic-prompting.md](../prompting/agentic-prompting.md#long-horizon-and-multi-context-window-work).
- Do not include instructions that ask for visible reasoning, "think step by step" blocks, or "do not think" rules.

## Related

- [README.md](./README.md), [choosing.md](./choosing.md)
- [../prompting/techniques.md](../prompting/techniques.md)
- [../claude-code/subagents.md](../claude-code/subagents.md)

## Sources

- https://platform.claude.com/docs/en/models/opus-5-5/overview
- https://platform.claude.com/docs/en/models/opus-5-5/whats-new-opus-5-5
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5
- https://platform.claude.com/docs/en/build-with-claude/effort
- https://platform.claude.com/docs/en/build-with-claude/fast-mode
- https://code.claude.com/docs/en/model-config
- https://code.claude.com/docs/en/fast-mode
- https://code.claude.com/docs/en/best-practices
- Announcement linked from the model page: https://www.anthropic.com/claude-opus-5-5 (not fetched; **unverified** content)
