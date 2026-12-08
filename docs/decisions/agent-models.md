# Decision: model per agent, and who chooses it

Status: proposed (December 2026). Scope: every subagent Vernier ships, plus any model call a Vernier mod makes. The main session is out of scope: the user chooses its model.

## Question

For each Vernier agent, which model should it run on, and can the main session (the orchestrator) pick the model itself when it launches the agent? A hard constraint applies: every model runs **only at its default effort level**, which the user fixed at **`medium`** on 2026-12-07 (Claude Code's default for Opus 5.5, Sonnet 5.5, Haiku 5.5 and Fable 5.2).

## Summary of the decision

- **Hybrid.** Each agent file sets a static `model` alias in frontmatter. That alias is the default. The orchestrator may pass the Agent tool's `model` parameter only to escalate within a small allowed set per agent. Escalation is the only quality lever, because effort is fixed.
- **A mod enforces it.** An `agent.spawn` hook checks the requested model against the allowed set and records the model that actually resolved. A `tool.call` hook on the Agent tool removes any `effort` argument before the launch, so the agent's pinned `medium` applies.
- **Effort is pinned to `medium`.** Every Vernier agent declares `effort: medium` in frontmatter. Leaving effort unset would not guarantee `medium`: a subagent on the session's model inherits the user's `/effort`, and a skill's `effort` is passed down (section 2). Frontmatter beats both. Only the user's own `CLAUDE_CODE_EFFORT_LEVEL` (or an organization cap) can still change it, and Vernier accepts that. The orchestrator never passes `effort`; skills and commands never set it.
- **Aliases, not full IDs.** Frontmatter uses `haiku`, `sonnet` and `opus`, so it follows the user's provider pins. The mod treats a resolved model that is older than expected as a fallback case (see [Fallbacks](#fallback-rules)).

## 1. Mechanisms that choose a subagent's model

Rows are in the order Claude Code applies them, from the outermost constraint to the last default. "Dynamic per launch" means the value can differ from one Agent call to the next within one session.

| # | Mechanism | Who controls it | What it does | Dynamic per launch | Source |
|---|---|---|---|---|---|
| 0 | Managed `availableModels` / `deniedModels` (`deniedModels` and `availableModelsMatch` are read from managed settings only) | Organization | Filters every other choice. It covers "the `model` field in subagent frontmatter, the Agent tool's `model` parameter, ... `CLAUDE_CODE_SUBAGENT_MODEL`". When a model is blocked, the subagent runs on a fallback and does not fail: first the newest permitted version of the family, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. An interactive session shows a warning. | No | model-config "Restrict model selection"; sub-agents "When an allowlist blocks a subagent model" |
| 1 | `CLAUDE_CODE_SUBAGENT_MODEL` + `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` | User (env or settings `env`) | Runs every subagent, teammate and workflow agent on one model and overrides definitions and per-invocation values. Forks and `context: fork` skills with `model: inherit` keep the parent model. | No | env-vars; sub-agents "Run every subagent on one model" (KB: [subagents.md](../claude-code/subagents.md#choosing-a-model)) |
| 2 | Mod `agent.spawn` hook | Vernier (deterministic code) | Receives `subagentType`, `prompt`, `model` (the Agent tool's parameter as given, or undefined), `parentModel`, `background` and `fork`. It can call `next({ ...e, model })` with an alias or a full ID, or return `{ deny }`. The result of `next` carries the resolved `model`. The sub-agents page says a mod's `agent.spawn` hook "can override the per-invocation parameter". | **Yes**, and deterministic | sub-agents "Choose a model"; mods type declarations (`AgentSpawnInput`, `AgentSpawnResult`) |
| 3 | Agent tool `model` parameter | Orchestrator (the model, at launch) | Per-invocation choice. It accepts **aliases only**: not a full ID and not `inherit`. A resumed subagent keeps the alias. | **Yes**, but decided by the model, so not deterministic | sub-agents "Choose a model" |
| 4 | Frontmatter `model` | Vernier (agent file) | `sonnet`, `opus`, `haiku`, `fable`, a full ID, or `inherit`. A same-family alias resolves to the parent's version when the parent runs a model of that family. | No (static per agent) | sub-agents frontmatter table |
| 5 | `CLAUDE_CODE_SUBAGENT_MODEL` without `_FORCE` | User | Default for subagents that have no model from rows 2 to 4 | No | env-vars; model-config "Environment variables" |
| 6 | Parent's model | User (main session) or the spawning subagent | The final default | No | sub-agents "Choose a model" |

The resolution order in the sub-agents page is: per-invocation parameter, then definition `model`, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. Rows 0 to 2 act on top of that order.

Mechanisms that change **what an alias means**. These do not choose between agents:

| Mechanism | Effect | Source |
|---|---|---|
| `ANTHROPIC_DEFAULT_{OPUS,SONNET,HAIKU,FABLE}_MODEL` | Pins the model an alias resolves to. Anthropic recommends setting these before a third-party rollout. | model-config "Pin models for third-party deployments" |
| `modelOverrides` (settings) | Maps an Anthropic model ID to a provider ID, such as a Bedrock inference-profile ARN | model-config "Override model IDs per version" |
| Provider alias table | The same alias resolves to a different model on each provider (see [Alias drift](#3-alias-drift-across-providers)) | model-config "Model aliases" |

Mechanisms that look relevant but do not choose a subagent model:

| Mechanism | Why it does not choose the model | Source |
|---|---|---|
| Settings `model`, `ANTHROPIC_MODEL`, `--model` | They set the main session's model. A subagent reaches them only through row 6. The `agent` setting runs the *main thread* as a named agent. | settings reference; KB [settings.md](../claude-code/settings.md) |
| `userConfig` with `${user_config.KEY}` | Substitution happens in "Skill, command, and agent content: Anywhere in the Markdown body". Frontmatter is not listed, so `model: ${user_config.x}` cannot be relied on. A mod receives the values in `register(on, options)`, so `userConfig` can feed row 2. | plugins-reference "Where each variable resolves", "Reference a saved value"; KB [manifest.md](../plugins/manifest.md#userconfig) |
| Mod `turn.step` hook | Sends one model request to another model (`next({ ...e, model })`), including a subagent's request (`e.agentId`). It reroutes requests and does not choose the agent's model, and it would split one agent across models. Do not use it for routing. | mods "Follow a turn" |
| Plugin `PreToolUse` hook with `updatedInput` on the Agent tool | Could in principle rewrite the `model` parameter. Row 2 already does this with less indirection. **Unverified** for the Agent tool. | KB [hooks.md](../claude-code/hooks.md) |

**What can be decided per launch:** only rows 2 and 3. Row 3 is the orchestrator's own choice. Row 2 is Vernier's deterministic code, which can accept, rewrite or refuse that choice. The user can override everything with row 1, and the organization can constrain everything with row 0. Vernier must accept both.

## 2. Effort: how a subagent's level is decided

### Resolution when Vernier sets nothing

From the sub-agents page ("When a subagent has no `effort` field or parameter"), for a subagent that is not a fork, a forked skill or a teammate, the first match wins:

1. `CLAUDE_CODE_EFFORT_LEVEL`, if the user set it.
2. The `effort` of the subagent that spawned it, or a level set for the current turn only, **such as a skill's `effort`**.
3. `CLAUDE_CODE_SUBAGENT_EFFORT`, if the user set it.
4. Otherwise, **if the subagent runs on the main conversation's model**, the level the user picked in the session (`/effort`, `--effort`). On another model, "that level doesn't apply".

When none of these applies, the page sends the reader to the `effort` field and does not name the level that results. The main-session order in model-config ends with saved settings (`modelSettings` per model, `effortLevel`) and then the model's default. The most likely reading is that a subagent on a different model with nothing set falls through to its saved per-model setting or to Claude Code's model default. **Unverified**: neither page states this for subagents.

What would override the level. Vernier must avoid all three:

| Override | Where | Precedence |
|---|---|---|
| `effort:` in agent frontmatter | `agents/*.md` | Beats the session level. Loses to `CLAUDE_CODE_EFFORT_LEVEL`. |
| `effort` parameter on the Agent tool (v2.1.292+) | Orchestrator's launch call | Beats the frontmatter field. Loses to `CLAUDE_CODE_EFFORT_LEVEL`. |
| `effort:` in a skill's frontmatter | `skills/*/SKILL.md` | Applies to that turn **and is passed down to subagents spawned in it** (step 2 above). |

`$.model.complete` also accepts an `effort` option (mods API, "Send one prompt": "list the other options, such as `effort`"). Vernier does not pass it.

### Default effort in Claude Code compared with the API

These are two different defaults. Claude Code sends its own default with each request. The API applies its own default only when a request carries no effort.

| Model | Claude API default (no `output_config.effort`) | Claude Code default (what CC sends) | Same? |
|---|---|---|---|
| Opus 5.5 | `medium` | `medium` | Yes |
| Sonnet 5.5 | `high` | `medium` | **No** |
| Haiku 5.5 | `medium` | `medium` | Yes |
| Fable 5.2 | `high` | `medium` | **No** |
| Opus 4.7 | `high` | `xhigh` | No |
| Opus 5, Sonnet 5, Opus 4.8, Opus 4.6, Sonnet 4.6 (possible third-party fallbacks) | `high` | `high` | Yes |
| Haiku 4.5, Sonnet 4.5 (alias targets on some providers) | No effort support | Effort not sent ("Models that reject the effort parameter ... are still excluded") | n/a |

Sources: effort page ("Most Claude models default to high ...; Claude Opus 5.5 and Claude Haiku 5.5 default to medium", "Setting effort to the model's default ... produces exactly the same behavior as omitting the effort parameter"); model-config "Adjust effort level" item 5 ("Fable 5.2, Opus 5.5, Sonnet 5.5, and Haiku 5.5 default to `medium`, and Opus 4.7 defaults to `xhigh`. Other models in the effort levels table default to `high`"); env-vars `CLAUDE_CODE_ALWAYS_ENABLE_EFFORT`.

**Decision on the term (revised 2026-12-07).** For Vernier, "default effort" means **`medium`**, pinned in each agent's frontmatter. It equals Claude Code's default for the whole Claude 5 lineup, so the pin changes nothing on a clean setup and removes the inheritance cases below. The original analysis follows. It defined the term as *the level Claude Code resolves when Vernier contributes nothing*. Concretely, that is Claude Code's model default unless the user changed it. Vernier does not export `CLAUDE_CODE_EFFORT_LEVEL=auto`. That variable makes Claude Code send no level, so the API default applies (model-config "Send no effort level"). It is a global, user-owned switch, and for Sonnet 5.5 and Fable 5.2 it would silently raise the level to `high`. A user who wants API defaults can set it, and Vernier does not counteract it.

### What the user can still change (accepted, not fought)

`CLAUDE_CODE_EFFORT_LEVEL`, `CLAUDE_CODE_SUBAGENT_EFFORT`, `/effort` or `--effort` (these reach only subagents on the main conversation's model), `modelSettings` and `effortLevel` (**unverified** for subagents), and `maxEffortLevel` or an organization cap, which "still limits the level the skill or subagent runs at". Each one is the user's or the organization's own choice. Vernier's guarantee covers only what Vernier itself sets.

One practical consequence of leaving effort unset: if an agent resolves to the same model as the main session (for example `odd-verifier: opus` under an Opus 5.5 session), it would run at whatever `/effort` the user picked. **This is why the revised policy pins `effort: medium` in frontmatter**, which beats the session level and the level a skill passes down.

## 3. Alias drift across providers

Claude Code's alias table (model-config "Model aliases", "Version history"):

| Provider | `opus` | `sonnet` | `haiku` | `fable` |
|---|---|---|---|---|
| Anthropic API | Opus 5.5 | Sonnet 5.5 | Haiku 5.5 | Fable 5.2 |
| Claude Platform on AWS | Opus 5.5 | **Sonnet 4.6** | **Haiku 4.5** | Fable 5.2 (KB) |
| Claude Models on Google Cloud (Anthropic managed) | Opus 5.5 | Sonnet 5.5 | **Haiku 4.5** | (KB: available) |
| Amazon Bedrock | Opus 5.5 | **Sonnet 4.5** | **Haiku 4.5** | `bedrock-runtime` only |
| Bedrock Mantle alone | Opus 5.5 | **Sonnet 5** | **Haiku 4.5** | not available |
| Google Cloud's Agent Platform, Microsoft Foundry | Opus 5.5 | Sonnet 5.5 (v2.1.332+) | **Haiku 4.5** | Foundry: Anthropic-hosted |

What this means for Vernier:

- `opus` is the only alias that is stable on every provider (Opus 5.5 on current Claude Code).
- `haiku` means Haiku 4.5 everywhere except the Anthropic API. Haiku 4.5 has a 200K window, `budget_tokens` thinking and **no effort support**. An agent tuned on Haiku 5.5 behaves differently there.
- `sonnet` on Bedrock means Sonnet 4.5, which is retired on Anthropic-operated platforms since November 30, 2026 and only "deprecated-available" on `bedrock-runtime` (KB [models/README.md](../models/README.md#legacy-and-deprecated-models)).
- A full ID such as `claude-sonnet-5-5` pins the version, but it has three problems. The Agent tool `model` parameter cannot carry it. The documented provider mapping is stated for `--model` and the env vars, and is **unverified** for subagent frontmatter. It also overrides a user's `ANTHROPIC_DEFAULT_*` pin, which exists precisely so their organization controls the version.
- Anthropic's advice is aimed at the deployer: "Pin model versions before rolling out Claude Code on Amazon Bedrock, ..." with `ANTHROPIC_DEFAULT_*_MODEL`. Vernier therefore uses aliases and leaves pinning to the user. The mod checks the resolved ID (`AgentSpawnResult.model`) and handles a legacy result explicitly (see [Fallbacks](#fallback-rules)).

## 4. Cost, latency and quality per role (official figures only)

| Model | Input / output per MTok | Cache read | Latency class | Anthropic positioning |
|---|---|---|---|---|
| Fable 5.2 | $8 / $40 | $0.20 | Moderate | "Demanding reasoning and long-horizon agentic work" |
| Opus 5.5 | $4 / $20 | $0.20 | Moderate | "Complex agentic coding and enterprise work"; "Most workloads start with Claude Opus 5.5" |
| Sonnet 5.5 | $2 / $10 | $0.10 | Fast | "Speed and capability for everyday work: code generation, data analysis, ... agentic tool use" |
| Haiku 5.5 | $0.10 / $0.50 (prompt ≤100K); $0.50 / $2.50 (>100K) | $0.01 / $0.05 | Fastest | "High-volume, latency-sensitive work such as classification, routing, extraction, and subagent tasks" |

Other published facts that bear on the roles:

- Opus 5.5 at its default `medium` "matched or beat Opus 5 at `high`, in fewer steps and tokens". Early testers reported "more bugs caught in review and fewer false alarms". Output is more than 30 percent faster than Opus 5 (Opus 5.5 overview, KB [opus-5-5.md](../models/opus-5-5.md)).
- Sonnet 5.5 guidance for agentic coding: "start with `medium` for well-specified tasks and move to `high` for harder or longer ones" (effort page). Vernier cannot move to `high`, so the substitute is to move up a model.
- Haiku 5.5 at low effort in long agent prompts "is more likely to skip a search, stop early, or skip a check". `medium`, its default, is the recommended start "for most work, including agentic coding" (effort page).
- Claude Code: a subagent is "the same model (or a smaller one) on the same task. You get parallelism or a fresh pair of eyes out of it, but not a smarter answer" (best-practices, KB [choosing.md](../models/choosing.md#cost-and-latency-trade-offs)).
- Mod model calls bill to the user's plan, API key or cloud provider (mods API "Call a model").

No official per-role benchmark exists for exploration, review lenses or refutation. The role assignments below are this project's reasoning from the positioning above and need Vernier's own evals (roadmap M1 and M5).

## 5. Recommendation: static default plus bounded escalation

Three designs were considered:

- **Static per-agent frontmatter only.** Deterministic and portable. Because effort is frozen, it gives up the one remaining quality lever: a hard unit and a trivial unit run on the same model.
- **Orchestrator-decided per launch only (no frontmatter model).** When the orchestrator omits the parameter, the agent falls to `CLAUDE_CODE_SUBAGENT_MODEL` or the parent model, which is usually the most expensive. The choice is a model judgment and cannot be audited before the fact. The parameter takes aliases only.
- **Hybrid (chosen).** The frontmatter alias is the default whenever the orchestrator passes nothing. The orchestrator may escalate within an allowed set. A mod enforces the set and records the result.

### Orchestrator rule text

This block goes into the orchestrator section that Vernier injects (`prompt.section` or `SessionStart` context):

```text
## Subagent models

Launch Vernier agents without `model` and without `effort`; each agent's own
definition picks its model and pins effort to medium.

You may pass `model` only to escalate one launch, and only to a value in that
agent's allowed set:
- odd-explorer: sonnet, when the map needs synthesis across many files rather
  than collection.
- odd-writer, jd-fix-agent: opus, when the unit's Risk line names a high-risk
  item or the unit spans several modules with no existing pattern to follow.
- review-risk, review-resilience, review-readability, review-reliability,
  review validator: opus, when the review tier is high.
Never pass `effort`. Never pass `fable` unless the user asked for it in this
session. Never pass a model to a downgrade. If a launch is refused for its
model, relaunch it without `model`; do not argue with the refusal.
```

### Mod enforcement and audit (deterministic)

1. **Effort strip.** `on('tool.call', { tool: 'Agent' }, ...)`: if the input has `effort` and `subagentType` names a Vernier agent (`vernier:*`), call `next` with `effort` removed and `$.ui.log` one line. Removal is used instead of denial so the launch proceeds at the pinned `medium` without spending a retry turn. Option: apply it to every subagent type, not only Vernier's, if the user opts in through `userConfig`.
2. **Model gate.** `on('agent.spawn', ...)` for `subagentType` matching `vernier:*`:
   - `e.model` undefined: pass through (the frontmatter default applies).
   - `e.model` in the agent's allowed set: pass through.
   - `e.model` outside the set: return `{ deny: "<agent> allows models: <set>. Relaunch without model." }`.
   - `fable` is allowed only when `userConfig.allow_fable` is true.
3. **Resolved-model audit.** `const r = await next(e)`. `r.model` is the resolved ID. Append `{ agent, requested: e.model ?? null, resolved: r.model, parentModel: e.parentModel, ts }` to `$.store` (capped ring) and apply the [fallback rules](#fallback-rules). A `/vernier:models` command can print the log.
4. **Static lint (CI).** A test fails if any file under `agents/` lacks `effort: medium` or sets any other effort value, if any file under `skills/` or `commands/` has an `effort:` frontmatter key, or if a `model:` is set to a full ID or `inherit` (exception: none today). It also checks each agent's `model` against the table below.
5. **User and organization overrides win.** If `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` is set or an allowlist substitutes a model, the mod logs the difference between requested and resolved and does not fight it.

**Unverified for the gate:** whether an `agent.spawn` rewrite or deny takes effect when `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` is set, and whether `agent.spawn` fires with `e.model` undefined for a launch with no parameter (the type comment suggests it does).

### Per-agent table

Every agent below pins `effort: medium` in frontmatter (revised policy). The "Default effort it gets" column shows that `medium` is also each model's Claude Code default, so the pin matches the clean-setup behaviour. On Haiku 4.5, which rejects effort, Claude Code does not send it. "CC" means Claude Code. Escalation targets are the allowed set beyond the default.

| Agent | Default model | Allowed escalation | Why | Default effort it gets | Fallback when the model is missing or the alias resolves to an older model |
|---|---|---|---|---|---|
| Main session / orchestrator | User's choice (CC default Opus 5.5; Sonnet 5.5 on Foundry) | n/a | Not Vernier's to set | The user's session level (CC default `medium`) | n/a |
| `odd-explorer` | `haiku` | `sonnet` | Read-only collection with `path:line` evidence. Anthropic positions Haiku for "subagent tasks"; $0.10 / $0.50 keeps repeated maps cheap. The ~2k-token report is short. | Haiku 5.5: `medium` (CC = API) | If the resolved ID is Haiku 4.5 (any non-Anthropic-API provider), the mod rewrites to `sonnet` before launch, because Haiku 4.5 lacks effort and the 1M window. If `haiku` is blocked by an allowlist, Claude Code's own fallback applies. |
| `odd-writer` | `sonnet` | `opus` | Bounded unit inside allowed surfaces, test-first. Anthropic's Sonnet use case is "code generation ... agentic tool use". Escalate when Sonnet would need `high`, which Vernier cannot set. | Sonnet 5.5: CC `medium` (API would be `high`) | `sonnet` → Sonnet 4.6 / 5 / 4.5 by provider: accept 5 and 4.6 (CC default `high`). On Sonnet 4.5 (Bedrock) the mod logs a warning recommending `ANTHROPIC_DEFAULT_SONNET_MODEL`. It does not rewrite, because Sonnet 4.5 is still the user's provider-pinned family. |
| `odd-verifier` | `opus` | none | Runs only for a high-risk unit, after the change's own checks. Quality outweighs cost. Opus 5.5 reports fewer false alarms in review. Read-only tools. | Opus 5.5: `medium` (CC = API). Same model as an Opus session, so the user's `/effort` reaches it. | `opus` is Opus 5.5 on every listed provider. If an allowlist blocks it, accept Claude Code's fallback and record the resolved ID in the verification report. |

> **Revised 2026-12-08 ([M5.3](./m5-review.md)).** `odd-verifier` was removed: it found no more seeded defects than sonnet alone or the native `code-review` skill, at 4 to 9 times the cost. High-risk changes now run `code-review`.

| `jd-judge-a`, `jd-judge-b` | `opus` | none (`sonnet` only through `userConfig` "economy") | Blind adversarial review on explicit trigger, at most 2 rounds. Both judges on the same model keep the blind comparison symmetric. | Opus 5.5: `medium` | Same as `odd-verifier` |
| `jd-fix-agent` | `sonnet` | `opus` | Applies fixes that both judges confirmed. The work is specified by the findings. Escalate on high-risk items. | Sonnet 5.5: CC `medium` | Same as `odd-writer` |
| `review-risk`, `review-resilience`, `review-readability`, `review-reliability` | `sonnet` | `opus` (tier high) | No tools, frozen context, pure reasoning. Up to four run in parallel, so per-lens cost multiplies. Medium-tier slices stay on Sonnet, and a high tier escalates. | Sonnet 5.5: CC `medium` | Same as `odd-writer` |
| `review-refuter` | `opus` | none | Refutes severe inferential findings. A wrong refutation would let a real defect through, so this is the costliest error in RDD. It runs rarely and on a small context. | Opus 5.5: `medium` | Same as `odd-verifier` |
| RDD correction validator (read-only) | `sonnet` | `opus` (tier high) | Checks one bounded correction (≤ `min(200, ceil(lines/2))` lines) against one finding | Sonnet 5.5: CC `medium` | Same as `odd-writer` |
| Mod `$.model.complete` (optional) | `haiku` | none | See below | Haiku 5.5: `medium`. **Unverified** whether `$.model.complete` without `effort` sends CC's default or none; for Haiku 5.5 both give `medium`. | On Haiku 4.5, no effort. The call must tolerate `isAnswered: false` and fall back to the deterministic rule. |

Comparison with upstream:

| Role | gentle-ai Claude "balanced" (default) | gentle-ai "performance" | gentle-shell | Vernier |
|---|---|---|---|---|
| orchestrator | `opus` | `opus` | Profile entry `orchestrator` (model + thinking), switches the live session | User's choice; not set |
| ODD explorer / worker / verify | `sonnet` / `sonnet` / `sonnet` (fall to `default`, effort `default`) | same | Per profile; full-delegation docs: "give the worker roles lighter models and effort than the orchestrator" | `haiku` / `sonnet` / `opus`, effort never set |
| `jd-judge-a/b` | `sonnet` | `opus` | Per profile | `opus` |
| `jd-fix-agent` | `sonnet` | `opus` | Per profile | `sonnet` (+`opus`) |
| Effort | Passed as Agent `effort` unless `default` (inject.go:128-131: "Omit `effort` for `default`") | same | Per agent `thinking`, plus per-fallback-step effort | Never passed |

gentle-ai's code already treats `haiku` as "default effort only" (`ClaudeEffortsForModel`), which matches Haiku 4.5. gentle-shell adds per-agent fallback chains and per-repository pins. Vernier gets the equivalent of fallback from Claude Code's own allowlist and failover chain, and the mod handles the explicit Haiku 4.5 case.

### Fallback rules

Applied by the `agent.spawn` hook after `next`, using `r.model`:

1. **Resolved ID contains `haiku-4-5`** and the agent is `odd-explorer`: rerun the spawn as `next({ ...e, model: 'sonnet' })` *before* the agent starts. This requires the hook to inspect resolution first; if that is not possible, decide from `e.parentModel` and the provider env vars (`CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, `CLAUDE_CODE_USE_FOUNDRY`) via `$.env.get`.
   **Revised 2026-12-07 (M1.7b):** the hook cannot inspect resolution first. Per the type declarations, `agent.spawn` fires with "its model not yet resolved", and `next(e)` starts the agent and returns its `agentId`. The mod therefore decides before `next`: a set `ANTHROPIC_DEFAULT_HAIKU_MODEL` decides (`haiku-4` means legacy); otherwise any of the three provider variables means legacy. Implemented in `plugins/vernier/hooks/lib/models.js` (`haikuIsLegacy`).
2. **Resolved ID contains `sonnet-4-5`**: log once per session with `$.ui.toast`, naming `ANTHROPIC_DEFAULT_SONNET_MODEL`, and launch unchanged.
3. **Resolved ID differs from the requested family** (allowlist or `_FORCE`): log only.
4. **Model not on the user's plan**: subscription plans all default to Opus 5.5 (KB [models/README.md](../models/README.md#claude-code-aliases-and-defaults)), and Vernier never defaults to `fable`, so no default in the table depends on a plan tier. **Unverified**: whether any plan restricts `haiku` or `sonnet` for subagents.

### Mod-side model calls

A `$.model.complete` call makes sense only where a deterministic rule cannot decide and a wrong answer is cheap. Candidates found in the roadmap:

- **Risk-line parsing, review cadence, surfaces checks.** Deterministic. No model call is needed.
- **Classifying a free-text user request as change or read-only** (ODD step 1) before injecting writer rules. Possible, but the orchestrator model already does this in context. A second opinion would add latency to every prompt and spend the user's usage without visibility.

Decision: **no mod-side model call in M1.** If a later milestone adds one, it uses `model: 'haiku'`, `effort: 'medium'` (omitted when the alias resolves to Haiku 4.5, which rejects effort), a small `maxTokens` (for example 20 for a one-word label), and `prompt` arrays with `cache: true` on the static rules, as the mods API advises for other providers. Treat `!r.isAnswered` as the conservative outcome (for example "high risk"). Gate the feature behind a `userConfig` switch, because the call bills the user.

## 6. Effort policy (the guarantee)

Vernier guarantees that **every Vernier agent runs at `medium`** and that nothing else Vernier ships sets an effort level:

1. Every `agents/*.md` has `effort: medium`; no `skills/*/SKILL.md` or `commands/*.md` has an `effort:` key. Checked by the CI lint, which runs on every commit.
2. The orchestrator rule text says "Never pass `effort`". The `tool.call` hook removes an `effort` argument from Agent calls to `vernier:*` agents, so the frontmatter `medium` applies.
3. A `$.model.complete` call, if one is ever added, passes `effort: 'medium'` except on models that reject effort. Checked by the lint with a source grep in `mods/`.
4. Vernier does not set `CLAUDE_CODE_EFFORT_LEVEL`, `CLAUDE_CODE_SUBAGENT_EFFORT`, `effortLevel`, `modelSettings` or `maxEffortLevel`. The plugin writes no settings (roadmap principle 3).
5. `userConfig` exposes **no** effort option. This supersedes the "model and effort per role" wording in [roadmap.md](../roadmap.md) (phase-3 `userConfig` profiles) and the effort column of [choosing.md](../models/choosing.md#recommended-model-per-agent-role-in-this-plugin) for Vernier's own agents. Both pages should be updated to point here.

What to check by hand when testing: `/tasks` shows each running subagent's model and effort (KB [subagents.md](../claude-code/subagents.md#the-agents-command)). With no user overrides, every Vernier agent should show `medium` on the current Anthropic API lineup.

## Open questions

- **Resolved by pinning `medium`** (kept for the record): the effort a subagent gets when it runs on a model other than the session's and nothing sets one. It is probably the saved per-model level or Claude Code's model default; the docs only say the session level "doesn't apply".
- **Unverified:** whether `modelSettings.<model>.effortLevel` and `effortLevel` apply to subagents.
- **Unverified:** whether `$.model.complete` without `effort` sends Claude Code's default or no level (this matters only for non-Haiku models).
- **Resolved (2026-12-07):** an `agent.spawn` hook sees the resolved model only after `next(e)`, which has already started the agent. Fallback rule 1 decides from the environment instead.
- **Unverified:** how an `agent.spawn` rewrite interacts with `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` and with allowlist fallback.
- **Unverified:** whether a full model ID in plugin agent frontmatter is mapped to the provider's ID on Bedrock and Google Cloud the way `--model` is.
- **Unverified:** whether `${user_config.KEY}` is substituted in agent frontmatter. The docs list only the Markdown body, so this decision assumes it is not.
- **Unverified:** whether a plugin `PreToolUse` hook's `updatedInput` can rewrite the Agent tool's `model`.
- **Unverified (status quirk):** Haiku 4.5's retirement "not sooner than" date has passed while it is listed Active. It is the `haiku` target on every third-party provider.
- **Settled 2026-12-08 ([M5.2](./m5-explorer.md)):** `haiku` at `medium` holds up for `odd-explorer` on large repositories (0.989 on 18 structural questions over repositories of 373k and 541k lines).
- **Open, needs evals:** whether `sonnet` lenses at `medium` miss findings that `opus` would catch. Roadmap M1.2 and M6.3 (the review lenses; M5.3 before the 2026-12-08 renumbering) evals should compare both arms.

## Sources

Official:

- https://code.claude.com/docs/en/sub-agents: "Choose a model", "When a subagent has no `effort` field or parameter", "When an allowlist blocks a subagent model", plugin subagent restrictions
- https://code.claude.com/docs/en/model-config: "Adjust effort level", "Send no effort level", "Model aliases", "Pin models for third-party deployments", "Override model IDs per version", "Restrict model selection", "Version history"
- https://code.claude.com/docs/en/env-vars: `CLAUDE_CODE_EFFORT_LEVEL`, `CLAUDE_CODE_ALWAYS_ENABLE_EFFORT`, `ANTHROPIC_DEFAULT_HAIKU_MODEL`
- https://code.claude.com/docs/en/plugins-reference: "Reference a saved value", "Where each variable resolves"
- https://code.claude.com/docs/en/plugins/mods/events: "Follow a turn", middleware order
- https://code.claude.com/docs/en/plugins/mods/api: "Call a model", refused `$.agent.spawn`
- https://github.com/anthropics/claude-code/blob/main/mods/types/claude-code.d.ts: `AgentSpawnInput`, `AgentSpawnResult`, `AgentSpawnArgs`
- https://platform.claude.com/docs/en/build-with-claude/effort: API defaults, supported models, per-model recommendations
- https://platform.claude.com/docs/en/models/overview and per-model overview pages (prices, latency, positioning)
- https://platform.claude.com/docs/en/about-claude/models/choosing-a-model

Repository knowledge base: [models/README.md](../models/README.md), [models/choosing.md](../models/choosing.md), [models/opus-5-5.md](../models/opus-5-5.md), [models/sonnet-5-5.md](../models/sonnet-5-5.md), [models/haiku-5-5.md](../models/haiku-5-5.md), [models/fable-5-2.md](../models/fable-5-2.md), [claude-code/subagents.md](../claude-code/subagents.md), [claude-code/settings.md](../claude-code/settings.md), [plugins/mods.md](../plugins/mods.md), [plugins/manifest.md](../plugins/manifest.md).

Upstream:

- `reference/gentle-ai/internal/components/agentguidance/inject.go:128-131` (Claude ODD worker assignments injection)
- `reference/gentle-ai/internal/model/claude_model.go` (`ClaudeModelPresetBalanced`, `ClaudeModelPresetPerformance`, `ClaudeEffortsForModel`, `RenderClaudeODDAssignments`)
- `reference/gentle-shell/docs/readme-reference.md:1221-1414` (agent-model profiles, orchestrator workflow mode, model fallback chains, per-repository pins)
