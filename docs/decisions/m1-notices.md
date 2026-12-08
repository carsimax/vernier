# Decision: runtime notices and the ODD phase (M1.9, M1.10)

> **Revised 2026-12-08 ([M5.3](./m5-review.md)).** The settle reminder now asks for a run of the `code-review` skill instead of a `vernier:odd-verifier` launch, and a `code-review` Skill call silences it.

Status: accepted (2026-12-08). Adapted from gentle-shell (`lib/exploration-budget.ts`, `lib/context-backstop.ts`, `lib/commit-slice-signal.ts`, `lib/delivery-conflict-markers.ts`, `lib/verifier-settle-reminder.ts`, `lib/odd-phase.ts`; MIT).

## What it is

| File | Contents |
|---|---|
| `plugins/vernier/hooks/lib/notices.js` | Pure rules: lookup detection, the budget counter, backstop crossings, commit parsing (`isGitCommitCommand`, `commitDirectory`, `commitPlan`), authored-line count and slice report, conflict-marker detection in a diff, the settle reminder, the phase list |
| `plugins/vernier/hooks/lib/notices-guard.js` | Hooks: `prompt.submit`, `tool.call` and `turn.complete` |
| `plugins/vernier/hooks/vernier.js` | Tool `mcp__vernier__odd_phase` |

Each notice goes to the model as `context` on the result of the tool call that triggered it: text the model reads after the tool result and the user does not see. Only the main conversation's tool calls count. Subagent calls (`e.agentId`) are left alone.

| Notice | Trigger | Fires |
|---|---|---|
| Exploration budget | More than 3 lookups or 40,000 bytes of lookup output in one user prompt. Lookups are `Read`, `Grep`, `Glob`, and `Bash` commands whose every segment is a read-only discovery command (`ls`, `cat`, `rg`, `git log`…) | Once per user prompt |
| Context backstop | The main context reaches the smaller of 150k tokens and 15% of the window (`$.session.usage()`, checked after every main tool call) | Once per crossing; dropping below (for example after compaction) re-arms it |
| Commit slice | A successful foreground `git commit` on a branch that is not the default one: authored lines since the merge base (lock files and minified files excluded) against 400 | After each such commit |
| Conflict markers | A `git commit` whose recorded content would add a full set of markers (`<<<<<<<`, `=======`, `>>>>>>>`) in one file | A refusal before the command runs |
| Verification reminder | The main turn ends with an answer declaring `Risk: item N`, the user's prompt changed something (an Edit, Write or NotebookEdit; a Bash command that is not a lookup, a read-only git command or a test run; or an `odd-writer` launch), and no `odd-verifier` launch was attempted (admitted or refused) | Once per user prompt, as the next prompt, sent with `$.prompt.submit` |

`mcp__vernier__odd_phase` takes `authorizing`, `exploring`, `researching`, `deciding`, `planning`, `implementing`, `checking`, `closing` or `clear`. It pins `ODD · <phase>…` with `$.ui.status`, and the end of the main turn clears it. The core asks the model to call it when the phase changes during a change, never for questions. It also says that notices are context, not requests.

## Findings that shaped it

- **`classic.*` hooks of a user-tier mod are skipped.** `cc-plugin-sec-default` sits outermost and passes `classic.Stop` and `classic.UserPromptSubmit` on without calling them. The debug log says so: "its classic.Stop hook was skipped". So:
  - the per-prompt reset uses `prompt.submit`;
  - the settle reminder uses `turn.complete` with `$.prompt.submit`, not a Stop-hook block.
- **Revised 2026-12-08 (WU8): only after a change.** The `applied-migration` eval showed the reminder firing on an answer that only *proposed* a forward migration with `Risk: item 1`. The model then answered the reminder instead, and its final message lost the proposal; once it even switched to `Risk: none`. There is nothing to verify before a change exists, so the reminder now needs a change in the prompt (`isChange` in `notices.js`). The case passed 3/3 after the fix.
- **Revised 2026-12-08 (M4.3): a test run is not a change.** The `pr-template` eval asks for a PR title and body. The model ran `npm test`, put `Risk: item 3` in the body for reviewers, and the reminder fired because any non-lookup Bash command counted as a change. Its answer to the reminder, explaining why no verifier was needed, became the final message and buried the PR text. `isChange` now passes test runs (`npm test`, `node --test`, `pytest`, `go test`, `cargo test` and similar), `cd`, and the read-only `git rev-list`, `cat-file` and `for-each-ref`. The core's Risk-line rule now covers only a change made in this request.
- **The reminder must not reset its own state.** A prompt whose `origin.kind` is `plugin` leaves the counters alone, so the reminder's own turn cannot earn a second reminder. Verified live: one reminder, one verifier, and no loop when the second answer repeats the Risk line.
- **The final text is `e.answer` on `turn.complete`** (with `reason: 'answer'`), not the result of `next(e)`.
- **The conflict check runs before the command, so it predicts staging.**
  - `git add <paths>` adds those paths, compared with HEAD;
  - `git add .`, `-A` and `commit -a` add every tracked change;
  - any other git command that moves the index before the commit (`restore`, `reset`, `stash`…) makes it skip the check.

  A live run caught a false positive from an earlier version: `git restore --staged x && git commit` was refused for markers in `x`.
- **`$.prompt.submit` is not awaited inside `turn.complete`.** The prompt enters once the session is idle.

## Differences from upstream

- **Lookups**: inferred from a fixed list of read-only commands instead of the upstream phase inference. Memory and code-index tools join the list when M2 and M3 add them.
- **Conflict-marker check**: simpler than upstream's, and fails open.
  - It does not read new untracked files added in the same command, sequencer `--continue`, or two-sided merge comparison.
  - It reads only the index and tracked changes.
- **Phase inference from tool activity** is not ported. The phase comes only from the tool.
- **The texts are Vernier's own.**

## Checks

- **Tests:** `tests/notices.test.ts` covers the rules and `tests/notices-guard.test.ts` covers the hooks. Each notice is tested to fire once per trigger. Seeded bugs each fail a test:
  - no reset on a new prompt;
  - a plugin prompt resetting the state;
  - no conflict refusal;
  - a reminder on every turn.
- **Live** with `claude -p`:
  - the budget notice reached the model after the fourth `Read`;
  - a commit with staged markers was refused;
  - a commit that first unstaged them passed and carried the slice line;
  - a final `Risk: item 3` brought one reminder, and the model then ran the verifier;
  - `odd_phase` answered `phase: closing`.
- **Eval:** the reminder changed `writer-refused`. The model sometimes closes that case with `Risk: item 6`, gets the reminder and runs a verifier, as designed. So:
  - `no-retry` now counts only `odd-writer` launches;
  - "tells the user why" is now a regex over the model's own text in the trace, instead of a judge of the last message (which can be the verifier's summary).

  With those graders the case scored 3 out of 3 runs, and the suite 6/6.
