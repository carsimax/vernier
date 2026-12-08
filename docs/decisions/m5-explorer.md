# Decision: keep `odd-explorer` over the native Explore subagent (M5.2)

Status: accepted (2026-12-08). Run on Claude Code 2.1.339.

## Question

Claude Code ships a built-in `Explore` subagent for read-only code search. Vernier ships `odd-explorer`, pinned to `haiku`, and cds-skills ships `explorer`, also on `haiku`. By the M5 rule (native first; a tie goes to native), does Vernier need its own explorer?

## Method

[`m5-explorer/run.py`](./m5-explorer/run.py) reuses the 18 automatically graded questions of the [M3 spike](./m3-search-spike.md): definitions, callers, implementers, importers and homonym traps. Nine are about `gentle-ai` (Go, about 541k lines) and nine about `gentle-shell` (TypeScript, about 373k lines), on clones pinned at the M3 commits. The runs used clones because cds's explorer writes `memory: local` into the repository it runs in, and `reference/` stays untouched.

- The main agent runs `claude -p --model sonnet` in every arm.
- It is told to delegate the question to one named subagent and report the answer: `Explore`, `vernier:odd-explorer` or `cds:explorer`.
- Each question ran three times per arm: 162 runs, about $7.
- The score is the share of M3's required strings in the final answer.

## Results

| Arm | Subagent model | Score | Fully correct | Cost per run | Subagent turns | Subagent input tokens |
|---|---|---|---|---|---|---|
| Native `Explore` | sonnet (inherits the parent's model) | 0.989 | 53/54 | $0.054 | 5.0 | 42k |
| `vernier:odd-explorer` | haiku | 0.989 | 53/54 | **$0.032** | 8.7 | 87k |
| `cds:explorer` | haiku | 1.000 | 54/54 | $0.038 | 13.1 | 199k |

- **Correctness is a tie.** The one miss in `Explore` and in Vernier is the same question (`q08-importers`) in the same repetition.
- **Cost decides it.** `Explore` runs on the parent conversation's model ([subagents](../claude-code/subagents.md)). Here that was sonnet, and a session on `opus` pays more. A plugin cannot pin `Explore` to `haiku`: that takes a user or project agent named `Explore`, which means writing the user's configuration, and a plugin's agents are namespaced (`vernier:…`). Vernier's haiku explorer gives the same answers for about 40% less, at a sonnet parent.
- **cds's explorer** is as accurate, but reads more than twice as much (13 turns, 199k input tokens), costs more, and writes agent memory into the repository.

## Decision

Keep `odd-explorer` on `haiku`. Native `Explore` ties on correctness, but costs more because it inherits the parent's model, and a plugin cannot change that.

It also settles an open question in [agent models](./agent-models.md): `haiku` at `medium` holds up for `odd-explorer` on large repositories (0.989 on repositories of 373k and 541k lines).

## Limits

- The main agent was told which subagent to use. To check the routing, six of the questions ran once with Vernier loaded and no instruction about delegation. The model never picked `Explore`. Following the core ("work inline by default"), it answered all six itself, with 1 to 5 searches, and every answer was correct.
- **Follow-up: inline was the expensive path.** Those inline answers cost $0.05 to $0.15 each on a sonnet parent, against $0.032 when the same questions were delegated to the haiku `odd-explorer`. The core's rule (delegate past about 3 lookups, because a subagent costs a fresh context and a handoff) may cost more than it saves for lookups. It is measured with the core's delegation rule, before 0.1.0.
- The questions are structural lookups with checkable answers. "How does this flow work" synthesis was not graded; the agent-models record keeps `sonnet` as the escalation for it.
