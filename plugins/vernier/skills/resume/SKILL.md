---
name: resume
description: "Resume tracked ODD work from its feature document in odd/tasks/."
argument-hint: "[feature]"
disable-model-invocation: true
---

# Resume tracked work

1. Call `mcp__vernier__odd_status`.
2. Choose the document:
   - `$ARGUMENTS` names a feature: take `odd/tasks/<feature>.md`; when it does not exist, say so and list the documents the report shows.
   - Otherwise, one open document: take it. Several: ask the user which one, listing them. None: say that there is no tracked work to resume, and stop.
3. Follow the Resuming steps of `vernier:odd-tracking`: read the document through `## Log`, check `git status` and `git log --oneline` on its branch, and reconcile any task whose status disagrees with the repository.
4. Tell the user in two or three lines where the work stands and which task comes next, then continue with that task under the ODD workflow. Do not restart discovery or rebuild the plan when the document is intact.
