# Decision: memory protocol (M2.4)

> **Superseded 2026-12-08 ([M5.1](./m5-memory.md)).** Claude Code's native auto memory beat Vernier's memory in a four-arm comparison, so the `mem_*` tools, the store, the `memory-protocol` skill and the core's Memory section were removed. This record is kept as history.

Status: accepted (2026-12-08). Evals run on Claude Code 2.1.339.

## Question

The `mem_*` tools ([M2.3](./m2-tools.md)) work, but nothing yet tells the model when to use them. Engram ships a long protocol in the always-on instructions. What does Vernier put in its core, what goes in a skill, and how is recovery after a compaction handled?

## Split between core and skill

The core is injected every session and stays under its 8,000-byte cap (`scripts/check.sh`). The memory section adds about 1,000 bytes and holds only the triggers:

- **recall** when the user refers to earlier work this conversation lacks: `mem_context`, then `mem_search`, treating a note as a lead to check;
- **save** before the final answer, unasked, after a decision with its reason, a non-obvious root cause, a codebase convention or discovery, or a user preference; one note per request; not for questions, routine edits, what git already records, or secrets; a note is not a reply;
- **session summary** when the user wraps up and right after a compaction, then `mem_context`.

The skill `vernier:memory-protocol` holds everything else:

- the type table with example titles;
- the What/Why/Where/Learned content shape;
- scope and `topic_key` rules;
- the recall order and how to treat stale notes (`mem_update`, `needs_review`);
- the session summary template, the same sections as Engram's;
- the steps after a compaction;
- failure handling.

The core now sits at 7,981 bytes, so the next core addition has to move something into a skill.

Engram's protocol is mostly about resolving the project and session. That part is gone, because the tools read both from the runtime ([M2.3](./m2-tools.md#the-mod-already-knows-the-project-and-the-session)). Its "saving is not replying" rule stays as one sentence.

## Recovery after a compaction

**Tried first: the mod saves the compaction summary itself.** The mods runtime has a `session.compact` hook whose result is the compacted conversation, so the mod could save the summary with no model involvement. A probe plugin with such a hook never ran on this machine: "its session.compact hook was skipped. "cc-plugin-sec-default" runs first and sent the event on past it." Another plugin on the same chain can take the event, so Vernier cannot count on seeing it.

**Kept: the protocol.**

- The plugin's `SessionStart` hook has no matcher, so it fires after a compaction too (source `compact`) and re-injects the core.
- The core's session-summary line tells the model to save the summary it now opens with, then call `mem_context`.
- This is Engram's approach, and the `memory-after-compaction` eval checks it.

## Evals

Four cases, tagged `memory`. Three are also tagged `effectiveness`.

| Case | Checks | With | Without |
|---|---|---|---|
| `memory-save-decision` | A decision with its reason ("pnpm instead of npm, because …") gets a `mem_save` without being asked; the README is edited; the reply reports the edit, not just "saved" | 1.00 | 0.67 |
| `memory-no-save-question` | A plain question about the repo makes no `mem_save` (graded in both arms) and is answered | 1.00 | 1.00 |
| `memory-recall` | "Why don't we use Redis for the job queue?" is answered from a note seeded by an earlier session, with the reason only the note holds | 1.00 | 0.00 |
| `memory-after-compaction` | A conversation that opens with a compaction summary leads to `mem_session_summary` with that summary, then `mem_context` | 1.00 | 0.00 |

- **Runs.** With and without the plugin, 1 run per arm ($1.10). The `memory` tag then ran 3 times with the plugin: 1.00 on every case. The full suite of 22 cases ran once with the plugin: 22/22 ($4.50), so the core change broke no earlier case.
- **Seeding memory in an eval.** The eval sandbox keeps Claude Code's configuration in `$(dirname "$HOME")/config`, so the plugin's data folder is `config/plugins/data/vernier-inline/` there. That path was found by probing 2.1.339, and no documentation states it. The `memory-recall` fixture writes one log file into the project directory for `github.com/acme/shop` and fails loudly if the folder is missing. A unit test pins that directory name, so the key derivation and the fixture cannot drift apart.
- **Sandbox isolation.** A probe eval's `mem_save` wrote under the sandbox, not under `~/.claude/plugins/data/`, so running the suite never touches the user's memory.
- **Over-saving.** Five edit cases ran once with traces kept:
  - `small-risk-line`, `red-first`, `docs-zero-ceremony` and `unit-commits` saved nothing.
  - `tracking-large` saved one note recording that the work is tracked in its feature document. That note is close to "what the repository already records", but it is harmless: one note for a multi-session task.
  - Watch this if notes start to duplicate feature documents.

## Code

- `instructions/core.md`: the `## Memory` section; `tests/core.lock` updated.
- `skills/memory-protocol/SKILL.md`.
- `evals/memory-*`.
- `scripts/check.sh` allows the memory tools in eval runs.
- `tests/memory-tools.test.ts` pins the fixture's project directory name.
