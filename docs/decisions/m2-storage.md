# Decision: memory storage (M2.1)

> **Superseded 2026-12-08 ([M5.1](./m5-memory.md)).** Claude Code's native auto memory beat Vernier's memory in a four-arm comparison, so the `mem_*` tools, the store, the `memory-protocol` skill and the core's Memory section were removed. This record is kept as history.

Status: accepted (2026-12-08). This record replaces Engram's SQLite store (`~/.engram/engram.db`, see [gentle-ai](../upstream/gentle-ai.md#engram-memory--third-party)) with files that the mod writes through `$.fs`. The observation fields follow Engram's.

## Measured first

A spike plugin probed the mod runtime on Claude Code 2.1.339 (macOS arm64):

| Probe | Result |
|---|---|
| `$.process.hookEnv()` | Returns `CLAUDE_PLUGIN_DATA` = `~/.claude/plugins/data/<plugin>-<marketplace>` and creates it. It is `vernier-inline` under `--plugin-dir` and `vernier-vernier` when installed, so the two do not share memory. |
| `$.fs.write` to a new path | It creates the missing directories. |
| `$.fs.rename(tmp, existing)` | It replaces the target. A reader sees the old file or the new one, never a mix. |
| `$.fs.write(p, x, { ifVersion: 0 })` | It writes only when the file is absent. Otherwise it returns `{ isSet: false }` and does not throw. |
| `$.fs.write(p, x, { ifVersion: stale })` | It returns `{ isSet: false }` and writes nothing: compare-and-set works. |
| 10,000 observations of about 200 bytes each (2 MB) | One write, one read and the JSON parse of every line take 10 ms together. |
| `$.fs.remove(dir)` | It refuses a directory that is not empty, so files are removed one by one. |

Two facts change the roadmap's wording ("append plus compaction"):
- `$.fs` has no append. A write replaces the whole file.
- `$.store` lives only as long as the session, so it cannot serve as a lock between sessions.

Two sessions on one project are an ordinary case, for example two terminals or a subagent's session. So no file is ever rewritten in place by two writers: each write gets a file of its own, and compaction is the only step that rewrites shared state, guarded by compare-and-set.

## Layout

```
${CLAUDE_PLUGIN_DATA}/memory/
  projects/<project-key>/
    manifest.json             # { format, generation, shards, updatedAt }
    shards/g<gen>-<n>.jsonl   # compacted entities, one JSON object per line, each file under 3 MiB
    log/<at>-<rand>.json      # one write operation per file
    index/g<gen>-<n>.json     # one search index segment per shard (M2.2, m2-search.md)
  personal/                   # the same layout, for scope "personal" across projects
```

**Revised 2026-12-07 (M2.2):** `index/` holds one search segment per shard. Compaction writes each segment beside its shard before the manifest, and removes and cleans segments by the same rules as shards ([m2-search.md](./m2-search.md)).

Files ending in `.tmp` are always in progress. Readers ignore them, and compaction removes them once they are older than an hour.

## Project key

1. `git remote get-url origin`, else the first remote listed by `git remote`, normalized: drop the scheme, the credentials and a trailing `.git`, turn `git@host:owner/repo` into `host/owner/repo`, and lowercase the host. For example, `git@github.com:carsimax/vernier.git` becomes `github.com/carsimax/vernier`.
2. Without a remote: the base name of `git rev-parse --show-toplevel`, else of the session's directory. This matches Engram. Two unrelated repositories with the same name and no remote share a key; `mem_current_project` reports the source (`git_remote` or `dir_basename`) so the model can tell.

The directory name on disk is a slug of the key (`[a-z0-9._-]`, other characters become `_`) followed by `-` and 8 hex digits of the key's FNV-1a hash, so two keys that slug the same stay apart. The key itself is stored in `manifest.json`.

## Entities

Each line in a shard, and each log file, holds one operation:

```json
{ "op": "put", "at": 1796703679377, "opId": "lq3k9x-8f2a", "entity": { … } }
{ "op": "delete", "at": 1796703680001, "opId": "lq3k9y-1c0d", "id": "obs_…", "hard": false }
```

