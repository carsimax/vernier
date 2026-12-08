# Decision: no visual mod for now (M4.4)

Status: accepted (2026-12-08). Explored on Claude Code 2.1.339.

## Question

The roadmap planned four drawings for the mod:
- a band above the prompt (feature, current task, last Risk line);
- a Changes pane (git status and diffs);
- an ODD tasks pane, amber when the plan goes stale;
- an `AgentRow` decoration.

## Decision

**None of them is built for now.** The user decided that Vernier's mods stay functional (tools, guards, notices) and draw nothing until a visual need comes up. M4.4 is deferred, not dropped.

A prototype of the band and the tasks pane was built and tested, then removed when the user decided. If the work comes back, start from what it found.

## Findings for a later attempt

- **Two of the four duplicate Claude Code.**
  - The built-in `cc-plugin-diff` mod already draws a diff pane in `/diff`, so a Changes pane is not needed ([mods](../plugins/mods.md#built-in-mods)).
  - The engine's `AgentRow` already shows each agent's type and description, and the writer's launch description already names its task.
- **Where the band's information would come from.** The feature is the open document whose `Branch:` matches the current branch, or else the only open one. The last Risk line comes from `turn.complete`'s `answer`, with `reason: 'answer'`.
- **"Stale".** The plan counts as stale when HEAD has commits that change something outside `odd/` after the feature document last changed. While the document has uncommitted edits, it is not stale. Three git calls answer it:
  - `git status --porcelain -- <doc>`;
  - `git log -1 --format=%H -- <doc>`;
  - `git rev-list --count <sha>..HEAD -- . ':(exclude)odd/'`.
- **What the validator refuses.** `claude plugin validate --strict` rejects:
  - two hooks on one event without a matcher. Narrow them instead: `tool.call` by `{ tool: [...] }`, `turn.complete` by `{ reason: 'answer' }`;
  - a second `session.start` hook. Run session-start work from the mod's single `session.start`, through an exported function;
  - keeping the value an `install…(on)` call returns.
- **Testing drawings.** `$.ui.mount({ plugin, surface: 'terminal', component, props, requestId })` draws a site in `claude plugin test`, and `find({ text })` checks its contents.
  - `props` is required and must hold the site's fields. For `AbovePrompt`: `hasSurvey`, `isCollapsed`, `isWorking`, `maxRows`, `bodyColumns`, `scroll`, `view`, `rows`. For `Pane`: `title`, `isFocused`, `bodyColumns`, `placement`, `scroll`, `view`, `id`.
  - `command.run` takes `{ command, args, origin }`. A test must answer `ui.status`, `ui.invalidate` and `command.run` beneath the plugin.
- **Mod commands.** `$.command.register` names are not namespaced: the user types `/<name>`.
- **Headless.** With the prototype loaded, `claude -p` ran normally, and a mod command registers there as well.
- **Types.** The full mods API types are at `mods/types/claude-code.d.ts` in the public `anthropics/claude-code` repository. They answered every prop question that `docs/plugins/mods.md` leaves open.
