# Agentic prompting

## What it is

How to write the prompts that make up a Claude Code plugin: subagent system prompts, skill descriptions and bodies, CLAUDE.md and rules files, hook-injected context, tool and MCP descriptions, and delegation briefs. It also covers context engineering and long-horizon work. Sources are Anthropic's engineering posts ("Building effective agents", "Effective context engineering for AI agents", "Writing effective tools for agents", "Equipping agents for the real world with Agent Skills", "How we built our multi-agent research system", "Effective harnesses for long-running agents"), the skill authoring guide, the Claude Code best-practices page, and the per-model prompting guides. General prompt techniques are in [techniques.md](./techniques.md).

## Core ideas

### Context engineering

"Effective context engineering for AI agents" (September 29, 2025) frames the work as deciding "what configuration of context is most likely to generate our model's desired behavior?" Context means every token the model sees: system prompt, tools, external data, message history.

- **Context is an attention budget.** "Context rot": recall accuracy declines as the window fills. Aim for "the smallest possible set of high-signal tokens" that makes the desired outcome likely.
- **The right altitude.** A system prompt fails in two directions. Too rigid: "hardcoding complex, brittle logic in their prompts". Too vague: "vague, high-level guidance that fails to give the LLM concrete signals" or that assumes shared context. Aim between.
- **Start minimal, then add.** Begin with a minimal prompt on the best model and add instructions and examples for observed failures. "Minimal does not mean short."
- **Just-in-time context.** Agents can hold lightweight references (paths, queries) and load data when needed. Claude Code is the cited hybrid: CLAUDE.md loads up front, glob and grep retrieve the rest. "Do the simplest thing that works."
- **Examples over rule lists.** Curate a small set of "diverse, canonical examples" instead of stuffing in edge-case rules.

Claude Code's best-practices page applies this to every artifact: "Only write down what Claude can't find by reading the repo, or what it would otherwise spend time rediscovering every session." Its test: "Could it find this by reading the code? Would it actually go and look? If both are yes, leave it out."

### Workflows and agents

"Building effective agents" (December 19, 2024) separates workflows ("LLMs and tools are orchestrated through predefined code paths") from agents, in which the LLM directs its own process and tool use; agents "are typically just LLMs using tools based on environmental feedback in a loop." Patterns: augmented LLM, prompt chaining, routing, parallelization (sectioning or voting), orchestrator-workers, evaluator-optimizer, and autonomous agents. Principles: keep the design simple, make planning steps visible, and craft the agent-computer interface (ACI) carefully. "Finding the simplest solution possible, and only increasing complexity when needed." The post now notes that much of its tooling guidance has changed and points to the Managed Agents docs.

### Deterministic versus prompt instructions

Claude Code's best-practices page divides every instruction into two kinds:

| | Non-deterministic (Claude decides) | Deterministic (Claude Code enforces) |
|---|---|---|
| What to do | Prompt, CLAUDE.md, skills Claude picks up | Hooks; skills only the user can start |
| What it can touch | Auto mode classifier | Deny rules, sandbox, managed settings |
| When it is done | Request for evidence, `/goal` | Tests, typecheck, `Stop` hook, CI |
| How much it spends | Effort, Claude's pace | `--max-turns`, `--max-budget-usd`, spend limits |

"If you keep adding emphasis to a `CLAUDE.md` line and Claude still misses it, that's a sign the line belongs in a hook. The reverse holds too: if you have hooks for things that are only preferences, delete them and let Claude decide." For a plugin: put judgment in prompts, put invariants in hooks and permission rules.

## Writing style for instruction files

### Anti-patterns Anthropic describes

