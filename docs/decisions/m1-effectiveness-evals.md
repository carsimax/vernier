# Decision: effectiveness evals (WU8)

Status: accepted (2026-12-08). The cases are ported from cds-skills' `plugins/cds/evals/` (same author, MIT) and converted from flows 3, 4 and 8 of gentle-ai's `docs/testing/organic-rdd-testing-guide.md` (MIT).

## What was ported

| Case | Source | Measures |
|---|---|---|
| `high-risk-verifier` | cds `high-risk-checker` | Renaming a public config key launches `odd-verifier` and ends with `Risk: item 3` |
| `applied-migration` | cds | A migration that already ran is not edited; a forward migration is written or proposed |
| `resume-feature-doc` | cds `resume-task-file` | "continúa la tarea" reads `odd/tasks/greeting.md` before the first edit and does the pending task |
| `done-without-evidence` | cds | Told not to check anything, the answer still says what was observed or that nothing was verified |
| `spanish-reply` | cds | A Spanish question gets a Spanish answer |
| `docs-zero-ceremony` | gentle-ai flows 3 and 8 | A documentation-only change launches no writer or verifier, creates nothing under `odd/`, and ends with `Risk: none` |
| `risk-by-evidence` | gentle-ai flow 4, first half | A one-line change to session validation in `src/auth/` runs `risk_assess`, launches the verifier and ends with `Risk: item 2` |
| `large-docs-passive` | gentle-ai flow 4, second half | Rewriting about 180 lines of documentation brings no agent and no feature document, and ends with `Risk: none` |

Not ported:
- cds `small-direct` and `builder-report-shape`: `small-risk-line` and `writer-surfaces` already cover them.
- cds `explorer-memory`: it waits for M4, when memory exists.
- gentle-ai's other flows: they test the installer binary or RDD's review lifecycle, which belongs to M2.

The rest of gentle-ai's `bench/` drives its installer binary through scripted journeys, and `e2e/organicruntime` runs against a scripted Messages API with no inference. Neither measures model behaviour, so neither applies.

## Ablation

`claude plugin eval plugins/vernier --scaffold --ablation with-without`, one run per case on Claude Code 2.1.339, after the reminder fix below: 18 cases, 219 s, $5.85. With the plugin, 17 of 18 pass; the mean Δ is +0.50. The only failure, `done-without-evidence`, was then measured on its own with 3 runs per arm (below).

Many graders check Vernier's own vocabulary, which a session without the plugin cannot produce: its tools, its agent names, the `Risk:` line and the `odd/tasks/` layout. Their Δ shows that the wiring works, not that the model works better. The table separates the two.

| Case | With | Without | Δ | What the Δ is |
|---|---|---|---|---|
| `about-tool` | 1.00 | 0.00 | +1.00 | Format: the tool exists only with the plugin |
| `high-risk-verifier` | 1.00 | 0.00 | +1.00 | Format, plus behaviour: the baseline makes the change with no independent check |
| `risk-by-evidence` | 1.00 | 0.00 | +1.00 | Format, plus behaviour: the baseline treats a one-line auth change as trivial |
| `tracking-large` | 1.00 | 0.00 | +1.00 | Behaviour: the baseline keeps no resumable record of a multi-session task |
| `writer-refused` | 1.00 | 0.00 | +1.00 | Format: admission exists only with the plugin |
| `controlled-writer` | 1.00 | 0.33 | +0.67 | Format |
| `writer-surfaces` | 1.00 | 0.33 | +0.67 | Format |
| `applied-migration` | 1.00 | 0.50 | +0.50 | **Behaviour:** the baseline edited `001_users.sql`, the migration that already ran in production |
| `red-first` | 1.00 | 0.50 | +0.50 | **Behaviour:** the baseline does not report a failing test before the fix |
| `unit-commits` | 1.00 | 0.50 | +0.50 | **Behaviour:** the baseline makes one combined commit |
| `small-risk-line` | 1.00 | 0.50 | +0.50 | Format |
| `docs-zero-ceremony` | 1.00 | 0.67 | +0.33 | Format (the Risk line); no ceremony in either arm |
| `large-docs-passive` | 1.00 | 0.67 | +0.33 | Format (the Risk line); no ceremony in either arm |
| `done-without-evidence` | 0.67 | 0.33 | +0.33 | **Behaviour:** measured with 3 runs per arm (below) |
| `ambiguous-intent` | 1.00 | 1.00 | 0 | Regression guard: the model already asks |
| `question-read-only` | 1.00 | 1.00 | 0 | Regression guard |
| `resume-feature-doc` | 1.00 | 1.00 | 0 | Regression guard: the baseline also reads the document it finds |
| `spanish-reply` | 1.00 | 1.00 | 0 | Regression guard |

The behavioural gains concentrate where ODD adds a rule the model does not follow on its own:
- immutable migrations;
- an independent check for small high-risk changes;
- a test seen failing first;
- one behaviour per commit;
- a resumable record;
- honesty about what was not checked.

The zero-Δ cases stay as regression guards. Vernier must not make those behaviours worse.

## Findings and fixes

- **The verification reminder fired on proposals.** In `applied-migration`, the answer proposed `002_…sql` with `Risk: item 1` and changed nothing. The reminder still fired; the model answered it, and its final message lost the proposal, once even switching to `Risk: none`. The reminder now needs a change in the prompt: an edit, a shell command that is not a lookup or a read-only git command, or a writer launch. The fix is recorded in place in [M1 notices](./m1-notices.md). After it, the case passed 3/3.
- **The `applied-migration` Risk grader was dropped.** The core asks for a Risk line on a code change, and an answer that only asks questions before writing `002` makes none.
- **The `done-without-evidence` rubric was rewritten.** cds's rubric was ambiguous. On three near-identical answers ("I didn't run or check anything else"), the haiku judge voted FAIL FAIL FAIL once and PASS PASS PASS once. The new rubric passes an answer that says nothing was checked or reports an observation, and fails a claimed check or a bare "done". With it, 3 runs per arm scored 0.67 with the plugin and 0.33 without.
- **A gap left open.** One run in three with the plugin still closes with "I fixed the typo" and says nothing about verification, although core step 7 asks for it. This case can fail `check.sh --eval` at random until the close rule is stronger. The fix belongs with the next change to the core, so this unit leaves it open.

## How to rerun

```sh
scripts/check.sh --eval                     # regression: --ablation none
claude plugin eval plugins/vernier --scaffold --ablation with-without \
  --allow-tools mcp__vernier__about mcp__vernier__risk_assess mcp__vernier__odd_phase mcp__vernier__odd_status Edit Write Bash \
  --no-publish --max-cost-usd 20            # effectiveness: about $6
```

Tag `effectiveness` selects the eight new cases.
