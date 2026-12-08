# Vernier

Vernier is a Claude Code plugin that adds a disciplined engineering workflow on top of Claude Code: Organic Driven Development (ODD) first, then Receipt-Driven Development (RDD), with native memory. It has zero third-party dependencies: everything runs on Claude Code's own primitives, its mods runtime and `git`.

**Status: milestones M1 (ODD core) and M2 (native memory) done; M4 (ODD integration) in progress.** What this build includes:

- **The ODD protocol at session start:** steps, task size, high-risk items, the Risk line, delegation rules and when to use memory.
- **Three agents:** `odd-explorer` (read-only mapping), `odd-writer` (bounded edits inside allowed surfaces, test-first) and `odd-verifier` (independent checks for high-risk changes).
- **Seven skills:** `odd-tracking` (the feature document under `odd/tasks/`), `test-first`, `verify-method`, `work-unit-commits`, `memory-protocol` (what to save, note and session-summary formats, recovery after a compaction), `issue-creation` (an issue drafted from the repository's own form, with the reporter's declarations left to them) and `comment-writer` (review and thread comments in the thread's language, short, with the main point first).
- **Commands:** `/vernier:status` lists the feature documents and their tasks; `/vernier:resume [feature]` picks tracked work back up where it stopped.
- **Tools:**
  - `mcp__vernier__risk_assess` classifies the current change as passive, medium or high risk;
  - `mcp__vernier__odd_phase` shows the ODD phase under the prompt;
  - `mcp__vernier__odd_status` reports the feature documents in `odd/tasks/`;
  - `mcp__vernier__about` reports the installed version;
  - memory that persists across sessions, per project (keyed by the git remote) plus personal notes: `mem_save`, `mem_search`, `mem_context`, `mem_get`, `mem_update`, `mem_delete`, `mem_session_summary`, `mem_timeline`, `mem_stats` and `mem_current_project`, all under `mcp__vernier__`. Notes are stored under Claude Code's plugin data folder. They reach the repository only when you ask: `mem_export` writes the project's notes to `.vernier/memory/` (one JSON file per note, to review and commit), and `mem_import` reads a teammate's back.
- **Runtime checks:**
  - agents stay on their allowed models;
  - writer and verifier launches must meet their admission rules;
  - notices for the exploration budget, the context backstop and the commit slice;
  - a commit that would add conflict markers is refused;
  - a reminder when a declared high-risk change had no verifier.

## Options

- `controlled_engineering` (off by default): adds a section to writer and verifier launches that keeps out machinery nobody asked for. Writers then end their report with an `Additions:` line. - `guard` (off by default): refuses shell commands that destroy work (`rm -r` on the project or home directory, `git reset --hard`, `git clean -f`, force pushes, `DROP TABLE`) and any read or edit of secrets (`.env`, SSH keys, credentials). It only refuses. Everything else goes through your normal permissions.

Set either with `/plugin configure vernier@vernier` or in `/config`.

## Install

```sh
claude plugin marketplace add carsimax/vernier
claude plugin install vernier@vernier
```

Or load it for one session from a clone: `claude --plugin-dir plugins/vernier`.

Requires Claude Code 2.1.339 or later. Where mods do not run (Desktop WSL and SSH sessions), Vernier still delivers its instructions but registers no tools.

## Credits

Vernier re-expresses, in its own words and code, the engineering workflow of [Gentle-AI](https://github.com/Gentleman-Programming/gentle-ai) and [gentle-shell](https://github.com/Gentleman-Programming/gentle-shell) by Gentleman Programming (both MIT). It also adapts parts of [cds-skills](https://github.com/carsimax/cds-skills) (MIT, same author).

## License

MIT. See [LICENSE](../../LICENSE).
