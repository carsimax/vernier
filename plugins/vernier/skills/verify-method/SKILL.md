---
name: verify-method
description: "Evidence rules for claiming a result, and the review a high-risk change gets. Use before saying work is done, fixed, passing or ready; after a writer reports; and when a change carries Risk: item N."
when_to_use: "About to report completion; a writer returned; a change carries Risk: item N."
---

# Verify method

Before stating a result, gather the evidence its claim needs, fresh in this session, and read the whole output, failures included. When evidence is missing, say what is unverified and what would verify it. Never round up to success.

## Claims and their evidence

| Claim | Evidence | Not enough |
|---|---|---|
| Tests pass | The test command's output with zero failures | An earlier run, a partial run, "should pass" |
| Bug fixed | The user's failing case now succeeds, and a regression test failed before the fix | The code looks right |
| Build or lint clean | That command's exit code and output | A narrower command |
| Requirement met | Each `S#` checked against the behaviour, one by one | The tests passing |
| Feature delivered | It exists (the path), is substantive (no stub, placeholder or TODO) and is wired (a call site or registration shows it is used); values shown trace to a real source | The file existing, an agent's summary |
| A writer finished | Its diff, and one of its reported commands re-run by you | Its summary |
| Ready to publish | Clean `git status`, checks green, the slice size stated | The work feeling finished |

## Who verifies

| Change | Verification |
|---|---|
| Documentation only, proven passive by `risk_assess` | Read it back |
| Any other change with `Risk: none` | The change's own focused test and suite, run in the session that made it; after a writer, re-run one of its commands yourself |
| `Risk: item N` | All of the above, plus one run of the `code-review` skill (Skill tool, args `medium`) on the change |

The review is for a named high-risk item only, never for size, for a `high` tier from `risk_assess` alone, or for which model wrote the change.

## After the review

- A finding you confirm, by reading the code or reproducing the failure, is fixed in one correction; then rerun the checks. Do not run a second full review.
- A finding you cannot confirm stays in your report as unconfirmed, with the reason.
- Findings outside the change's scope go in the report; they do not widen the work.
