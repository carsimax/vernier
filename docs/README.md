# Claude Code Knowledge Base

Reference documentation for building this Claude Code plugin: everything a plugin can contain, and every Claude Code capability it can build on. Each page lists its official sources; claims that could not be confirmed against an official source are marked **unverified**.

## Project

| Page | Covers |
|---|---|
| [Roadmap](./roadmap.md) | Milestones M0–M7: ODD (phase 1), refinement against native features and 0.1.0 (M5), RDD (phase 2); Vernier's memory and code index dropped for native features |
| [Upstream: Gentle-AI](./upstream/gentle-ai.md) | What upstream is, ODD, RDD, Engram, CodeGraph, dependencies |
| [Upstream: gentle-shell](./upstream/gentle-shell.md) | The Pi-based agent workspace: runtime ODD enforcement, newer RDD semantics, UI |
| [Upstream: cds-skills](./upstream/cds-skills.md) | The author's earlier Claude Code plugin: agents, skills, deterministic hooks and evals to port (Vernier's plan wins on conflicts) |
| [Decision: agent models](./decisions/agent-models.md) | Model per agent, who chooses it (static default plus mod-enforced escalation), default-effort policy |
| [Decision: M0 layout and checks](./decisions/m0-plugin-layout.md) | Marketplace at the root, plugin in `plugins/vernier/`, minimum version, `scripts/check.sh`, test-kit limits |
| [Decision: M0 tool registration](./decisions/m0-tool-registration.md) | `mcp__vernier__<name>`, subagent reach, `agentId`, gating hooks run for user-tier mods |
| [Decision: M0 runtime limits](./decisions/m0-runtime-limits.md) | Hook time budget (10 s own CPU), `tool.run`, 4 MiB files, sizing rules for M2 and M3 |
| [Decision: M0 instruction delivery](./decisions/m0-instruction-delivery.md) | `SessionStart` core, system-prompt events closed to user mods, compaction, subagents, digest lock |
| [Decision: M0 degraded mode](./decisions/m0-degraded-mode.md) | Where mods do not run and what Vernier does there |
| [Decision: M1 risk_assess](./decisions/m1-risk-assess.md) | Port of the upstream risk classifier, parity harness, deliberate differences |
| [Decision: M1 admission](./decisions/m1-admission.md) | Writer and verifier admission at `agent.spawn`: surfaces, Spec and Risk grammars, context backstop, batch detection through `turn.step` |
| [Decision: M1 notices](./decisions/m1-notices.md) | Exploration budget, context backstop, commit slice, conflict-marker refusal, verification reminder and the `odd_phase` status line; `classic.*` hooks skipped for user-tier mods |
| [Decision: M1 skills](./decisions/m1-skills.md) | Skills `odd-tracking`, `test-first`, `verify-method`, `work-unit-commits`; agent preloading; Controlled Engineering option; their evals |
| [Decision: M1 exit run](./decisions/m1-exit.md) | Evidence for M1's exit: a lockout feature delivered under ODD on a sample repo, and the eval suite green |
| [Decision: M4 review spike](./decisions/m4-review-spike.md) | No Judgment Day: 52 reviews of seeded-bug fixtures (plain, `/code-review`, `odd-verifier`) each found every bug, so a second blind judge adds nothing |
| [Decision: M4 resume](./decisions/m4-resume.md) | No memory mirror of the feature document: resuming from the file scores 1.00 with and without Vernier, in a new session and after a stale compaction summary; two regression evals. Also the phase-1 exit run: a feature tracked and built across two sessions with a real compaction |
| [Decision: M4 PR skills](./decisions/m4-pr-skills.md) | No `branch-pr` or `chained-pr` skill: PR preparation from a template and the split of an oversized branch pass without Vernier; the evals found, and the core and settle reminder now avoid, a Risk line and reminder burying the PR text |
| [Decision: M4 skills](./decisions/m4-skills.md) | `issue-creation` and `comment-writer` built: without them, issue drafts checked the reporter's Code of Conduct box and review comments ignored the thread's language and ran long. `cognitive-doc-design` and `systemic-issue-triage` not built: their evals pass without Vernier |
| [Decision: M4 UI](./decisions/m4-ui.md) | No visual mod for now (the user's call): mods stay functional. Notes from a removed prototype: the validator's rules for repeated hooks, testing drawings with `$.ui.mount`, and why a Changes pane and `AgentRow` would duplicate Claude Code |
| [Decision: M5 memory](./decisions/m5-memory.md) | Native auto memory beats Vernier's memory: in real sessions it recalled every fact, while Vernier only searched when the prompt pointed at the past. Vernier's memory removed; the M2 records are superseded |
| [Decision: M5 explorer](./decisions/m5-explorer.md) | `odd-explorer` kept: it ties native `Explore` on 18 checked questions and costs about 40% less, because `Explore` inherits the parent's model; answering inline cost more than delegating |
| [Decision: M5 review](./decisions/m5-review.md) | `odd-verifier` removed: native `code-review` and plain sonnet found the same seeded defects at a fraction of the cost; high-risk changes now run `code-review` |
| [Decision: M5 writer](./decisions/m5-writer.md) | `odd-writer` removed: `general-purpose` subagents tied it on two parallel units, and every brief carried the memory rule |
| [Decision: M5 distribution](./decisions/m5-distribution.md) | Vernier leaves the plugin form: scripts install the core, agent, skills and Node hooks into `~/.claude` |
| [Decision: M3 search spike](./decisions/m3-search-spike.md) | No code index: 120 runs on 20 structural questions (Go and TypeScript, Haiku and Sonnet) show Grep, Glob and Read accurate for 2k to 8k tokens per question; a search guide adds nothing |
| [Decision: M3 inventory](./decisions/m3-inventory.md) | Superseded. Probe findings kept: in a worktree `$.session.repo().root` is the main tree, `info/exclude` is shared, `$.process.run` truncates at 4 MiB |
| [Decision: M2 Engram](./decisions/m2-engram.md) | No import from Engram: Vernier's memory is a separate system; no SQLite reader needed |
| [Decision: M2 share](./decisions/m2-share.md) | Sharing memory through git: `mem_export` and `mem_import`, one JSON file per project note in `.vernier/memory/`, imports ordered by each note's own time; the two-machine round-trip test |
| [Decision: M2 protocol](./decisions/m2-protocol.md) | Memory triggers in the core, details in the `memory-protocol` skill; recovery after compaction through `SessionStart`; four memory evals with and without the plugin |
| [Decision: M2 tools](./decisions/m2-tools.md) | The ten `mem_*` tools, their arguments and limits; project and session read from the runtime, not passed; no session start or end tools |
| [Decision: M2 search](./decisions/m2-search.md) | Memory search: Spanish and English tokenizer with accent and plural folding, BM25, one index segment per shard checked against live operations; 10k observations searched in about 60 ms |
| [Decision: M2 storage](./decisions/m2-storage.md) | Memory store under the plugin data folder: one file per write, compare-and-set compaction into shards, last-writer-wins fold, project key; spike results and crash tests |
| [Decision: M1 effectiveness evals](./decisions/m1-effectiveness-evals.md) | Eight cases ported from cds-skills and gentle-ai's organic testing guide; Δ against a no-plugin baseline, format versus behaviour; the reminder-on-proposal fix |
| [Decision: M1 commands and guard](./decisions/m1-commands-guard.md) | `/vernier:status` and `/vernier:resume` over the `odd_status` tool; the opt-in deny-only `tool.check` guard for destructive commands and secrets |

## Plugins

| Page | Covers |
|---|---|
| [Overview](./plugins/README.md) | What a plugin is, how the pieces fit |
| [Manifest](./plugins/manifest.md) | `.claude-plugin/plugin.json` full schema |
| [Structure](./plugins/structure.md) | Directory layout, default paths, `${CLAUDE_PLUGIN_ROOT}` |
| [Components](./plugins/components.md) | Commands, agents, skills, hooks, MCP/LSP servers, output styles, mods |
| [Marketplaces](./plugins/marketplaces.md) | `marketplace.json`, sources, team distribution |
| [Lifecycle](./plugins/lifecycle.md) | Install, enable, update, debug, test, publish |
| [Mods](./plugins/mods.md) | Extensions to Claude Code's own UI and behaviour |
| [Examples](./plugins/examples.md) | A complete sample plugin |

## Prompting

| Page | Covers |
|---|---|
| [Overview and checklist](./prompting/README.md) | The most important prompting rules on one page |
| [Techniques](./prompting/techniques.md) | Anthropic's prompt-engineering guidance |
| [Agentic prompting](./prompting/agentic-prompting.md) | Prompts for agents, skills, rules, hooks and tools; context engineering |
| [Evaluation](./prompting/evaluation.md) | Testing prompts, evals, LLM-as-judge |

## Models

| Page | Covers |
|---|---|
| [Lineup](./models/README.md) | Current Claude models compared |
| [Opus 5.5](./models/opus-5-5.md) · [Sonnet 5.5](./models/sonnet-5-5.md) · [Haiku 5.5](./models/haiku-5-5.md) · [Fable 5.2](./models/fable-5-2.md) | Per-model behaviour and prompting differences |
| [Choosing a model](./models/choosing.md) | Model per task and agent role |

## Claude Code capabilities

### Extension points
| Page | Covers |
|---|---|
| [Subagents](./claude-code/subagents.md) | Built-in and custom agents, frontmatter, invocation |
| [Hooks](./claude-code/hooks.md) | Every event, input/output JSON, exit codes |
| [Skills](./claude-code/skills.md) | `SKILL.md`, progressive disclosure, invocation |
| [Slash commands](./claude-code/slash-commands.md) | Built-in and custom commands |
| [MCP](./claude-code/mcp.md) | MCP servers, scopes, transports, auth |
| [Output styles](./claude-code/output-styles.md) | Built-in and custom styles |
| [Status line](./claude-code/statusline.md) | Status line script and its input |

### Configuration
| Page | Covers |
|---|---|
| [Memory and rules](./claude-code/memory-and-rules.md) | `CLAUDE.md` hierarchy, imports, `.claude/rules/` |
| [Settings](./claude-code/settings.md) | `settings.json` files, keys, environment variables |
| [Permissions](./claude-code/permissions.md) | Permission modes, rule syntax, sandboxing |
| [Keybindings](./claude-code/keybindings.md) | Shortcuts, vim mode, terminal setup |

### Usage and workflows
| Page | Covers |
|---|---|
| [CLI reference](./claude-code/cli-reference.md) | `claude` commands and flags |
| [Interactive features](./claude-code/interactive-features.md) | Plan mode, checkpoints, compaction, models, background tasks |
| [Worktrees and parallelism](./claude-code/worktrees-and-parallelism.md) | Worktrees, background agents, orchestration |
| [Scheduling](./claude-code/scheduling.md) | `/loop`, cron, scheduled cloud tasks |
| [Headless and SDK](./claude-code/headless-and-sdk.md) | `-p` mode, Claude Agent SDK |
| [Integrations](./claude-code/integrations.md) | IDEs, desktop, web, CI, cloud providers, monitoring |
