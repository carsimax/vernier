# Claude models

## What it is

This page is the current Claude model lineup as of December 2026, with the numbers a plugin author needs: model IDs, context window, output limit, pricing, knowledge cutoff, thinking and effort behaviour, latency tier, platform availability, and the lifecycle status of older models. Every number on this page comes from the official models overview, model pages, pricing notes, fast mode page and deprecations page listed under Sources. Check those pages before you rely on a number, because Anthropic changes them with each release.

Per-model pages:

| Page | Model |
|---|---|
| [fable-5-2.md](./fable-5-2.md) | Claude Fable 5.2, the most capable model open to all customers |
| [opus-5-5.md](./opus-5-5.md) | Claude Opus 5.5, the recommended starting model and the Claude Code default |
| [sonnet-5-5.md](./sonnet-5-5.md) | Claude Sonnet 5.5, speed and intelligence balanced |
| [haiku-5-5.md](./haiku-5-5.md) | Claude Haiku 5.5, fastest and cheapest |
| [choosing.md](./choosing.md) | Which model and effort level to give each agent role |

Anthropic's own advice: "If you're unsure which model to use, start with Claude Opus 5.5 for most workloads. Use Claude Fable 5.2 for demanding reasoning and long-horizon agentic work, or when your evals on Claude Opus 5.5 at higher effort still fall short."

## Current lineup

All four current models accept text and image input, produce text output, and support multilingual use, vision and tool use.

| | Claude Fable 5.2 | Claude Opus 5.5 | Claude Sonnet 5.5 | Claude Haiku 5.5 |
|---|---|---|---|---|
| Positioning | Demanding reasoning and long-horizon agentic work | Long-running agentic coding and knowledge work | Best combination of speed and intelligence | High-volume, latency-sensitive tasks (classification, extraction, routing, subagents) |
| Claude API ID | `claude-fable-5-2` | `claude-opus-5-5` | `claude-sonnet-5-5` | `claude-haiku-5-5` |
| Released | November 9, 2026 | September 22, 2026 | September 28, 2026 | October 7, 2026 |
| Context window | 1M tokens | 1M tokens | 1M tokens | 1M tokens |
| Max output (sync Messages API) | 128K | 128K | 128K | 128K |
| Max output (Batch API, beta header `output-300k-2026-03-24`) | not listed | 300K | 300K | 300K |
| Input price (per MTok) | $8 | $4 | $2 | $0.10 (prompt up to 100K tokens), $0.50 (over 100K) |
| Output price (per MTok) | $40 | $20 | $10 | $0.50 (prompt up to 100K), $2.50 (over 100K) |
| 5-minute cache write | $10 | $5 | $2.50 | $0.125 / $0.625 |
| 1-hour cache write | $16 | $8 | $4 | $0.20 / $1 |
| Cache read | $0.20 (2.5% of input) | $0.20 (5% of input) | $0.10 (5% of input) | $0.01 / $0.05 |
| Batch API | 50% off | 50% off | 50% off | 50% off |
| Fast mode price (input / output per MTok) | $16 / $80 | $8 / $40 | not supported | not supported |
| Reliable knowledge cutoff | Jun 2026 | Jun 2026 | Jun 2026 | Jun 2026 |
| Training data cutoff | Jun 2026 | Jun 2026 | Jun 2026 | Jun 2026 |
| Thinking | Adaptive, always on | Adaptive, always on | Adaptive, on by default; lowest setting `between_tools` | Adaptive, on by default; `disabled` accepted at effort `high` or below |
| Effort levels | low, medium, high, xhigh, max | low, medium, high, xhigh, max | low, medium, high, xhigh, max | low, medium, high, xhigh, max |
| Default effort (Claude API) | `high` | `medium` | `high` | `medium` |
| Default effort (Claude Code) | `medium` | `medium` | `medium` | `medium` |
| Comparative latency | Moderate | Moderate | Fast | Fastest |
| Minimum cacheable prompt | not listed | 512 tokens | 512 tokens | 512 tokens |
| Retirement commitment | Not sooner than Nov 9, 2027 | Not sooner than Sep 22, 2027 | Not sooner than Sep 28, 2027 | Not sooner than Oct 7, 2027 |

