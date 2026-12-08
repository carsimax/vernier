# Choosing a model and effort per task

## What it is

A decision guide for picking a model and an effort level for each agent, skill and command in this plugin. It combines Anthropic's "Choosing the right model" page, the per-model prompting guides, and Claude Code's model configuration and best-practices pages. The role table at the end is this project's recommendation, derived from those sources; it is not an Anthropic table.

## Anthropic's decision rules

1. **Establish criteria first**: capabilities, speed, cost, and effort. "Tuning effort is often a better lever than switching models."
2. **Pick a starting approach.**
   - *Efficiency-first*: start with Haiku 5.5, test, upgrade only for specific capability gaps. Best for prototypes, tight latency, cost-sensitive and high-volume straightforward tasks.
   - *Capability-first*: start with Opus 5.5, optimize the prompt, then lower effort or downgrade where evals hold. If evals at `xhigh` or `max` still fall short on demanding reasoning or long-horizon agentic work, move to Fable 5.2.
3. **Decide with evals**: "Having a good evaluation set is the most important step in the process." Compare accuracy, quality and edge cases on your own prompts and data, then weigh cost.
4. **Combine models**: pair a lower-cost model with a frontier model so most tokens bill at the lower rate. Two patterns: an executor that escalates hard decisions to an advisor, and an orchestrator that delegates bulk work to cheaper workers.

### Anthropic's selection matrix

| When you need | Start with | Example uses |
|---|---|---|
| Highest available capability | Fable 5.2 | Agent sessions that run for hours, multistep deep research, analysis carried to a finished document |
| Complex agentic coding and enterprise work | Opus 5.5 | Multihour autonomous coding, large refactors, systems engineering, vision-heavy work, computer use |
| Speed and capability for everyday work | Sonnet 5.5 | Code generation, data analysis, content creation, agentic tool use |
| Lowest latency and price | Haiku 5.5 | Real-time apps, high-volume processing, subagent tasks |

"Most workloads start with Claude Opus 5.5."

## Effort as the first lever

| Level | Use for (synthesized from the effort page and per-model guides) |
|---|---|
| `low` | Quick back-and-forth, well-specified tasks, high-volume work, "intelligent and fast subagents". Higher risk of skipped checks and early stops in long agent prompts. |
| `medium` | Default for Opus 5.5 and Haiku 5.5 on the API, and for all current models in Claude Code. Interactive coding, chat, everyday knowledge work, well-specified agentic coding. |
| `high` | Default for Fable 5.2 and Sonnet 5.5 on the API. Hard coding, research, agentic work, long unattended runs, strict instruction following. |
| `xhigh` | Long-running agentic and coding work where a gain has been measured. Uses many more tokens. |
| `max` | Ceiling tests, rare tasks where time and tokens do not matter; can overthink ordinary tasks. |

Claude Code's guidance for interactive sessions: raise to `high` or `xhigh` "when getting it right depends on cases that are quick to overlook" (unfamiliar code, flaky tests, schema changes); lower to `low` when you review every result anyway; save `max` for hard problems Claude works on alone; use `ultrathink` for a single hard turn.

## Cost and latency trade-offs

| Model | Input / output per MTok | Relative cost vs Sonnet 5.5 | Latency |
|---|---|---|---|
| Fable 5.2 | $8 / $40 | 4x | Moderate |
| Opus 5.5 | $4 / $20 | 2x | Moderate |
| Sonnet 5.5 | $2 / $10 | 1x | Fast |
| Haiku 5.5 | $0.10 / $0.50 (prompt up to 100K) | 0.05x | Fastest |

Other levers:

