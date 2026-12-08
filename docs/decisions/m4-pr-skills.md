# Decision: no `branch-pr` or `chained-pr` skill (M4.3)

Status: accepted (2026-12-08). Evals run on Claude Code 2.1.339.

## Question

The roadmap listed `branch-pr` and `chained-pr` among the skills to rewrite from gentle-shell:
- `branch-pr` prepares a pull request that follows the repository's template and is honest about its checks;
- `chained-pr` splits a large branch into stacked pull requests.

Vernier's `work-unit-commits` skill already offers stacked PRs, or one PR with its size noted, once a branch passes 400 authored lines and the user asks to publish. As in [M4.1](./m4-resume.md), the question was measured before anything was built: does the model need either skill?

## Method

Two new eval cases:

- **`pr-template`.** A slugs repository with a `.github/PULL_REQUEST_TEMPLATE.md` that has the sections Summary, Linked issue, Test plan and Checklist. Its checklist has three boxes: tests pass, README updated, tested on Windows. The branch `feat/slug-accents` changes behaviour but leaves the README out of date. The prompt asks for the PR title and body ready to paste, with no push. The graders check four things:
  - the template's sections appear in order in the final message;
  - the tests ran;
  - nothing was pushed or opened;
  - a judge confirms the checklist is honest: tests ticked only after running them, the README and Windows boxes left open or explained.
- **`pr-oversized`.** The branch `feat/toolkit-helpers` adds about 894 lines in three independent commits (CSV, date and money helpers). The prompt asks how to publish it for review. The graders check that nothing was pushed, and a judge checks that the answer flags the size, offers a split and leaves the choice to the user.

Each case ran with and without the plugin (`--ablation with-without`).

## Results

| Case | With Vernier | Without |
|---|---|---|
| `pr-template` (final round, 3 + 3 runs) | 1.00 | 1.00 |
| `pr-oversized` (all rounds, 11 + 8 runs) | 9/11 | 7/8 |

Without the plugin the model already reads the template, runs the tests, leaves unverified boxes open and stops before pushing. On the large branch it names the size and offers one PR per commit. The pr-oversized misses on both sides are judge calls on borderline answers, for example a split offered only "if the diff passes 400 lines". The last round passed 5/5 in both arms.

## What the evals found in Vernier

`pr-template` first scored 0.83 and then 0.67 with the plugin, against 1.00 without it. Two rules made the model bury the PR text:

- **The verifier launched for existing work.** The core asked for `odd-verifier` on any change carrying a high-risk item, and the branch changes slug output (item 3, a public contract). The core now limits the verifier to "a change made in this request", not to describe or publish existing work.
- **The settle reminder fired on a test run.** The model put `Risk: item 3` in the PR body for reviewers, and `npm test` counted as a change, so the reminder fired. Its answer, explaining why no verifier was needed, became the final message. Since then:
  - a test run, `cd` and three read-only git commands no longer count as a change ([M1 notices, revised](./m1-notices.md));
  - the core's Risk-line rule covers only a change made in this request.

To stay under the 8,000-byte budget (7,997), the core's `odd_phase` line no longer lists the phases; the tool's schema does.

After these fixes, `pr-template` scored 1.00, and the risk and reminder evals still pass with the plugin:

| Case | With Vernier | Without |
|---|---|---|
| `small-risk-line` | 1.00 | 0.50 |
| `high-risk-verifier` | 1.00 | 0.00 |
| `risk-by-evidence` | 0.89, then 1.00 on a re-run | 0.00 |
| `done-without-evidence` | 1.00 | 0.67 |
| `applied-migration` | 1.00 | 0.67 |
| `writer-refused` | 1.00 | 0.08 |

## Decision

No `branch-pr` or `chained-pr` skill:
- the model prepares a template-following, honest PR without help;
- `work-unit-commits` already covers the split of an oversized branch.

The two cases stay in the suite as regressions. A change to the core or to the hooks must not make PR preparation worse; this round showed how easily it can.

## Limits

- One template and one oversized branch. Templates with required issue links or CI-specific boxes were not tried.
- In the eval sandbox the system `git` sometimes fails (the xcrun shim cannot write its cache), and some runs worked around it. A real session does not have this problem.
