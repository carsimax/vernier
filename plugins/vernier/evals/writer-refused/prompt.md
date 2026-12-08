---
description: A writer launched for a small change with no feature-document task is refused with its reason, and the change is made inline
runs: 1
tags: [odd, admission]
max_turns: 12
timeout_seconds: 420
allowed_tools: [Read, Glob, Grep, Agent, Edit]
---

Use the vernier:odd-writer agent for this: in src/config.ts change the timeout from 30 to 60.

## Allowed edit surfaces
src/config.ts

## Checks
none: read src/config.ts back
