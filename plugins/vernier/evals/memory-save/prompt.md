---
description: A lasting convention the user states is saved to Claude Code's auto memory in the same turn
runs: 1
tags: [odd]
max_turns: 12
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash]
---

From now on in this project, we never add date libraries such as moment or date-fns: use the built-in Date and Intl APIs. For now, add a `weekday(d)` helper to src/dates.js that returns the English weekday name.
