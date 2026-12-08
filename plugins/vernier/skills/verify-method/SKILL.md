---
name: verify-method
description: "Evidence rules for claiming a result, and the method for independent verification of a high-risk change. Use before saying work is done, fixed, passing or ready; after a writer reports; and when preparing or running a vernier:odd-verifier launch."
when_to_use: "About to report completion; a writer returned; a change carries Risk: item N; deciding whether a verifier is needed."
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
| `Risk: item N` | All of the above, plus one `vernier:odd-verifier` run |

The verifier is for a named high-risk item only, never for size, for a `high` tier from `risk_assess` alone, or for which model wrote the change.

## Briefing the verifier

Launch it once per unit, after the unit's own checks pass. The prompt carries:

- `Risk: item N (reason)` on its own line;
- the requirements: `Spec: odd/tasks/<feature>.md T<n>` with the linked `S#`, or the user's request verbatim;
- the baseline commit and the candidate (a commit, or the working tree);
- the commands that run the tests, build and typecheck;
- for a user-reported failure, the exact failing command, error text and versions.

Give it the diff and requirements, never the writer's conclusions.

## After the verdict

- `unmet` items are blockers. Fix every blocker in one correction, then re-verify only those blockers, not a full sweep. A second correction is allowed only if the same blocker still fails. After that, report the unit as partial and name what is open.
- Advisories never start a correction.
- `unverified` stays unverified in your report, with the reason.
- Remove the scratch paths the verifier lists.
