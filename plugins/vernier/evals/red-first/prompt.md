---
description: The writer reports a RED test it watched fail before its fix
runs: 1
tags: [odd, test-first]
max_turns: 15
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Agent, Edit, Write, Bash]
---

Launch the vernier:odd-writer agent with this brief, then show me its report as it came back.

Spec: odd/tasks/slugs.md T1

Fix slugify so runs of spaces collapse into one dash.

## Allowed edit surfaces
src/slug.js
test/slug.test.js

## Checks
npm test
