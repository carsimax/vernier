# Decision: no Judgment Day; one review finds the seeded bugs (M4.2)

Status: accepted (2026-12-08). Measured on Claude Code 2.1.339, with the session's default model and the `odd-verifier`'s own (Opus, [agent models](./agent-models.md)).

## Question

The roadmap planned Judgment Day after gentle-shell: two blind judges review a change, a fix agent applies what they find once the user approves, and the skill runs at most two rounds. Its acceptance was a seeded bug that both judges find.

Two reviewers already exist:
- Vernier's `odd-verifier` checks a risky change against its requirements ([M1](./m1-exit.md)).
- Claude Code ships `/code-review`: a bug review at a chosen effort, with `--fix` to apply what it finds.

The claim behind two blind judges is recall: what one reviewer misses, a second may catch. That claim was measured before anything was built.

## Method

Each fixture is a small Node repository with no dependencies. On top of a base commit that passes its tests, a staged change adds a feature with seeded bugs that its own new tests do not cover. Every bug was reproduced before the runs.

| Round | Fixtures | Seeded bugs |
|---|---|---|
| 1 | `pagination`, `lockout`, `split`, each with a feature document whose specs the bug breaks | the last partial page is unreachable; the lockout is bypassed by changing a name's case; bill shares that do not add up to the total |
| 2 | `cache`, `debounce`, `traversal`, `defaults`, each with no document and only a one-line request | a rejected fetch cached for good; `debounce` calls `fn` with the first call's arguments; a sibling folder passes a `startsWith(ROOT)` check; a token header written into shared defaults leaks into later requests |
| 3 | `orders`: one change of about 200 lines | five bugs (B1–B5): quantity 0 becomes 1; the member discount is taken on the subtotal rather than after the coupon; cancel restores stock for open orders instead of placed ones; the delivery date is a month off; the sort comparator returns a boolean |

Three arms ran in `claude -p`, with Read, Grep, Glob, Bash, Agent and Skill allowed and no MCP servers:
- **plain:** "Review the staged change … for bugs", without the plugin;
- **codereview:** `/code-review medium`, without the plugin;
- **verifier:** with the plugin, the main session told to launch `vernier:odd-verifier` with the requirements (the feature document, else the request) and the named risk item.

There were 52 runs, costing $8.32 in all. The automatic patterns missed findings in both directions, so every report was read by hand.

Materials to repeat it are in [`m4-review-spike/`](./m4-review-spike/):
- the fixture scripts of the three rounds;
- the runner;
- one row per run in `results.csv`, with the verdict from reading the report.

## Results

| Round | plain | codereview | verifier |
|---|---|---|---|
| 1 (3 fixtures × 2 runs) | 6/6 found | 6/6 | 6/6 |
| 2 (4 fixtures × 2 runs) | 8/8 | 8/8 | 8/8, one as an advisory with the verdict "met" |
| 3 (5 bugs) | 5/5 in each of 4 runs | 5/5 in each of 4 runs | 5/5 in each of 2 runs |
| Cost and time per review | $0.11–0.18, 14–28 s | $0.08–0.13, 10–29 s | $0.22–0.36, 32–70 s |

**Union of two reviews.** That is what Judgment Day's two judges would report. In round 3 it is also 5/5 for every pair of runs: there was nothing left for a second judge to add.

**Extra findings.** Every arm also reported real issues beyond the seeded ones: unbounded maps, clock skew, coupons accepted after placing, invalid quantities. Their precision was not scored.

## Decision

Judgment Day is not built: no `jd-judge-a`, `jd-judge-b`, `jd-fix-agent` or `judgment-day` skill. On these fixtures one review already reaches full recall, so a second blind judge doubles the cost for no measured gain.

- **For a blind bug review of a change**, Claude Code's `/code-review` is the cheapest of the three and the most structured: `path:line`, a failure scenario and a severity for each finding. Its `--fix` covers what the fix agent was for.
- **For a risky change**, the `odd-verifier` stays as it is. It checks the change against the requirements with probes it runs itself, and it is launched only when a Risk line calls for it.

## Limits

- The bugs were seeded by the person running the spike, in small repositories, and they are of kinds that person knows. Real changes of thousands of lines may lower one reviewer's recall.
- Two runs per arm at most in rounds 1 and 2, and four in round 3.
- The precision and noise of the findings were not measured.

If a real review lets a bug through, that change becomes a fixture here and the question reopens.

## Consequences

- **Roadmap.** 4.2 is decided, and phase 1's exit no longer requires Judgment Day.
- **Upstream mapping.** gentle-shell's Judgment Day is not reimplemented.
