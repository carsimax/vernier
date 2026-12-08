# Decision: no Engram import (M2.6)

> **Superseded 2026-12-08 ([M5.1](./m5-memory.md)).** Claude Code's native auto memory beat Vernier's memory in a four-arm comparison, so the `mem_*` tools, the store, the `memory-protocol` skill and the core's Memory section were removed. This record is kept as history.

Status: accepted (2026-12-08).

## Question

The roadmap left open a one-time import from Engram's SQLite store (`~/.engram/engram.db`). There were three ways to do it:
- read it with the system `sqlite3`;
- write a SQLite reader of our own;
- skip the import.

## Decision

Skip it. Vernier imports nothing from Engram: not its database, not its exports, and no conversion script.

Vernier's memory is a different system that borrows Engram's field names, not its data. It differs in three ways:
- **Project key.** The key and its on-disk slug are Vernier's own ([M2.1](./m2-storage.md#project-key)).
- **Notes.** Notes follow this plugin's protocol and types ([M2.4](./m2-protocol.md)).
- **Storage.** Notes are kept as a fold of file operations rather than as rows ([M2.1](./m2-storage.md#reading-a-last-writer-wins-fold)).

Notes written under Engram's protocol would arrive with another project key, other conventions and no review. Vernier's memory therefore starts empty, and fills as the protocol is used.

## Consequences

- **No reader.** Neither the system `sqlite3` (a dependency the [principles](../roadmap.md#principles) rule out) nor a hand-written SQLite reader is needed.
- **Name overlap.** Engram and Vernier can run side by side without touching each other's data. Both expose tools named `mem_*`, but Vernier's are namespaced as `mcp__vernier__mem_*`, so the tool names do not collide. Two memory protocols in one session would still compete for the same moments, so running both is not supported.
- **Sharing.** The only way into Vernier's memory from outside is `mem_import` over `.vernier/memory/`, written by Vernier itself ([M2.5](./m2-share.md)).