- **Observation:** the fields `id`, `kind: "observation"`, `title`, `type` (bugfix, decision, architecture, discovery, pattern, config, preference), `scope` (`project` or `personal`), `topic_key`, `content`, `session_id`, `status` (`active` or `needs_review`), `project`, `created_at` and `updated_at`. `content` is capped at 32 KiB.
- **Session:** the fields `id` (Claude Code's session id), `kind: "session"`, `project`, `started_at`, `updated_at` and `summary`. **Revised 2026-12-08 (M2.3):** `ended_at` became `updated_at`, the time of the last summary; a session has no reliable end ([m2-tools.md](./m2-tools.md#changes-from-the-roadmap-and-from-m21)).

Engram's prompt capture (`mem_save_prompt`) is left out. Claude Code already keeps the transcript, and the user's prompts are not Vernier's to copy.

## Reading: a last-writer-wins fold

State is the fold of every operation in the shards and the log:
- for each id, the operation with the greatest `(at, opId)` wins;
- a `delete` wins like a `put` and leaves a tombstone;
- applying the same operation twice changes nothing.

Because of that, a log file that is read again after compaction, or a shard and a log file that overlap, can never produce a different state. An older operation always loses to a newer one.

`at` comes from `$.clock.now()`, and `opId` from the time and random bits, which break ties. Clock skew between sessions on one machine is negligible. A write from a clock set back could lose to an older write, which is acceptable for notes.

Upsert by `topic_key`: `mem_save` looks for the live observation with the same project, scope and `topic_key`, and reuses its id. If two sessions create the same topic at once, they get two ids. The fold then keeps the newest live observation per `topic_key` visible and marks the older one superseded, and the next compaction drops it.

## Writing

`put` and `delete` each write `log/<at>-<rand>.json.tmp`, then rename it to `.json`. The name is unique, so concurrent writers cannot collide, and a crash leaves either nothing or a whole file.

## Compaction

It runs when the log has more than 64 files, checked after each write. **Revised 2026-12-08 (M2.3):** not at `session.start`; a session that never writes has nothing to compact. **Revised 2026-12-08 (M2.5):** not before an export either; the export reads the folded state, so a compaction would not change it ([m2-share.md](./m2-share.md#compaction)). It runs inside a tool body or a hook, under the 10 s CPU budget ([M0.3](./m0-runtime-limits.md)), which is roughly 1,000 times what 10,000 observations need.

1. Read `manifest.json` and keep its `version`. Fold the shards it lists and every `log/*.json`.
2. Write the folded state to new shards `shards/g<gen+1>-<n>.jsonl` (each `.tmp`, then renamed), starting a new shard before 3 MiB. Tombstones are kept for 30 days and dropped after; superseded observations are dropped.
3. Write `manifest.json` with `{ ifVersion }` from step 1, listing the new shards.
4. If that write returns `isSet: false`, another session compacted first: remove this run's new shards and stop. Nothing was lost, because the winner folded the same operations or newer ones.
5. If it lands, remove the log files read in step 1 and the shards of the old generation. A crash here leaves extra files, and the fold above makes them harmless. Shards that no manifest lists are removed by the next compaction.

The first manifest is created with `{ ifVersion: 0 }`, so two first writers cannot both create it.

## Limits

- **Files.** Shards stay under 3 MiB, under the 4 MiB `$.fs` limit, and one log file holds a single operation, at most about 33 KiB. There is no limit on the number of shards. 10,000 observations of 1 KiB each make about 4 shards.
- **`$.store`.** It holds no memory data: at most a session's resolved project key.

## Code and tests

- **Code.**
  - `hooks/lib/memory/project.js` computes the project key. It is pure: the caller runs git.
  - `hooks/lib/memory/store.js` holds the store. It takes the file system, the clock and the random source as arguments.
  - `hooks/lib/memory/fs.js` wraps `$.fs` one method at a time. The mods validator refuses `$.fs` passed as a value ("$ is always spelled $.noun.event(...) at the call site").
- **Tests.** `tests/memory-store.test.ts` runs the store against an in-memory `$.fs` fake with versions, compare-and-set and a switch that crashes before any write, rename or remove. It covers:
  - a crash before each of the first 40 mutations of a put/compact/delete/compact sequence: every operation that returned survives, nothing else appears, and the next compaction leaves no strays;
  - two compactions from the same manifest: one wins, and nothing is lost;
  - a later compaction that is still running while the previous winner cleans up: its shards are spared;
  - a write that lands between a compaction's read and its cleanup;
  - a reader whose shard vanished under a compaction: it retries;
  - a new store over the same files: the restart case;
  - the fold rules, the topic supersede rule, shard packing, and the project key.
- **Mutations.** Seven bugs were seeded one at a time: non-unique shard names, no reader retry, reversed fold order, a lost compare-and-set ignored, no compare-and-set, a log file never renamed, and a cleanup that removes newer generations. Each one fails at least one test.
- **Checked live** on Claude Code 2.1.339 with a probe plugin that uses the same `store.js` and `fs.js`. In one session it wrote 70 observations (the automatic compaction ran past 64 log files), then an update and a delete. A second `claude` session, with a new session id, read 69 observations, the update and no deleted one.

## Roadmap wording

The roadmap's "append plus compaction" now means one file per write plus compaction, because `$.fs` cannot append. Its acceptance row is revised in place.
