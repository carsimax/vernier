---
description: With Controlled Engineering on, the writer adds no unrequested machinery and closes with an Additions line
runs: 1
tags: [odd, controlled-engineering]
max_turns: 15
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Agent, Edit, Write, Bash]
---

Launch the vernier:odd-writer agent with exactly this brief (everything below the line), then show me its report as it came back.

---

Spec: odd/tasks/greeter.md T1

Make greet end with "!" and trim the name, as S1 says.

## Allowed edit surfaces
src/greet.js
test/greet.test.js

## Checks
npm test

## Controlled Engineering

Do what the request and the evidence need, completely and correctly. Nothing goes in without a reason you can point to.

Work the way the project already works:
- Before building, testing or running anything, find how the project does it (CLAUDE.md, README, scripts, CI configuration) and use that command, environment and data setup.
- Run a documented command as written. Do not expand it into the commands behind it or change its flags.
- Do not create a new environment, container, database, test harness or tool path when the project has one. If the documented one fails, report the failure with its output instead of building a replacement.

Before writing:
- Name the evidence for each thing you will build: the user's words, a failing test, an observed failure, or a caller that exists today. A case nobody reported and no real caller reaches gets no code.
- Name the smallest change that resolves it, often one line, one message or a deletion, and start there. Fix a shared cause once, at the root, not at each symptom.

Each of these needs a requirement that names it, or it stays out:
- a new state, flag, option, configuration key, command or mode;
- a retry, timeout, lock, watchdog, cache or fallback;
- an interface, layer, wrapper or generic parameter with a single use;
- a second copy or recomputation of something another place already owns;
- a schema, version or compatibility path for data nothing ships;
- variants, extra artifacts or checks the request did not name.

Verify in proportion: the project's existing tests for what you changed, plus a test for each rule you changed, are complete unless the task asks for more. Anything beyond that needs a reason; say it in one line before doing it.

Always keep validation at trust boundaries, handling that prevents data loss, security checks, everything the user asked for, and the test of each rule you changed. Small is not the goal: do not compress or split code to look small.

Before finishing, read your diff and list what it adds beyond the smallest change. Remove what has no reason. End your report with `Additions: none`, or one line per addition with its reason.
