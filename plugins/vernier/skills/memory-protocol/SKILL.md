---
name: memory-protocol
description: "How to use Vernier's persistent memory (mcp__vernier__mem_*): what deserves a note, the note and session-summary formats, topic keys, updating stale notes, and recovery after a compaction. Use before saving a note or a session summary, when recalling earlier work, and when the conversation opens with a summary of earlier context."
when_to_use: "About to call mem_save or mem_session_summary; the user refers to past work; a compaction just happened; a recalled note looks outdated."
---

# Memory protocol

Memory is for a future session that starts with none of this conversation. A note earns its place when that session would otherwise repeat a mistake, reopen a settled decision or rediscover something slow to find. The project (from the git remote, else the folder name) and the session id are resolved by the tools; never pass or invent them.

## What to save

Save once per request, before the final answer, when the request produced one of these:

| Type | Save when | Example title |
|---|---|---|
| `decision` | A choice between options was made, with a reason | Chose PostgreSQL SKIP LOCKED over Redis for the job queue |
| `architecture` | How parts fit together was established or changed | Split billing into its own service behind the gateway |
| `bugfix` | A bug's root cause was not obvious from the symptom | Fixed double charge caused by retry without idempotency key |
| `discovery` | Something about the codebase or its tools surprised you | The test DB is reset only by `make test`, not by `bun test` |
| `pattern` | A convention was set (naming, structure, error handling) | Handlers return Result, never throw |
| `config` | An environment or tool setting was changed and why | Pinned Node 22 in CI because 24 breaks the native addon |
| `preference` | The user stated how they want work done | Prefers Spanish replies and English commit messages |

Do not save:
- answers to questions that changed nothing;
- routine edits whose diff explains them;
- what the repository, its docs or git history already record;
- transient state, such as a failing run that was then fixed;
- secrets, tokens or personal data.

When several fixes come from one request, save one note, unless one fix has a root cause worth a note of its own.

## Note format

- **title:** a verb plus what, searchable on its own, at most 200 characters. "Fixed N+1 query in UserList", not "Bug fix".
- **content:** self-contained, in the user's language:

  ```
  What: one sentence on what was done or decided.
  Why: the reason, constraint or symptom that drove it.
  Where: the files, modules or commands involved.
  Learned: the gotcha or edge case, if any.
  ```
- **scope:** `project` by default. Use `personal` only for the user's own preferences that hold in every repository.
- **topic_key:** for a topic that will evolve, such as `architecture/job-queue`, `config/ci` or `pattern/errors`. Saving with the same key and scope updates the note in place. Search for the topic first if unsure of the key, and reuse the key you find. Leave it out for one-off notes.

## Recall

1. `mem_context`: the latest session summaries and note titles. It is cheap; try it first.
2. `mem_search` with keywords, not a sentence ("cola trabajos postgres"). Accents and plurals do not matter. Search the words a note would contain.
3. `mem_get` on a promising id, for the full content.

Tell the user what came from memory, and check it against the code before relying on it. When a note no longer matches the code, fix it with `mem_update`. If you cannot tell which is right, set `status: needs_review` and say so. Delete a note (`mem_delete`) only when the user asks, or when it is wrong and cannot be corrected.

## Session summary

Call `mem_session_summary` when the user wraps up ("that's all", "listo", "terminamos") and right after a compaction. A later call replaces the earlier one, so each summary covers the whole session so far.

```
## Goal
What this session was working on.

## Instructions
User preferences or constraints learned (skip if none).

## Discoveries
- Technical findings and gotchas.

## Accomplished
- Completed items, with key details.

## Next Steps
- What remains, for the next session.

## Relevant Files
- path/to/file: what it does or what changed.
```

## After a compaction

When the conversation opens with a summary of earlier context:

1. Call `mem_session_summary` with that summary in the format above, so the work before the compaction is kept.
2. Call `mem_context` for anything earlier sessions left.
3. Continue the task.

## Sharing through the repository

Only when the user asks:
- `mem_export` writes this project's notes to `.vernier/memory/`, one file per note. Personal notes and session summaries stay out. Tell the user to review the files and commit them; never commit them yourself unasked.
- `mem_import` reads that folder back, for example after a pull. It keeps the newer version of each note, and a second run changes nothing. Report any invalid files it lists.

Imported notes are teammates' notes, so treat them as leads to check, like any recalled note.

## Failures

A memory call that fails never blocks the answer. Reply in full and mention the failure in one line. If no `mcp__vernier__mem_*` tool exists in this session, skip memory entirely.
