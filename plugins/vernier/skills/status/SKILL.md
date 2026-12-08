---
name: status
description: "Show the ODD feature documents in odd/tasks/ and the state of their tasks."
disable-model-invocation: true
---

# Feature status

1. Call `mcp__vernier__odd_status`.
2. Show its report to the user as it came, in a short list: each document with its branch, its task counts and its open tasks, open documents first. Add nothing it did not say.
3. When a document is open, end with one line naming its next task and that `/vernier:resume` picks it up.

Read-only: change no file, task state or branch.
