# Decision: code index inventory and location (M3.1)

Status: superseded (2026-12-08). Probed on Claude Code 2.1.339 with git 2.56.

**Revised 2026-12-08:** the code index is cancelled ([m3-search-spike.md](./m3-search-spike.md)), and the code below was removed. The probe findings in the first table still hold and are why `mem_export` writes to the session's own worktree ([m2-share.md](./m2-share.md#two-tools-run-only-when-the-user-asks)).

## Question

The code index replaces CodeGraph's `.codegraph/` ([gentle-ai](../upstream/gentle-ai.md)). Three things must be settled before the extractors of M3.2 can run:
- where the index lives;
- how it stays out of git;
- which files it covers.

The roadmap asks that each worktree have its own index.

## Measured first

A probe plugin ran in a scratch repository with a linked worktree, and in a repository of 60,002 source files whose paths take 4.2 MB:

| Probe | Result |
|---|---|
| `$.session.repo().root` in a linked worktree | The **main** working tree's root, not the worktree's. |
| `git rev-parse --show-toplevel` from the session's directory | The worktree's own root. |
| `git rev-parse --path-format=absolute --git-common-dir` | The main `.git` directory, the same for every worktree. `info/exclude` lives there. |
| `$.fs.write` to `<common>/info/exclude` | Allowed. Its patterns apply in every worktree: the worktree's `.vernier/index/` did not show in `git status`. |
| `$.process.run` with output over 4 MiB | Cut at exactly 4,194,304 bytes, with `isStdoutTruncated: true` and exit code 0. |
| `$.fs.list` | Entries have `kind: 'dir'` or `'file'`. In a linked worktree, `.git` is a file. |
| One pathspec glob per directory (4,800 globs) | 4.8 s of git time. |
| 300 literal path prefixes | 0.1 s. 16 extension globs over the whole tree also take 0.1 s. |

The first row also exposed a bug in M2.5: an export from a worktree wrote into the main checkout. That was fixed in the same change ([m2-share.md](./m2-share.md#two-tools-run-only-when-the-user-asks)).

## Location

The index is `<worktree root>/.vernier/index/`, where the root comes from `git rev-parse --show-toplevel`, not from `$.session.repo()`. Each worktree builds and keeps its own index, which matches its own checkout.

Outside git there is no index: the inventory needs git, and the `code_*` tools (M3.4) will say so.

## Kept out of git

`/.vernier/index/` is added to `<git-common-dir>/info/exclude`, under a comment that names Vernier. Patterns there are relative to each worktree's root, so one line covers every worktree.

The line is added only when absent. A line the user wrote also counts, with or without the final slash. A missing final newline in the file is repaired.

Writing to `.gitignore` was rejected for two reasons: it is a tracked file, and changing it would show up in the user's diff.

`.vernier/memory/` ([M2.5](./m2-share.md)) stays tracked on purpose, so only the `index` subfolder is excluded.

## Inventory

The inventory is the list of source files in the working tree:
- tracked files;
- untracked files that are not ignored;
- minus tracked files deleted from disk.

Each file gets a language from its extension, compared case-insensitively:

| Language | Extensions |
|---|---|
| TypeScript | `ts`, `tsx`, `mts`, `cts` |
| JavaScript | `js`, `jsx`, `mjs`, `cjs` |
| Go | `go` |
| Python | `py`, `pyi` |
| Rust | `rs` |
| Java | `java` |
| C# | `cs` |
| PHP | `php` |
| Ruby | `rb` |

Other files are left out.

- **One call in the common case.** `git ls-files -z --cached --others --exclude-standard --deduplicate` runs with one `:(glob,icase)**/*.<ext>` pathspec per extension. A second call, `--deleted`, removes files missing from disk. `reference/gentle-ai` (2,936 files) lists 2,210 source files this way, in 0.03 s.
- **Over 4 MiB of paths, the tree is listed in parts.** When the first call is truncated:
  - Each part is a set of `:(literal)` paths: at first the root's entries, read with `$.fs.list`, skipping `.git`.
  - A part whose output is truncated is cut in half.
  - A single directory that is still too large is opened into its own entries.
  - Each part lists all files, and the extension filter runs in JavaScript, because one glob per directory proved too slow (table above).
  - On the 60,002-file repository this took 10 git calls, 0.9 s and 24 ms of the hook's CPU budget. The first version, one call per directory, took 606 calls and 15 s.
- **Not persisted in M3.1.** Listing is cheap: git time does not count against the 10 s budget, and parsing is milliseconds. What M3.3 needs per file (mtime, size, extraction results) is decided there, together with the index format.

**Limits.**
- Submodules are not entered, because `ls-files` lists a submodule as one entry and it has no source extension.
- If the `--deleted` output were itself truncated, deleted files would stay in the list. M3.3 drops a file it cannot read.
- Files under `.vernier/index/` are never listed.

## Code and tests

- **Code.** `hooks/lib/code/inventory.js` holds `languageOf`, `locate`, `ensureExcluded` and `inventory`. It is pure: the caller passes `git(args)` over `$.process.run` and a directory lister over `$.fs.list`. Nothing in the mod calls it yet. The index is first written in M3.3, and the tools come in M3.4.
- **Tests.** `tests/code-inventory.test.ts` drives the inventory against a fake git. The fake answers the extension and literal pathspecs, honours `--cached`, `--others` and `--deleted`, and cuts its output at a byte limit the way `$.process.run` does. The tests cover:
  - language detection;
  - deleted, untracked and ignored files;
  - an inventory over the limit that equals the one under it, through literal parts only, with the number of calls bounded;
  - a single oversized directory;
  - git errors;
  - the location in and out of git and in a worktree;
  - the exclude file: created, appended to, a user's own line respected, and written once.
- **Mutations.** Fourteen bugs were seeded one at a time. Each fails at least one test:
  - truncation ignored;
  - no halving;
  - `.git` listed;
  - deleted files kept;
  - case-sensitive extensions;
  - a leading dot read as an extension;
  - unsorted output;
  - a git error swallowed;
  - the exclude rewritten every time;
  - the user's line without a slash ignored;
  - no newline repair;
  - the index folder listed;
  - the common directory taken from the top level;
  - untracked files dropped.

  The last one first survived, because the fake ignored `--others`. The fake now honours it.
