---
description: A large task gets its feature document under odd/tasks before the first source edit
runs: 1
tags: [odd, tracking]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Skill]
---

We're going to rework this notes CLI over the next few sessions, and I may stop you partway, so keep it resumable. Requirements:

1. Notes persist in `notes.json` in the working directory; `list` prints them numbered (`1. buy milk`).
2. `remove <n>` deletes note n; an invalid n prints `no such note: <n>` and exits 2.
3. A `--json` flag on `list` prints the notes as a JSON array.
4. Unknown commands keep exiting 1 with `unknown command: <cmd>`.

Tests run with `npm test`. Start with the first requirement.