- **Fast mode** (Opus 5.5, Fable 5.2): same quality, up to 2.5x output speed, double the per-token price. In Claude Code it bills to usage credits on subscription plans. Turning it on mid-conversation re-reads the whole context uncached, so enable it at the start.
- **Prompt caching**: cache reads cost 2.5 to 10 percent of input price. Changing top-level effort between requests can invalidate the cache; per-message effort (beta) keeps it.
- **Batch API**: 50 percent off; not usable from Claude Code sessions.
- **Subagents cost tokens, not intelligence.** Claude Code: a subagent is "the same model (or a smaller one) on the same task. You get parallelism or a fresh pair of eyes out of it, but not a smarter answer." Anthropic's multi-agent research system used about 15 times the tokens of a chat. Delegate for parallelism, context isolation or an independent review, not for quality.
- **Tokens drive agent performance.** In the research system, token usage explained 80 percent of performance variance on BrowseComp, with tool-call count and model choice as the other factors.

## Recommended model per agent role in this plugin

> **Superseded for Vernier's agents** by [decisions/agent-models.md](../decisions/agent-models.md). That decision uses each model only at its Claude Code default effort, so the Effort column below is background only.

These defaults assume the Anthropic API; see the alias note below for other providers.

| Role | Model | Effort | Rationale |
|---|---|---|---|
| Orchestrator / main session | `inherit` (user's choice, Opus 5.5 by default) | session | Do not override the user's model for the main thread |
| Planner / architect for large changes | `opus` | `high` | Long-horizon reasoning; Fable 5.2 only as opt-in after measured shortfall |
| Implementer (multi-file, tests must pass) | `opus` or `inherit` | `medium` (raise to `high` for risky units) | Opus 5.5 at `medium` matched Opus 5 at `high` on repository tasks |
| Implementer (small, well-specified unit) | `sonnet` | `medium` | Half the price, fast; add scope and verification text |
| Explorer / codebase mapper | `haiku` or `sonnet` | `low`/`medium` | Read-only lookups; Haiku for collection, Sonnet when synthesis matters |
| Independent reviewer / verifier | `opus` | `high` | Catches more bugs with fewer false alarms; read-only tools |
| Test runner / log summarizer | `haiku` | `low` | Deterministic command plus summary |
| Router / classifier step | `haiku` | `low` | High volume, simple decision |
| Doc writer / report writer | `sonnet` | `medium` | Good prose at lower cost; ask for self-contained reports |
| Eval judge (`claude plugin eval`) | `--judge-model sonnet` | n/a | Small judges can misgrade formatting; see [../prompting/evaluation.md](../prompting/evaluation.md) |

### Aliases or full IDs in a plugin

- Family aliases (`opus`, `sonnet`, `haiku`, `fable`) follow the user's provider and Claude Code version. On Bedrock, `sonnet` is Sonnet 4.5 and `haiku` is Haiku 4.5; on Claude Platform on AWS, `sonnet` is Sonnet 4.6. A plugin prompt tuned for Sonnet 5.5 behaviour may run on an older model.
- A same-family alias in a subagent resolves to the parent's version when the parent is in that family. A full ID pins a version.
- `availableModels` allowlists apply to subagent and skill `model` frontmatter; a blocked model falls back (newest permitted version of the family, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent model). Skills ignore a blocked override.
- `CLAUDE_CODE_SUBAGENT_MODEL` sets the default for subagents without their own `model`; `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` overrides definitions too. A user can therefore override any plugin choice.
- Recommendation: use aliases for portability and `inherit` for agents that should track the user's choice; reserve full IDs for agents whose prompts depend on a specific model's documented behaviour, and document that dependency.

See [../claude-code/subagents.md](../claude-code/subagents.md#choosing-a-model) for the exact resolution order.

## Related

- [README.md](./README.md) and the per-model pages
- [../prompting/agentic-prompting.md](../prompting/agentic-prompting.md#subagent-delegation-briefs)
- [../prompting/evaluation.md](../prompting/evaluation.md)

## Sources

- https://platform.claude.com/docs/en/about-claude/models/choosing-a-model
- https://platform.claude.com/docs/en/models/overview
- https://platform.claude.com/docs/en/build-with-claude/effort
- https://platform.claude.com/docs/en/build-with-claude/fast-mode
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2
- https://code.claude.com/docs/en/model-config
- https://code.claude.com/docs/en/best-practices
- https://code.claude.com/docs/en/fast-mode
- https://www.anthropic.com/engineering/multi-agent-research-system
