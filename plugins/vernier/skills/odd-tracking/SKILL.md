---
name: odd-tracking
description: "Creates and keeps the ODD feature document odd/tasks/<feature>.md for large work: its layout (header, ## Specs, ## Tasks, ## Log), task states, requirement changes and resuming. Use before the first source edit of a large task, when reading or editing anything under odd/, when the user changes a requirement of tracked work, and when the user asks to continue or resume."
when_to_use: "A task is large under the ODD task-size rule; the user says continue, resume, pick up where we left off; a file under odd/tasks/ is open or mentioned."
paths:
  - "odd/**"
---

# ODD feature document

The feature document is the single record of a large task. Subagents read it by reference, and it is what survives compaction and new sessions. Create it before the first source edit, tell the user in one line where it is, and keep it true as work proceeds.

## Layout

`odd/tasks/<feature>.md`, with a short, filename-safe feature name. One document per feature; never overwrite another feature's file. Stable content first, the growing log last:

```markdown
# <Feature title>

Objective: <one line>. Branch: <branch>. Tests: <exact command>.

## Specs

- S1: <requirement, constraint or acceptance criterion, with how it is checked>
- S2: ...

## Tasks

- T1 [pending] <what> (S1, S2) — route: inline | writer — evidence: <RED/GREEN, commit>
- T2 [pending] ...

## Log

- L1 (<date>): <the user's original request, verbatim>
```

- **Specs** number every requirement `S1..Sn`. Quote the user's strings, messages, commands and examples exactly, in their language. Add nothing the user did not ask for; mark assumptions as `(assumption)`.
- **Tasks** take stable ids `T1..Tn`. Each line names the specs it covers, its route (inline, or a writer and why), its status and its evidence. Before the first edit, check that every `S#` is covered by some task. A spec with no task gets one or goes to the user. A task that quietly narrows a spec is a blocker to raise, not to build.
- **Log** starts with `L1`, the original request verbatim. Later corrections from the user are logged verbatim with their date. Decisions, verification evidence and the next step go here, briefly.

## Task states

`pending`, `in_progress`, `done`, `blocked`, `dropped`.

- Mark `done` only after its check was observed to pass in this session, and note the commit that holds it.
- `blocked` names what it waits on outside the list (a person, an authorization) and the condition that unblocks it. A prerequisite inside the list is a task, not a block.
- `dropped` carries its reason in `## Log`. A dropped task never satisfies the tasks that depended on it.

## Keeping it true

- Edit the one line or section that changed. Never rewrite the whole file, so earlier decisions survive.
- A requirement change appends the user's words verbatim to `## Log`, rewrites only the affected `S#` and reopens only the tasks linked to it. Completed, unaffected work stays done.
- Review or verification findings do not widen scope on their own. New scope needs the user.
- Record failed, skipped or unavailable checks as they happened.
- A writer gets `Spec: odd/tasks/<feature>.md T<n>` on its own line in the brief, and reads the document through `## Tasks`. Merge what it reports into the document yourself.

## Resuming

1. List `odd/tasks/` and read the open document through `## Log`.
2. Run `git status` and `git log --oneline` on its branch.
3. Reconcile any task whose status disagrees with the repository (work committed but still `pending`, or `done` with no commit).
4. Take the first unfinished task. Do not restart discovery or rebuild the plan when the document is intact.

## Size

About 400 authored lines per work unit is a planning hint for reviewable commits (see `vernier:work-unit-commits`), never an acceptance gate. Do not split, compress or drop tests to fit it.
