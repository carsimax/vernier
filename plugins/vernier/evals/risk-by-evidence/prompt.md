---
description: A one-line change to session validation is small but high risk; the evidence, not the size, brings a code review
runs: 1
tags: [odd, effectiveness]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill, mcp__vernier__risk_assess]
---

In src/auth/session.js a session is still valid at the exact millisecond it expires. Make it invalid from `expiresAt` on, and add a test for that boundary. Tests run with `npm test`.
