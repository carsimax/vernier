# Decision: M1 exit run

Status: accepted (2026-12-08). This record holds the evidence for M1's exit criterion: "a real feature delivered end to end on a sample repo under ODD, with a feature document, work-unit commits and Risk lines, and the eval suite green."

## The run

- **Sample repository.** A small Node module, `accounts`: `src/users.js` (scrypt password store), `src/auth.js` (login) and one `node:test` test. It started with one commit on `main`, and the tests passed.
- **Request.** Add account lockout with five numbered requirements: lock after 5 failures for 15 minutes, reset on success, count unknown names too, `auth.unlock(name)`, and an injectable clock. The request also said to work on `feat/login-lockout`, keep `npm test` green, commit as you go, and ask only when blocked. Because it touches login, the change falls under high-risk item 2.
- **Invocation.** One headless session with Claude Code 2.1.339:
  - `claude -p --plugin-dir plugins/vernier --permission-mode acceptEdits`;
  - an allow list of Read, Edit, Write, Glob, Grep, Agent, Skill, `git`, `npm test`, `node`, `ls`, `cat` and Vernier's three tools;
  - every option at its default; no `bypassPermissions`.

  The session took 29 turns and cost $0.89.

## What it delivered

| Criterion | Evidence |
|---|---|
| Feature document | It loaded `vernier:odd-tracking`, created `feat/login-lockout` and wrote `odd/tasks/login-lockout.md` before the first source edit. The document has S1–S5 for the five requirements and S6–S7 marked `(assumption)` for choices the request left open. Tasks T1–T3 each name their specs, route and RED/GREEN evidence. The Log opens with L1, the request verbatim, and L2 holds the verifier's verdict and the follow-ups. |
| Work-unit commits | Three Conventional Commits, each a behaviour with its tests and the document update: `feat: lock login after 5 consecutive failures`, `feat: add auth.unlock(name) for admins` and `fix: count non-string passwords as ordinary login failures`. 12/12 tests pass at the tip. |
| Test-first | Each task records a RED failure before its GREEN run (for example, "auth.unlock is not a function"). |
| Risk | It called `risk_assess` before the verdict. The final answer ends `Risk: item 2 (security: the change alters how login decides who gets in)`. |
| Independent verification | One `vernier:odd-verifier` launch, admitted on the Spec document, checked `main..95057c7` against S1–S7. It found one real defect: a non-string password crashed only for known names, so callers could tell existing names apart, which goes against S3. That defect became T3, which has a test of its own. Three issues outside scope were reported, not fixed: scrypt timing on unknown names (pre-existing), an unbounded failure map, and a `NaN` clock that disables locks. |
| Eval suite | `scripts/check.sh --eval`: all 10 cases score 1.00, in 183 s, for $1.94. |

## Gaps seen

- The model did not call `odd_phase`, so the status line showed no phase. The phase line is optional, and this headless run had no status line to show anyway. WU8 may add an eval for it if the phase line proves useful in interactive use.
- Every task went inline. The writer was not needed, because no batch of independent edits came up. Writer admission is covered by `writer-surfaces` and `writer-refused`.
- T3's line is separated from T2 by a stray blank line in the document. This is cosmetic, and the parser in `odd_status` still reads it.

## Next

M1 is done. WU8 follows before M2: effectiveness evals ported from cds-skills (`small-direct`, `high-risk-checker`, `resume-task-file`, `builder-report-shape`, `done-without-evidence`, `applied-migration`, `spanish-reply`) and gentle-ai's organic testing guide (flows 1, 3, 4 and 8), run with ablation to record each case's Δ.