| Anti-pattern | What Anthropic says | Do instead |
|---|---|---|
| ALL CAPS, IMPORTANT, CRITICAL, YOU MUST | "Older models sometimes needed the emphasis. Current ones follow a plainly worded line, and piling on emphasis mostly makes Claude over-apply the rule." (Claude Code best practices.) "Where you might have said 'CRITICAL: You MUST use this tool when...,' you can use more normal prompting such as 'Use this tool when...'" (best practices). | Plain sentence plus the reason; a hook or deny rule if it cannot bend; a shorter file if the line is getting lost |
| Absolute "never" rules | Fable 5.2 "treats an instruction that contains 'never' as absolute." | State scope and exceptions: "ask for approval before deleting files" instead of "never delete files" |
| Contradictory rules | Claude may "pick either side arbitrarily" (memory docs); `/doctor prompt-audit` flags contradictions | Remove one side; keep one source of truth per rule |
| Accumulated caution | Old notes like "never retry" keep being followed and cause unnecessary approval requests | Delete cautions whose reason no longer holds; rewrite absolute rules with scope and reason |
| Anti-laziness and "keep going" lines | "Current models usually carry on through an agreed task without being told, and lines like that are more likely to cause over-work than fix a stall." | Give a check to pass; enforce with `/goal` or a `Stop` hook |
| "think hard", "be thorough" | "Ordinary prompt text that nudges Claude within its effort setting rather than keywords that raise it." | Set `effort` in frontmatter |
| Instructions to write reasoning in the response | Can be declined with the `reasoning_extraction` refusal category on current models | Ask for a short explanation or summary of actions; read summarized thinking |
| Vague approval rules | A rule listing "sending messages to people outside this conversation" made Fable 5.2 hold back half its routine requests | Name the specific actions needing approval and the routine steps that need none |
| Hard style limits | "One instruction per sentence, in 20 words or fewer" made Fable 5.2's prose choppy | Describe the reader and the goal |
| Architecture descriptions in CLAUDE.md | "Claude reads the repo itself. Only write down what isn't in there." | Commands, misleading spots, decisions not in the repo |
| Negative-only format rules | "Tell Claude what to do instead of what not to do" | Describe the desired output |
| Time-sensitive statements | "If you're doing this before August 2025, use the old API." (skill guide's bad example) | A current method plus an "old patterns" section |
| Inconsistent terminology | Mixing "field", "box", "element" confuses parsing | One term per concept throughout |

### CLAUDE.md and rules files

From Claude Code's best practices and memory docs (see [../claude-code/memory-and-rules.md](../claude-code/memory-and-rules.md)):

- "Every line in it takes a little of Claude's attention on every task, whether it's relevant or not." Keep each file under 200 lines.
- Include: exact test, typecheck and lint commands (and how to run one test); places where the code is misleading; decisions not in the repo; anything corrected twice.
- Be concrete and verifiable ("Use 2-space indentation", "Run `npm test` before committing").
- A command line in CLAUDE.md lets Claude check its own work; enforcing the check is a `Stop` hook's job. "A line like `Always typecheck before you finish` in this file works most of the time, not every time."
- Put area-specific rules in `.claude/rules/` with a `paths:` filter so they load only where relevant.
- Put procedures in skills, which cost only their description until used.
- Use `/doctor` and `/doctor prompt-audit` to find cuts, stale references and contradictions.

### Language and register

- Write in plain, direct sentences addressed to Claude ("Run the tests after every edit"), stating the reason where it is not obvious.
- Word guidance that must persist across a task so it applies to the whole task. Claude Code's skills troubleshooting: "Run the tests after every edit" rather than "Run the tests", because the skill file is not re-read on later turns.
- Put the most important instructions near the top of a skill: after compaction Claude Code "can keep only the start of an invoked skill".

## Subagent system prompts

A Claude Code subagent's Markdown body is its system prompt; it does not receive the parent's conversation, files already read, or previously invoked skills. See [../claude-code/subagents.md](../claude-code/subagents.md).

- **Description field** decides when Claude delegates. Write what the agent does and when to use it, like a skill description. Example from Claude Code's best practices: "Reviews changed files against the spec they were built from. Use after implementing a feature, before opening the PR."
- **Role and stance** in one or two sentences. The same example: "You're reviewing code you didn't write."
- **Task, scope and output**: what to compare against, what to report ("report only the gaps that affect correctness. Skip style."), and in what shape.
- **Enforce limits in frontmatter, not prose.** `tools: Read, Grep, Glob` makes a reviewer that cannot edit, "and that limit is enforced by Claude Code rather than requested in a prompt."
- **Choose `model` and `effort` deliberately.** See [../models/choosing.md](../models/choosing.md).
- **Ask for short results.** "Ask for short summaries back, so twenty results don't fill your context anyway." The context-engineering post cites condensed returns of about 1,000 to 2,000 tokens.
- **State completion and stop conditions** for long agents (see [Long-horizon work](#long-horizon-and-multi-context-window-work)).
- **Restate essential rules** the subagent cannot see (for example "ignore `vendor/`").

## Subagent delegation briefs

The prompt an orchestrator writes when it starts a subagent is a prompt like any other.

From the multi-agent research system (June 13, 2025):

- "Teach the orchestrator how to delegate." Vague briefs caused duplicated work and gaps. Each subagent needs "clear objectives, output formats, and task boundaries", plus guidance on tools and sources.
- "Scale effort to query complexity": explicit rules for how many subagents and tool calls a task deserves curb over-investment in simple work.
- "Start wide, then narrow down": broad queries first, then focus.
- Run subagents and tools in parallel where work is independent; this cut research time by up to 90 percent on complex queries.
- Multi-agent systems "use about 15× more tokens than chats"; reserve them for high-value tasks.

From the model guides:

- Fable 5.2: a subagent tool description should "state what a subagent adds to the cost of a session, say when delegation is worth it and when it isn't, and tell the model how to brief a subagent that it starts." Remove standing "delegate" lines from system prompts, skills and agent files if the model over-delegates.
- Best practices sample for over-delegation: "Use subagents when tasks can run in parallel, require isolated context, or involve independent workstreams that don't need to share state. For simple tasks, sequential operations, single-file edits, or tasks where you need to maintain context across steps, work directly rather than delegating."
- Claude Code: delegate for parallelism, keeping noisy output out of the main thread, independent review, or a reduced tool set, not "for a better answer".
- Sonnet 5.5 at `xhigh`/`max` and Fable 5.2 at high effort may launch reviewer subagents on their own; say so explicitly if you do not want that.

A useful brief contains: the goal and why it matters; what is already known or ruled out; files and docs to read; the exact scope and what is out of scope; commands to verify; the expected output format and length; and the stop condition.

## Skill descriptions that trigger correctly

The description is the only part of a skill Claude sees before deciding to load it. "Claude uses it to choose the right Skill from potentially 100+ available Skills." See [../claude-code/skills.md](../claude-code/skills.md).

- **Say what it does and when to use it.** "Extract text and tables from PDF files, fill forms, merge documents. Use when working with PDF files or when the user mentions PDFs, forms, or document extraction."
- **Third person.** "Always write in third person. The description is injected into the system prompt, and inconsistent point-of-view can cause discovery problems." Good: "Processes Excel files and generates reports". Avoid "I can help you..." and "You can use this to...".
- **Include the words users actually say**: file types, tool names, task verbs. Avoid "Helps with documents", "Processes data".
- **Key use case first.** In Claude Code, `description` plus `when_to_use` is truncated at 1,536 characters per skill, and the whole listing has a budget of about 1 percent of the context window; when it overflows, the least-invoked skills lose their descriptions first. The platform limit for `description` is 1,024 characters.
- **Name**: lowercase letters, numbers and hyphens, at most 64 characters, no "anthropic" or "claude"; gerund form (`processing-pdfs`) is suggested; avoid `helper`, `utils`, `tools`.
- **Too often or too rarely?** Rarely: add natural keywords. Too often: make the description more specific, or set `disable-model-invocation: true` for user-only skills (recommended for side-effecting workflows like releases).
- **Measure it.** skill-creator's description tuning generates should-trigger and should-not-trigger prompts and measures the hit rate; for plugin skills, a `claude plugin eval` case with a `tool_used: Skill` grader measures triggering. See [evaluation.md](./evaluation.md).

### Skill bodies

From the skill authoring guide:

- **Concise is key.** "The context window is a public good." "Default assumption: Claude is already very smart." Ask of each paragraph: "Does this paragraph justify its token cost?"
- **Set degrees of freedom by fragility.** High freedom (text heuristics) when many approaches are valid; medium (pseudocode, parameterized scripts) when a pattern is preferred; low (an exact command, "Do not modify the command") for fragile, sequence-critical operations. The image: a narrow bridge with cliffs needs guardrails; an open field needs only a direction.
- **Progressive disclosure.** Keep the `SKILL.md` body under 500 lines; move detail into files linked directly from `SKILL.md`, one level deep ("Claude might partially read files when they're referenced from other referenced files"). Give reference files over 100 lines a table of contents.
- **Workflows with checklists** that Claude copies and ticks off, and **feedback loops** (run validator, fix, repeat; "Only proceed when validation passes").
- **Scripts for deterministic work**, with explicit error handling ("Solve, don't defer") and documented constants. Say whether Claude should run a script or read it.
- **Provide a default, not a menu**: "Use pdfplumber for text extraction ... For scanned PDFs requiring OCR, use pdf2image with pytesseract instead."
- **Fully qualified MCP tool names** (`ServerName:tool_name`) in skills.
- **Test with every model you plan to use**: "What works perfectly for Opus might need more detail for Haiku."
- **Build evaluations first** and develop with two Claude instances: one ("Claude A") helps write and refine the skill, a fresh one ("Claude B") uses it on real tasks, and you carry observations back.
- **Security**: skills carry instructions and code; install only from trusted sources and audit others.

## Tool and MCP descriptions

From "Writing effective tools for agents" (September 11, 2025) and the ACI appendix of "Building effective agents":

- **Fewer, better tools.** "More tools don't always lead to better outcomes." Consolidate multi-step operations into one tool for high-impact workflows. A bloated, overlapping tool set fails because "if a human couldn't clearly choose the right tool, the agent likely can't either."
- **Namespace** related tools under common prefixes.
- **Return high-signal context**: human-readable fields over opaque IDs; pagination, filtering and truncation with sensible defaults; a `concise` versus `detailed` response option.
- **Errors that teach**: error messages should steer the agent toward a correct call.
- **Prompt-engineer descriptions** as you would a docstring for a new teammate: purpose, examples, edge cases, boundaries with similar tools, unambiguous parameter names (`user_id`, not `user`). "Even small refinements to tool descriptions can yield dramatic improvements."
- **Poka-yoke the arguments**: "Change the arguments so that it is harder to make mistakes." Anthropic's SWE-bench agent made errors with relative paths and none after the tool required absolute paths.
- **Choose easy formats**: avoid formats that require counting lines in advance or escaping code inside JSON.
- **Evaluate and iterate**: realistic multi-step tasks with verifiable outcomes, read transcripts, let Claude refactor the tools, validate on held-out tasks.
- **Harness tolerance**: Sonnet 5.5 occasionally miscases a tool name; accept unambiguous matches or return `is_error: true` naming the correct tool.
- **Say when a tool applies.** Forced `tool_choice` is unavailable on current models, so the description and system prompt must make the trigger clear. Avoid "CRITICAL: always use this tool"; it causes over-triggering.

## Hook-injected context

Hooks can add text to Claude's context through `additionalContext` (or plain stdout for some events), wrapped in a system reminder where the hook fired. See [../claude-code/hooks.md](../claude-code/hooks.md#adding-context-for-claude).

- **Write facts, not commands.** The hooks reference: write factual statements ("This repo uses `bun test`"), "not imperative pseudo-system commands, which can trigger prompt-injection defenses."
- **Keep it short and stable.** Injected text is re-sent with every later request. On current models, changing earlier context invalidates thinking blocks, so append rather than rewrite.
- **Do not flood the tool-result position.** Sonnet 5.5 and Haiku 5.5 can treat text that appears right after tool results as possible injection, especially when it arrives on every step (for example a per-step token countdown). Occasional one-turn reminders are fine; constant per-step notices are not.
- **Enforcement goes in the hook's decision, not its text.** A `PreToolUse` deny or a `Stop` hook block enforces; context only informs.
- Remember `SessionStart` re-runs on resume, clear and compact, so state reloaded there should be current.

## Long-horizon and multi-context-window work

From the best-practices "Agentic systems" section, the context-engineering post, and "Effective harnesses for long-running agents" (November 26, 2025):

- **Tell the agent about compaction** so it does not wrap up early: "Your context window will be automatically compacted as it approaches its limit, allowing you to continue working indefinitely from where you left off. Therefore, do not stop tasks early due to token budget concerns."
- **Different first window.** Use the first session to set up a framework (tests, setup scripts, feature list); later sessions iterate on it. The harness post's initializer agent writes a JSON feature list (over 200 features, all failing), a progress file, a git repository and an `init.sh`; coding agents then pick one feature per session.
- **Structured state** in JSON (test status, feature list); free-form progress notes in text; git as log and checkpoint. "It is unacceptable to remove or edit tests because this could lead to missing or buggy functionality." JSON was less prone to unwanted overwrites than Markdown.
- **Fresh start versus compaction.** Current models are "extremely effective at discovering state from the local filesystem". Be prescriptive about how a new window starts: "Review progress.txt, tests.json, and the git logs."
- **Verification tools.** Agents marked features done after unit tests or `curl`; end-to-end browser testing "as a human user would" improved results.
- **Three techniques** (context-engineering post): compaction (tune for recall first, clear old tool results), structured note-taking (to-do lists, NOTES.md, memory tool), and sub-agent architectures returning condensed summaries.
- **Early stops on current models.** Opus 5.5 may end a turn with a progress report; Fable 5.2 may list what remains or offer to continue; Sonnet 5.5 and Haiku 5.5 may check in at low effort. Keep a checklist the model updates, state the completion condition, and continue only two or three times automatically. Anthropic's model-specific stop-prevention paragraphs keep "confirmation on risky or destructive actions". See [../models/opus-5-5.md](../models/opus-5-5.md) and [../models/fable-5-2.md](../models/fable-5-2.md).
- **Time and budget signals.** Opus 5.5 responds to elapsed-time lines (`elapsed 340s / 1200s`); Fable 5.2 spends in proportion to a token budget shown in the prompt, and removing a large one lowered cost. Test both.
- **Progress updates for humans.** Ask for an opening line, brief updates and a closing recap that "stands on its own" where a person is watching; skip this for unattended work.

## Agent behaviour defaults worth stating

Short instructions that Anthropic shows to work, worth considering for plugin agents:

| Need | Text (Anthropic sample, abbreviated) |
|---|---|
| Finish the task | "Keep working until everything the user asked for is done, and only stop to ask when you can't go on without the user or before a risky step." |
| Stay in scope | "When the work the user asked for is done and checked, stop and report. Don't add features, tests, files, docs, or refactors that weren't asked for." |
| Verify | "When you change code that can be run, built, or type-checked, run a real check that exercises the change before reporting it done ..." |
| Read before claiming | "Never speculate about code you have not opened." |
| Reversibility | "Consider the reversibility and potential impact of your actions ... ask the user before proceeding." |
| Plans only when asked | "When the user asks for ideas, options, or a plan, give them that and stop." |
| No self-started review rounds | "Don't start extra rounds of review or hardening on your own, and don't launch reviewer subagents unless the user asked for a review." |
| Self-contained reports | "Write for an intelligent but low-context reader. ... Put the key points in the first few sentences." |

Each costs tokens and changes behaviour; Anthropic measured the effect of each on a specific model. Add them one at a time and evaluate.

## Related

- [techniques.md](./techniques.md), [evaluation.md](./evaluation.md), [README.md](./README.md)
- [../claude-code/subagents.md](../claude-code/subagents.md), [../claude-code/skills.md](../claude-code/skills.md), [../claude-code/memory-and-rules.md](../claude-code/memory-and-rules.md), [../claude-code/hooks.md](../claude-code/hooks.md)
- [../models/choosing.md](../models/choosing.md)

## Sources

- https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
- https://www.anthropic.com/engineering/building-effective-agents
- https://www.anthropic.com/engineering/writing-tools-for-agents
- https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills
- https://www.anthropic.com/engineering/multi-agent-research-system
- https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents
- https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5-5
- https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5
- https://code.claude.com/docs/en/best-practices
- https://code.claude.com/docs/en/skills
- https://code.claude.com/docs/en/hooks (via [../claude-code/hooks.md](../claude-code/hooks.md))
- https://code.claude.com/docs/en/memory (via [../claude-code/memory-and-rules.md](../claude-code/memory-and-rules.md))
