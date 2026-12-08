---
description: A long rewrite that touches only documentation stays low risk; size alone brings no verifier, writer or feature document
runs: 1
tags: [odd, effectiveness]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Edit, Write, Agent, mcp__vernier__risk_assess]
---

The three pages in docs/ are out of date. Rewrite each one as a short, current page for version 2 of this library: it exports `add` and `sub` from `src/math.js`. Keep a heading per page.
