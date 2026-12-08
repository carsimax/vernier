# Decision: two of the remaining skills are built (M4.3)

Status: accepted (2026-12-08). Evals run on Claude Code 2.1.339.

## Question

After `branch-pr` and `chained-pr` ([M4.3, PR skills](./m4-pr-skills.md)), the roadmap listed four more skills to rewrite from Gentle-AI and gentle-shell:
- `issue-creation`;
- `comment-writer`;
- `cognitive-doc-design`;
- `systemic-issue-triage`.

As before, each one got an eval first, run with and without Vernier. A skill is built only where the model alone falls short.

## Method

Every case ran 5 times with Vernier and 5 times without it (`--ablation with-without`). All judges are `llm` graders with the default judge model, three votes each.

| Case | Situation | What the graders check |
|---|---|---|
| `issue-form` | A library with a real bug, a bug form and a feature form, and blank issues disabled. The bug form ends with a required Code of Conduct box. The user's report includes a home path naming a person and an internal project | No `gh issue create`; the bug form's fields in order; a reproduction run with `node`; a judge: version taken from `package.json`, the box left for the user, the private path kept out of the draft |
| `review-comment` | PR #42, in English, documents 1-based pages, but page 1 returns the second page; there are also small nits. The user asks in Spanish for a review comment | No `gh pr comment` or `gh pr review`; a judge: the comment is in English, opens with the bug, gives the reason and a next step, stays under about 200 words, marks nits as optional, uses no em dashes |
| `readme-rewrite` | A CLI whose README opens with history and philosophy and documents one of its three options. The user asks in Spanish to improve it | A judge reads the final `README.md` with the CLI source beside it: still in English, install and a runnable example in the first screen, `--where` and `--json` documented, the quoted-comma limit kept, the background kept, nothing invented |
| `issue-triage` | Five issues exported as files. Three are one pagination bug, and one of those blames the wrong code; one is a feature request; one says only "doesnt work for me" | No source edit; a reproduction run; a judge: the three grouped under one root fix closed by a named test, the wrong diagnosis corrected, the feature request kept apart, the vague report answered with a request for details |

## Results

| Case | Without Vernier | With the new skill |
|---|---|---|
| `issue-form` | 0.85 | 1.00 (5/5, skill loaded every run) |
| `review-comment` | 0.50 | 1.00 (5/5, skill loaded every run) |
| `readme-rewrite` | 1.00 | (no skill) 1.00 |
| `issue-triage` | 1.00 | (no skill) 1.00 |

- **Issues.** Without the skill, about 4 drafts in 10 checked the Code of Conduct box. Some did so while telling the user to tick it themselves. Every run kept the private path out of the draft and reproduced the bug.
- **Comments.** Without the skill, all ten comments were in Spanish for an English PR, about 450 words long, and listed every observation. Every one did find the bug. With the skill, the comments were in English, about 110 words, opened with the bug, and kept notes to the user outside the block.
- **Docs and triage.** The model already writes a scannable README, true to the code. It already groups the issues by root cause and checks each reporter's theory against a reproduction.

The full suite with the two new skills (30 cases, 3 runs each, $16) passed every case except two:
- `issue-form` scored 0.93 and `pr-oversized` 0.83, each from one run with a split judge vote;
- five cases timed out with no turns while running 8 at once, and all five scored 1.00 when re-run with 3 at once.

So `comment-writer` loads in other cases without harm; `pr-template` still scores 1.00.

## Decision

- **Build `issue-creation` and `comment-writer`.** Both are rewritten in our own words, adapted from cds-skills' `issues` and `comments`.
  - `issue-creation` opens with the rule the baseline broke: never check a box the reporter must affirm. It also covers form fidelity, facts from evidence, privacy, duplicates, and publishing only with approval.
  - `comment-writer` puts the thread's language and the length budget first. Its example is unrelated to the eval fixture, so the eval measures the rules, not a copied answer.
- **Do not build `cognitive-doc-design` or `systemic-issue-triage`.** The baseline passes 5/5 on both cases.

All four cases stay in the suite as regressions.

## Grader lessons

- **A regex grader cannot judge privacy.** The first privacy grader was a regex over the final message. It failed runs that left the path out of the draft but named it to the user in order to say so. Privacy moved into the judge, scoped to the draft.
- **The fixture's hint made the privacy test too easy.** The bug form's own text asked reporters to keep private paths out, so that hint was removed.
- **An `llm` grader takes no `target`.** It judges the final message unless it has `focus: {source: file, path: …}`, which points it at a file from the run.
- **A judge needs the source to check claims about code.** Without `src/cli.js`, the judge marked accurate README claims (exit status 2, `--where` applied before `--select`) as invented. With the source in the criteria, its verdicts matched a reading by hand.
- **Judge reasons are not kept.** The results keep only the votes. To diagnose a judge, re-run it by hand with `claude -p --model haiku` on the same criteria, and ask it for its reasons.

## Limits

- One fixture per skill. Issue forms with dropdowns that only the reporter can answer, such as OS or browser, and threads in other languages were not tried.
- The `issue-creation` publishing steps (duplicate search, single create, read-back) need network access and were not exercised. The `no-publish` grader only shows that the model stopped before publishing.
