# Claude Sonnet 5.5

## What it is

Claude Sonnet 5.5 (`claude-sonnet-5-5`, released September 28, 2026) offers "the best combination of speed and intelligence". It is built "for everyday coding, agent, and enterprise workloads, such as code generation, data analysis, content creation, visual understanding, and agentic tool use." Anthropic adds: "For the hardest long-horizon work, an Opus model is the better choice."

| Spec | Value |
|---|---|
| Context window / max output | 1M / 128K tokens (300K on the Batch API with `output-300k-2026-03-24`) |
| Price | $2 input, $10 output per MTok; cache write $2.50 (5 min) or $4 (1 h); cache read $0.10; Batch 50% off |
| Fast mode | Not supported |
| Thinking | Adaptive, on by default; lowest setting `thinking: {"type": "between_tools"}` (no up-front thinking), accepted at effort `high` or below; `disabled` returns a 400 error |
| Effort | low, medium, high, xhigh, max; API default `high` (levels recalibrated versus Sonnet 5) |
| Knowledge cutoff | Jun 2026 |
| Latency tier | Fast |
| Platforms | Claude API, Bedrock (`anthropic.claude-sonnet-5-5`; `global.anthropic.claude-sonnet-5-5`), Claude Platform on AWS, Google Cloud (both), Microsoft Foundry |
| Retirement | Not sooner than September 28, 2027 |

Pricing equals Sonnet 5 except cache reads, which are half the Sonnet 5 rate. Same tokenizer as Sonnet 5.

## Breaking changes from Sonnet 5

1. `thinking: {"type": "disabled"}` is replaced by `between_tools`, which takes no other field and blocks mid-conversation effort changes.
2. Forced tool use returns a 400 error.
3. Thinking blocks are tied to the model and the conversation (prefix check; keep history append-only).
4. `computer_20251124` rejected outside Bedrock.
5. The advisor tool rejects Opus 4.8, Opus 4.7, Sonnet 5 and Haiku 5.5 as advisors for a Sonnet 5.5 executor.

Longer notes between tool calls come back as progress-update `thinking` blocks.

## Behaviour quirks and prompting differences

From "Prompting Claude Sonnet 5.5":

- **Effort.** Rerun the sweep. Start at `high` unless the workload is agentic or latency-sensitive. For agentic coding and multistep tool use, start at `medium` for well-specified tasks and move to `high` for harder ones. For chat, start at `medium` or `low`. Asking the model to think less "doesn't reliably reduce its thinking"; lower effort instead. Set `max_tokens` to 128,000 for agentic coding and stream.
- **Initiative and scope depend on effort.** At `low` and `medium` it sometimes checks in before a coding task is done. At higher effort, or on open-ended requests, it can do more than asked. It adds tests, docs and small supporting files that fit repository conventions at every effort level. Anthropic's prompt: "Keep working until everything the user asked for is done, and only stop to ask when you can't go on without the user or before a risky step. When the work the user asked for is done and checked, stop and report. Don't add features, tests, files, docs, or refactors that weren't asked for. If you think one would help, mention it at the end instead of doing it."
- **Thoroughness at `xhigh` and `max`.** It may start its own review rounds, sometimes with reviewer subagents. A line telling it to stop and report when checks pass, and not to launch reviewer subagents unless asked, cut session cost by about a third at `max` with no quality change.
- **Open-ended requests.** It may start building a deliverable when you wanted ideas. "When the user asks for ideas, options, or a plan, give them that and stop."
- **JSON for reasoning tasks.** With structured outputs it often answers without thinking at `low` and `medium`; add "Think the problem through before you answer." or use `xhigh`. Without structured outputs, parse the last JSON value in the text blocks and treat `stop_reason: "max_tokens"` as failure.
- **Tool use in chat.** It sometimes answers from training knowledge when a search would catch changes. Remove "minimize tool calls" language and tell it to search for specifics that may have changed.
- **Mid-turn user messages.** It can mistake user text placed after or inside a tool result for prompt injection. Never put user text inside `tool_result`; deliver it as a text block after the last `tool_result`; keep harness notices in a separate system message; avoid per-step token countdowns.
- **Verification.** At `low` it sometimes reports a change done without running a check. Anthropic publishes a paragraph requiring a real check (tests, type-checker, build or the changed command), installing declared dependencies with the project's own package manager, and naming any check it could not run.
- **Tolerant tool-call handling.** It occasionally calls a tool with wrong letter case (`bash` for `Bash`) or a slightly different parameter name. Accept unambiguous matches or return `is_error: true` naming the expected name.
- **Visual inputs.** Crop or zoom tools help more than raising effort on charts.

## How Claude Code uses it

- **`sonnet` alias** resolves to Sonnet 5.5 on the Anthropic API (from v2.1.284), Claude Models on Google Cloud (Anthropic managed), Google Cloud's Agent Platform and Microsoft Foundry. On Claude Platform on AWS `sonnet` is Sonnet 4.6, on Amazon Bedrock Sonnet 4.5, and on Mantle alone Sonnet 5.
- **Default model on Microsoft Foundry.**
- **`opusplan`** executes on `sonnet` after planning on `opus`.
- **Default effort in Claude Code is `medium`.**
- Claude Code's best-practices page: "Sonnet costs less on routine work."
- **Safety fallback:** cybersecurity-flagged requests re-run on Sonnet 5; biology-flagged requests end in a refusal.

## Recommended use inside a plugin

- **Default for most worker subagents** whose job is bounded and well specified: implementing one small unit, writing tests for a defined change, generating docs, applying a mechanical refactor. Use `model: sonnet` with `effort: medium`.
- **Interactive helpers** (commands that answer questions about the repository) where latency matters: `effort: low` or `medium`.
- Pair it with explicit scope text ("When the work the user asked for is done and checked, stop and report") so it neither stops early nor adds unrequested files.
- Remember the alias drift on Bedrock and Claude Platform on AWS: `model: sonnet` there is an older Sonnet without the same thinking behaviour.

## Related

- [README.md](./README.md), [choosing.md](./choosing.md)
- [../prompting/techniques.md](../prompting/techniques.md)

## Sources

- https://platform.claude.com/docs/en/models/sonnet-5-5/overview
- https://platform.claude.com/docs/en/models/sonnet-5-5/whats-new-sonnet-5-5
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5-5
- https://platform.claude.com/docs/en/build-with-claude/effort
- https://code.claude.com/docs/en/model-config
- https://code.claude.com/docs/en/best-practices
- Announcement linked from the model page: https://www.anthropic.com/claude-sonnet-5-5 (not fetched; **unverified** content)
