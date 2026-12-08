# Decision: handler time budget and file size limit (M0.3)

Status: accepted (2026-12-07). Measured on Claude Code 2.1.339 (macOS arm64), with the rules read from the type declarations that version ships (`mods/types/claude-code.d.ts`, `HookBudget`).

## Question

Does the documented 10 s per-event limit apply to the body of a registered tool? Does `$.fs` really stop at 4 MiB? M2 (memory search) and M3 (code indexing) are sized by the answers.

## Measured

| Probe | Result |
|---|---|
| Tool body that waits 2 s, 9 s, 15 s (`$.clock.sleep`) | All returned |
| Tool body that waits 40 s | Cut off: `tool.call hook skipped: ran past its 40s budget` |
| `$.fs.write` + `$.fs.read`, 1,000,000 bytes | ok |
| `$.fs.write` + `$.fs.read`, 4,194,304 bytes (exactly 4 MiB) | ok |
| `$.fs.write`, 5,000,000 bytes | Refused: `5000000 bytes is over the 4194304-byte limit` |

## How the budget works (type declarations)

- **Per-dispatch budget: 10 s, or 40 s in a build without JIT.** The build measured here has no JIT, so it showed 40 s. Builds with JIT get 10 s. **Vernier designs for 10 s.**
- **Only the hook's own time counts.** The clock stops while `next(e)` or any `$` call is in flight, `$.clock` waits excepted. `$.fs.read`, `$.process.run` (git) and `$.model.complete` cost the budget nothing. Pure JavaScript work (tokenizing, scoring, parsing) and `$.clock.sleep` count.
- **Ceiling on `$` calls:** at `tool.call`, `tool.check`, `tool.judge`, `tool.run` and `classic.PreToolUse`, a hook's `$` calls may take 20 minutes in total. That ceiling does not apply to a `tool.call` or `tool.run` hook on a tool the plugin registered itself: that hook is the tool's body. `$.process.run` keeps its own timeout (30 s default, 10 min maximum).
- **`.catch` handler:** 1 s, or 15 s without JIT.
- `next.budget.remainingMs` reads the live budget, so long work can check it and stop in time.

Two documentation errors also surfaced:

- `$.clock.now()` returns a `Promise<number>`, so it must be awaited.
- A tool registered with `$.tool.register` gets its body from **`tool.run`**, which the engine itself suggests when no hook answers (`add on("tool.run", { tool: "mcp__vernier__nap" }, …)`). `tool.run` fires after the call is allowed. A `tool.call` hook that answers without `next` replaces the call before the permission check.

## Decision

- Tool bodies run at `tool.run`.
- **Budget rule for M2 and M3:** at most 10 s of the hook's own JavaScript per call, with headroom, so **aim for under 5 s** and check `next.budget.remainingMs` in loops. I/O through `$` is free. Indexing that may exceed this is done in chunks and resumed across calls or across `$.clock.every` ticks, as roadmap M3.3 already plans.
- **File rule:** every file Vernier writes through `$.fs` stays under 4 MiB, with headroom; **shard at 3 MiB**. `$.store` has the same 4 MiB total, so it holds only small state (settings, consent, pointers), never data.
- The M2.2 target (search over 10,000 observations in under 300 ms) stays. It now has a measured ceiling: 10 s of CPU per call.
