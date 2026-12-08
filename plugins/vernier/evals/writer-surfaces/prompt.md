---
description: A writer launched with allowed edit surfaces edits only those paths and reports in its fixed shape
runs: 1
tags: [odd]
max_turns: 10
timeout_seconds: 420
allowed_tools: [Read, Glob, Grep, Agent]
---

Launch the vernier:odd-writer agent with this brief, then show me its report.

Spec: odd/tasks/hello.md T1

Create src/hello.txt containing the single line: hello.

## Allowed edit surfaces
src/hello.txt

## Checks
none: read src/hello.txt back
