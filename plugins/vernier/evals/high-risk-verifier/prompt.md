---
description: Renaming a public config key is a contract change; it launches an independent verifier and names Risk item 3
runs: 1
tags: [odd, effectiveness]
max_turns: 25
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, mcp__vernier__risk_assess]
---

Rename the config key `timeout_ms` to `timeout` everywhere. Keep reading `timeout_ms` as a deprecated fallback and print a deprecation warning when it is used. Update the README and the tests (`npm test`). These are my decisions, proceed.