Notes on the table:

- **Pricing** is the base Claude API price per million tokens. On the Anthropic API the 1M window has no premium above 200K tokens, except Haiku 5.5, which has the higher tier for prompts over 100K tokens. Fast mode is a flat multiplier across the full window. Cloud platforms set their own prices.
- **Tokens and words:** on the current tokenizer (introduced with Claude Opus 4.7), 1M tokens is about 555K words or 2.5M Unicode characters. Haiku 5.5 counts the same text as about 30 percent more tokens than Haiku 4.5.
- **Default effort differs between the API and Claude Code.** The Claude API default for Fable 5.2 and Sonnet 5.5 is `high`; Claude Code's model default is `medium` for Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5. See [Effort in Claude Code](#effort-in-claude-code).
- **Sampling parameters:** `temperature`, `top_p` and `top_k` were removed in API version `2026-10-21` and return a 400 error. Steer behaviour with prompting.
- **Assistant prefill** on the last assistant turn returns a 400 error on Claude 4.6 and later models. See [../prompting/techniques.md](../prompting/techniques.md#prefill-status).
- **Forced tool use** (`tool_choice` of type `any` or `tool`) returns a 400 error on Fable 5.2, Opus 5.5 and Sonnet 5.5. Haiku 5.5 still documents `tool_choice` as an option.

### Model IDs per platform

Every Claude model ID is a pinned snapshot, including the dateless IDs used since the 4.6 generation; the alias equals the ID.

| Platform | Fable 5.2 | Opus 5.5 | Sonnet 5.5 | Haiku 5.5 |
|---|---|---|---|---|
| Claude API | `claude-fable-5-2` | `claude-opus-5-5` | `claude-sonnet-5-5` | `claude-haiku-5-5` |
| Amazon Bedrock (`bedrock-mantle`) | not available | `anthropic.claude-opus-5-5` | `anthropic.claude-sonnet-5-5` | `anthropic.claude-haiku-5-5` |
| Amazon Bedrock (`bedrock-runtime`) | `global.anthropic.claude-fable-5-2` (also `us.`) | `global.anthropic.claude-opus-5-5` | `global.anthropic.claude-sonnet-5-5` | `global.anthropic.claude-haiku-5-5` |
| Claude Platform on AWS | `claude-fable-5-2` | `claude-opus-5-5` | `claude-sonnet-5-5` | `claude-haiku-5-5` |
| Claude Models on Google Cloud (Google managed, formerly Vertex AI) | `claude-fable-5-2` | `claude-opus-5-5` | `claude-sonnet-5-5` | `claude-haiku-5-5` |
| Claude Models on Google Cloud (Anthropic managed) | `claude-fable-5-2` | `claude-opus-5-5` | `claude-sonnet-5-5` | `claude-haiku-5-5` |
| Microsoft Foundry | `claude-fable-5-2` (Anthropic-hosted) | `claude-opus-5-5` | `claude-sonnet-5-5` | `claude-haiku-5-5` |

On Microsoft Foundry, fast mode uses separate model IDs ending in `-fast` (`claude-fable-5-2-fast`, `claude-opus-5-5-fast`).

### Restricted sibling: Claude Mythos 5.2

`claude-mythos-5-2` has the same capabilities, specifications and pricing as Fable 5.2, but only for organizations verified through Anthropic's verification programs (for example the Cyber Verification Program). A plugin for general distribution should not depend on it.

## Thinking and effort, in short

- **Adaptive thinking** lets the model decide when and how much to think. Manual extended thinking (`thinking.type: "enabled"` with `budget_tokens`) returns a 400 error on Claude 4.7 and later models.
- **Effort** (`output_config.effort` on the API) is the main control for thinking depth, number of tool calls, latency and cost. It affects all output tokens, not only thinking. Levels: `low`, `medium`, `high`, `xhigh`, `max`.
- Effort level names do not mean the same amount of thinking on different models. Anthropic repeatedly says to rerun an effort sweep on your own evals instead of carrying a setting over.
- Prompt lines such as "think less" or "answer directly" are unreliable. Lower the effort instead. On Fable 5.2 such a line does not stop thinking at `medium` and above.
- Thinking tokens count toward `max_tokens`. Anthropic recommends `max_tokens` of 128,000 for long agentic coding turns on Opus 5.5 and Sonnet 5.5.

Details: [../prompting/techniques.md](../prompting/techniques.md#thinking-adaptive-thinking-and-effort).

### Effort in Claude Code

Claude Code resolves effort in this order (first match wins): `CLAUDE_CODE_EFFORT_LEVEL`; the level picked in the session (`/effort`, `/model` picker); `--effort` at launch; saved settings (`modelSettings` per model or `effortLevel`); the model default, which is `medium` for Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5. Skill and subagent frontmatter can set `effort` for their own run. `ultrathink` in a prompt asks for deeper reasoning on that turn only. See [../claude-code/subagents.md](../claude-code/subagents.md#effort) and [../claude-code/skills.md](../claude-code/skills.md).

## Claude Code aliases and defaults

| Alias | Resolves to on the Anthropic API |
|---|---|
| `default` | The account-type default: Opus 5.5 for Pro, Max, Ultra, Team, Enterprise and API; Sonnet 5.5 on Microsoft Foundry |
| `opus` / `best` | Opus 5.5 |
| `sonnet` | Sonnet 5.5 |
| `haiku` | Haiku 5.5 |
| `fable` | Fable 5.2 (never a default; select explicitly) |
| `opusplan` | `opus` in plan mode, `sonnet` for execution |
| `sonnet[1m]`, `opus[1m]` | No effect on current models, which have a native 1M window |

On other providers the aliases resolve differently. For example, on Amazon Bedrock `sonnet` resolves to Sonnet 4.5 and `haiku` to Haiku 4.5; on Claude Platform on AWS `sonnet` resolves to Sonnet 4.6. Pin versions with `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_HAIKU_MODEL` and `ANTHROPIC_DEFAULT_FABLE_MODEL` before you roll out on a third-party provider. Minimum Claude Code versions: Opus 5.5 v2.1.280, Sonnet 5.5 v2.1.284, Haiku 5.5 v2.1.293, Fable 5.2 v2.1.321.

For a plugin, this means a subagent or skill that writes `model: sonnet` gets a different model depending on the user's provider. Use a full model ID only when the behaviour must be pinned, and accept that a full ID can be blocked by an `availableModels` allowlist. See [choosing.md](./choosing.md#aliases-or-full-ids-in-a-plugin).

### Safety classifiers and automatic fallback

Fable models, Opus 5.5 and Sonnet 5.5 run safety classifiers (cybersecurity, biology, reasoning extraction, and others). In Claude Code:

- Fable models and Opus 5.5: biology-flagged requests re-run on Opus 5; cybersecurity-flagged requests re-run on Opus 4.8.
- Sonnet 5.5: cybersecurity re-runs on Sonnet 5; biology ends in a refusal.
- Subagents fail rather than prompt when a model switch would need confirmation (`"switchModelsOnFlag": false`).

A prompt, skill or tool description that asks the model to write out its reasoning in the response can be declined with the `reasoning_extraction` category. Do not write such instructions in plugin artifacts.

## Legacy and deprecated models

Status on Anthropic-operated platforms (Claude API, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed), Microsoft Foundry). Bedrock and Google-managed Google Cloud set their own dates.

| Model | API ID | Status | Context / max output | Price in / out per MTok | Retirement |
|---|---|---|---|---|---|
| Claude Mythos 5.2 | `claude-mythos-5-2` | Active, limited access | 1M / 128K | $8 / $40 | Not sooner than Nov 9, 2027 |
| Claude Fable 5.1 | `claude-fable-5-1` | Active | 1M / 128K | $10 / $50 | Not sooner than Sep 1, 2027 |
| Claude Mythos 5.1 | `claude-mythos-5-1` | Active, limited access | 1M / 128K | $10 / $50 | Not sooner than Sep 1, 2027 |
| Claude Fable 5 | `claude-fable-5` | Active | 1M / 128K | $10 / $50 | Not sooner than Jun 9, 2027 |
| Claude Mythos 5 | `claude-mythos-5` | Active, limited access | 1M / 128K | $10 / $50 | Not sooner than Jun 9, 2027 |
| Claude Mythos Preview | `claude-mythos-preview` | Deprecated (Jun 9, 2026) | | | To be announced |
| Claude Opus 5 | `claude-opus-5` | Active | 1M / 128K | $5 / $25 | Not sooner than Jul 24, 2027 |
| Claude Opus 4.8 | `claude-opus-4-8` | Active | 1M / 128K | $5 / $25 | Not sooner than May 28, 2027 |
| Claude Opus 4.7 | `claude-opus-4-7` | Active | 1M / 128K | $5 / $25 | Not sooner than Apr 16, 2027 |
| Claude Opus 4.6 | `claude-opus-4-6` | Active | 1M / 128K | $5 / $25 | Not sooner than Feb 5, 2027 |
| Claude Opus 4.5 | `claude-opus-4-5-20251101` | Deprecated (Nov 23, 2026); replacement `claude-opus-5-5` | 200K / 64K | $5 / $25 | Jan 22, 2027 |
| Claude Opus 4.1 | `claude-opus-4-1-20250805` | Retired Aug 5, 2026 (still on Bedrock and Google-managed Google Cloud) | 200K / 32K | $15 / $75 | |
| Claude Opus 4 | `claude-opus-4-20250514` | Retired Jun 15, 2026 | 200K / 32K | $15 / $75 | |
| Claude Sonnet 5 | `claude-sonnet-5` | Active | 1M / 128K | $2 / $10 | Not sooner than Jun 30, 2027 |
| Claude Sonnet 4.6 | `claude-sonnet-4-6` | Active | 1M / 128K | $3 / $15 | Not sooner than Feb 17, 2027 |
| Claude Sonnet 4.5 | `claude-sonnet-4-5-20250929` | Retired Nov 30, 2026 (still deprecated-available on Bedrock `bedrock-runtime`); replacement `claude-sonnet-5-5` | 200K / 64K | $3 / $15 | |
| Claude Sonnet 4 | `claude-sonnet-4-20250514` | Retired Jun 15, 2026 | 200K / 64K | $3 / $15 | |
| Claude Haiku 4.5 | `claude-haiku-4-5-20251001` | Active | 200K / 64K | $1 / $5 | Not sooner than Oct 15, 2026 (date already passed; status still listed as Active) |
| Claude 3.x models | various | Retired | | | |

The Haiku 4.5 row is reproduced as published; the "not sooner than" date is earlier than today, so treat its future as **unverified**.

Practical consequence: on Bedrock, Claude Platform on AWS and several Google Cloud setups, the `haiku` alias still resolves to Haiku 4.5, which has a 200K window, uses `budget_tokens` thinking and does not support effort. A plugin agent with `model: haiku` behaves differently there.

## Related

- [choosing.md](./choosing.md): model and effort per agent role
- [../prompting/techniques.md](../prompting/techniques.md): prompting guidance that applies to all current models
- [../claude-code/subagents.md](../claude-code/subagents.md): subagent `model` and `effort` fields
- [../claude-code/skills.md](../claude-code/skills.md): skill `model` and `effort` fields
- [../claude-code/interactive-features.md](../claude-code/interactive-features.md): `/model`, `/effort`, `/fast`

## Sources

- https://platform.claude.com/docs/en/about-claude/models/overview (redirects to https://platform.claude.com/docs/en/models/overview)
- https://platform.claude.com/docs/en/models/fable-5-2/overview
- https://platform.claude.com/docs/en/models/opus-5-5/overview
- https://platform.claude.com/docs/en/models/sonnet-5-5/overview
- https://platform.claude.com/docs/en/models/haiku-5-5/overview
- https://platform.claude.com/docs/en/build-with-claude/effort
- https://platform.claude.com/docs/en/build-with-claude/fast-mode
- https://platform.claude.com/docs/en/about-claude/model-deprecations
- https://platform.claude.com/docs/en/about-claude/models/choosing-a-model
- https://code.claude.com/docs/en/model-config
- https://code.claude.com/docs/en/fast-mode
- https://code.claude.com/docs/en/best-practices
