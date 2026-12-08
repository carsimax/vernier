# Decision: sharing memory through the repository (M2.5)

> **Superseded 2026-12-08 ([M5.1](./m5-memory.md)).** Claude Code's native auto memory beat Vernier's memory in a four-arm comparison, so the `mem_*` tools, the store, the `memory-protocol` skill and the core's Memory section were removed. This record is kept as history.

Status: accepted (2026-12-08). Checked live on Claude Code 2.1.339.

## Question

Memory lives under Claude Code's plugin data folder ([M2.1](./m2-storage.md)), on one machine. A team that wants to share what it learned needs a copy in the repository, where git can carry it. What format goes there, and how does an import decide between a note on disk and the same note in memory?

## Two tools, run only when the user asks

- `mem_export` writes this project's notes to `.vernier/memory/`.
- `mem_import` reads them back into this project's memory.

**Revised 2026-12-08 (M3.1):** the folder is in the session's own working tree, from `git rev-parse --show-toplevel`. `$.session.repo().root` names the main working tree even inside a linked worktree (found by the M3.1 probe), so an export from a worktree used to land in the main checkout. The project key still comes from `$.session.repo()`, so all worktrees of a repository share one memory.

Both descriptions say "only when the user asks". Exporting puts notes into a folder that gets committed, which is a decision about what to share, so it is never automatic. Importing is a choice too, because teammates' notes then reach the model through recall. Neither tool commits: export ends by telling the model to have the user review and commit the folder.

## Format: one JSON file per note

`.vernier/memory/<id>.json` holds one observation, pretty-printed with its keys in a fixed order: `id`, `title`, `type`, `topic_key`, `status`, `content`, `session_id`, `created_at`, `updated_at`.

- **One file per note**, rather than one file for all notes. Two people who export different notes touch different files, so their commits merge without conflict. A diff shows which notes changed.
- **Fixed key order and a trailing newline.** An unchanged note exports to the same bytes, so a second export writes nothing and git sees no change. The test checks this across two machines.
- **JSON, not Markdown with front matter.** JSON needs no parser of our own and round-trips every field. The cost is that `content` sits on one line, with `\n` escapes, which makes reviewing it in a diff harder. Exactness was preferred.
- **Left out:**
  - personal notes (scope `personal`), which belong to one user;
  - session summaries, which are one person's working notes;
  - `project`, `scope` and `kind`, which the importer sets: `project` to its own key, scope `project`, kind `observation`. A file cannot place a note in personal memory or in another project.

## Which version wins

Memory state is a last-writer-wins fold over operations ordered by `(at, opId)` ([M2.1](./m2-storage.md#reading-a-last-writer-wins-fold)). An import fits into that fold instead of beside it:

- An imported note is written with `at` set to its own `updated_at` rather than to the time of the import. The fold then orders it by when it was written. `MemoryStore.put` gained an `at` option for this.
- A file is skipped when the local operation for its id is at or after its `updated_at`. That operation is the note itself, a later local edit, or a later local deletion. So importing the same files twice writes nothing the second time, a local edit is never overwritten by an older file, and a deleted note does not come back.
- On a `topic_key` that a local note with another id already holds, the newer of the two wins, as within one machine ([supersede rule](./m2-storage.md#reading-a-last-writer-wins-fold)). An older file on that topic is skipped. A newer one is imported and hides the local note.

Export mirrors that:
- it writes every live project note whose file differs;
- it removes the file of a note deleted or superseded here;
- it leaves files of ids this machine never had, which are teammates' notes not yet imported.

**Limit.** A deletion is remembered as a tombstone for 30 days. If a deleted note's file is still in the repository after that, because the deleter never exported, the next import brings the note back. Exporting after a deletion removes the file and closes the gap.

## Validation

Each file is checked before it is imported, and every failure is reported by file name and reason while the other files still import. The checks:
- the file is JSON;
- its name matches its id, and the id has the shape the tools generate;
- the title is present and at most 200 characters;
- the content is present and at most 32 KiB;
- the type and the status are known values;
- the `topic_key` is one token;
- both timestamps are present;
- the whole file is at most 64 KiB.

Files that do not end in `.json`, such as a README, are ignored.

## Compaction

[M2.1](./m2-storage.md#compaction) planned a compaction before every export. It is not needed. The export reads the folded state, so it never looks at shards or the log, and the folder's bytes do not depend on whether a compaction ran. An import that wrote anything runs the usual compaction check afterwards. The storage record is revised in place.

## Tests and checks

- **Tests.** `tests/memory-share.test.ts` runs two "machines", each with its own plugin data folder, over one repository folder. It covers:
  - a full round trip: every field matches, personal notes and the session stay out, and a re-export from the second machine produces the same bytes;
  - a second export or import writing nothing;
  - the import stamp;
  - newer and older edits, a deletion, and a teammate's file left in place;
  - the `topic_key` rule in both directions;
  - each validation failure;
  - a file that tries to set its own scope or project.

  `tests/memory-mod.test.ts` drives both tools through the registered mod.
- **Mutations.** Ten bugs were seeded one at a time:
  - always import;
  - a strict comparison in the skip check;
  - no import stamp;
  - no topic check;
  - deleted files kept;
  - unknown files removed;
  - superseded notes kept;
  - scope taken from the file;
  - superseded notes exported;
  - unchanged files rewritten.

  Each fails at least one test. One of them, superseded notes exported, at first survived: the cleanup then removed the file it had just written. It is now caught through the export's note count.
- **Checked live.**
  1. In a scratch repository with an `origin` remote, one session saved a note and exported it. The file appeared under `.vernier/memory/` with mode 0600; git records it as an ordinary 0644 file.
  2. With that project's memory moved aside, a second session imported one note and found it with `mem_search`.
  3. The probe data was then removed.
