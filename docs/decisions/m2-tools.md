# Decision: memory tools (M2.3)

> **Superseded 2026-12-08 ([M5.1](./m5-memory.md)).** Claude Code's native auto memory beat Vernier's memory in a four-arm comparison, so the `mem_*` tools, the store, the `memory-protocol` skill and the core's Memory section were removed. This record is kept as history.

Status: accepted (2026-12-08). Checked live on Claude Code 2.1.339.

## Question

Which `mem_*` tools does Vernier register, with which arguments, and how do they find the project and the session? Engram's tool set ([gentle-ai analysis](../upstream/gentle-ai.md#engram-memory--third-party)) is the starting point. Its protocol spends most of its words on resolving the project and the session id, because Engram is a separate process that cannot see either.

## The mod already knows the project and the session

A tool body runs inside the session, so it reads what Engram has to be told:

- **Project:** `$.session.repo()` gives the repository root (the main working tree's, for a worktree) and the `origin` URL. The key is the normalized remote, else the root's folder name, else the session folder's name ([M2.1](./m2-storage.md#project-key)). No `git` process is needed for the key. **Revised 2026-12-08 (M3.1):** the root reported by `mem_current_project`, where `mem_export` writes, is the session's own working tree from `git rev-parse --show-toplevel` ([m2-share.md](./m2-share.md#two-tools-run-only-when-the-user-asks)).
- **Session:** `$.session.id()`.

So no tool takes `project` or `session_id`, and none can attach a note to the wrong project or invent a session. Engram's ambiguity branches, recovery tokens and "never invent a session id" rules have nothing to guard here.

## Tools

All are registered at `session.start` as `mcp__vernier__<name>`. Each returns JSON, or an error that says how to fix the call.

| Tool | Arguments | Does |
|---|---|---|
| `mem_current_project` | none | Key, its source (`git_remote` or `dir_basename`), root, session id |
| `mem_save` | `title`, `content`, `type`; optional `scope` (`project` default, or `personal`), `topic_key` | Creates a note; with a `topic_key` held by a live note in the same scope, updates that note in place (same id, `created_at` kept) |
| `mem_search` | `query`; optional `type`, `scope` (`project`, `personal`, `all` default), `limit` (1–50, default 10) | BM25 search ([M2.2](./m2-search.md)) over both stores, merged by score, with a 300-character snippet |
| `mem_context` | optional `sessions` (1–10, default 3), `notes` (1–50, default 20) | The latest session summaries (each cut at 4,000 characters, marked `truncated`), the titles of the most recently updated notes, and the 10 newest personal notes |
| `mem_get` | `id` | One note in full |
| `mem_update` | `id`; any of `title`, `content`, `type`, `topic_key` (empty clears it), `status` (`active` or `needs_review`) | Changes only the fields given; scope cannot change |
| `mem_delete` | `id` | Deletes a note (a tombstone, as in M2.1) |
| `mem_session_summary` | `content` | Sets this session's summary, replacing an earlier one |
| `mem_timeline` | `id`; optional `before`, `after` (0–20, default 5) | The notes made around one, in creation order: within its session, else across the project |
| `mem_stats` | none | Per store: notes by type and status, sessions, newest update, shard generation, shard and log file counts |

Limits are checked before writing: a title of at most 200 characters, content of at most 32 KiB, `topic_key` one token of at most 120 characters, and the `type`, `scope` and `status` enums. Each refusal names the fix.

## Stores

- **Project store:** `${CLAUDE_PLUGIN_DATA}/memory/projects/<dir>/`, where `<dir>` comes from the key.
- **Personal store:** `${CLAUDE_PLUGIN_DATA}/memory/personal/`, shared by every project. A personal note keeps the `project` it was saved from, for reference.
- Reads by id (`mem_get`, `mem_update`, `mem_delete`, `mem_timeline`) look in the project store, then the personal one.
- Scores from the two stores are merged as they are. Their collection statistics differ, so the order across stores is approximate. Within a store it is exact.

## Sessions

- A session is recorded in the project store the first time it writes a note, with `started_at`.
- `mem_session_summary` adds or replaces `summary` and moves `updated_at`.
- `mem_context` lists sessions that have a summary, plus the current one, newest first.

## Changes from the roadmap and from M2.1

- **`mem_session_start` and `mem_session_end` are not tools.**
  - The start is recorded on the first write, so nothing depends on the model remembering to call it. Engram's own protocol tells agents not to call `mem_session_start`.
  - The end has no reliable moment: `session.end` fires as the process exits, where a write can be lost, and many sessions just stop.
  - `ended_at` is therefore replaced by `updated_at`, the time of the last summary ([M2.1](./m2-storage.md) is revised in place).
- **Left out, as in M2.1:** `mem_save_prompt` and `mem_capture_passive` (prompt capture).
- **Left out:** `mem_merge_projects` (keys come from the remote, so they do not drift), `mem_suggest_topic_key`, `mem_review`, `mem_judge` and `mem_doctor`. Any of these can come back with an eval that shows it is needed.
- **Compaction runs after each write** once the log passes 64 files. Counting the log first costs one listing, so a write below the limit does not read the store twice. Compaction no longer runs at `session.start`: a session that never writes has nothing to compact.

## Cost per call

- Each call reads the stores it needs. That takes about 35 ms for 10,000 notes, and a search about 60 ms ([M2.2](./m2-search.md#measured-with-the-real-code)).
- A save adds one log file and, every 64 writes, one compaction (under 1 s of CPU at 10,000 notes).
- Ten tool definitions add about 6 KB of JSON to every session's tool list, roughly 1,500 tokens (estimated at 4 characters a token, not counted).

## Code and tests

- **Code.**
  - `hooks/lib/memory/tools.js`: `MEMORY_TOOLS` (names, descriptions, schemas), the `Memory` class with one method per tool, and `runMemoryTool`. It is pure: stores, clock and random source are passed in.
  - `hooks/lib/memory/open.js`: `openMemory($)` resolves the project and session and opens both stores.
  - `hooks/vernier.js`: registers the tools at `session.start`, adds one `tool.run` hook per tool, and adds a `.catch` that reports a failure as `<tool> failed: <reason>`.
- **Unit tests,** in `tests/memory-tools.test.ts`, against the in-memory `$.fs`:
  - definitions match handlers;
  - each tool's success path and every refusal;
  - topic upsert, keeping the id and `created_at`;
  - the same topic in the other scope;
  - personal routing;
  - the merged search and its filters;
  - summary replacement;
  - context order and truncation;
  - the timeline within a session and across the project;
  - stats;
  - compaction triggered by writes;
  - no project.
- **Mod tests,** in `tests/memory-mod.test.ts`. They go through the registered tools with `$.tool.call`, answering `$.fs`, `$.session`, `$.clock` and `$.process.hookEnv` from the test:
  - a round trip of save, search, get and context;
  - the folder-name key;
  - a refused argument returned as an error;
  - a failure reported through `.catch`.
- **Checked live,** with `claude -p --plugin-dir plugins/vernier` in a scratch repository with an `origin`.
  - Session 1 called `mem_current_project` (key `github.com/example/memlive`, `git_remote`), `mem_save` with a `topic_key`, and `mem_session_summary`.
  - Session 2, a new process with a new session id, ran:
    - `mem_context`: the summary and the note;
    - `mem_search "cola trabajos postgres"`: the note ranked first, matched through "cola" and "trabajos" (the title's "PostgreSQL" is a different term from "postgres": there is no prefix matching);
    - `mem_get`: the full note with session and project;
    - `mem_stats`: 1 note, 1 session, 3 log files.
  - The scratch data was removed afterwards.
- **Mutations.** Eight were seeded in `tools.js`. Seven fail a test:
  - `created_at` reset on upsert;
  - the timeline ignoring the session;
  - context listing sessions with no summary;
  - a save that never compacts;
  - a summary that resets `started_at`;
  - the session rewritten on every save;
  - no sort when merging the two stores.

  The last two were caught only after tests were added for them. The eighth, an upsert that ignores scope, is equivalent: each scope has its own store.
