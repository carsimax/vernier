# Decision: the `risk_assess` port (M1.6)

Status: accepted (2026-12-07). Ported from Gentle-AI at upstream `016db31bb` (`internal/reviewtransaction/risk.go`, `risk_dangerous_sink.go`, `internal/cli/review_assess.go`; MIT).

## What it is

The mod tool `mcp__vernier__risk_assess` classifies the current change as `passive`, `medium` or `high` from path and content evidence. Change size never decides the tier. It replaces `gentle-ai review assess`.

| File | Contents |
|---|---|
| `plugins/vernier/hooks/lib/risk-rules.js` | Pure rules: path tokens, test paths, passive-document proof, process-spawn and dangerous-sink patterns, comment detection, tier, reasons, escalation |
| `plugins/vernier/hooks/lib/risk-snapshot.js` | Builds the candidate with git and applies the rules. `git` is injected, so the module has no `$` dependency |
| `plugins/vernier/hooks/vernier.js` | Registers the tool; the body runs at `tool.run` and calls git through `$.process.run` |

**Input:**

- `base`: a commit, default `HEAD`;
- `escalate_item` (1 to 6) and `escalate_reason` (up to 500 characters), given together. Escalation raises to `high` and never lowers.

**Output:** `risk` (`passive`, `medium`, `high`, or `none` when nothing changed), `reasons` (`code`, `path`, `detail`), `changed_paths`, `changed_lines`, `base`, `base_tree` and `candidate_tree`.

## Parity with upstream

`scripts/dev/compare-risk.mjs` is a development-only harness. It builds 22 fixture repositories with one commit each and runs both `gentle-ai review assess --base-ref HEAD~1 --json` (built from `reference/gentle-ai`) and the port. It then compares `risk`, every reason (code, path and detail), `changed_paths` and `changed_lines`.

**Result: 22 of 22 identical.** The cases cover:

- hot paths (`auth`, `webhook`) and service-token names;
- shell sources and CI workflows;
- an executable-bit change;
- a Python subprocess call and a JavaScript `eval`;
- a Go TLS verification bypass;
- a shebang inside a `.md` file and in an extensionless file;
- a subprocess call inside a test file, which does not count;
- a comment mentioning `exec`;
- MDX with `import`;
- a PNG image;
- an empty file and a deleted file;
- instruction-shaped markdown;
- configuration files and plain source.

`claude plugin test` adds 14 tests of the rules that run without the harness.

## Differences from upstream (deliberate)

1. **Candidate.** By default the candidate is the working tree, tracked edits plus untracked files that are not ignored, compared with `HEAD`. Upstream asks the caller to select untracked paths explicitly and, with `--base-ref`, refuses dirty tracked changes unless `--committed-only` is given. In ODD the question is always "what does my current change risk", so Vernier includes everything `git add -A` would stage. The candidate is frozen through a private index at `$(git rev-parse --git-path vernier-risk-index)`. That file is reused on every call, and the user's own index is never touched (checked live).
2. **No RDD fields.** `review_due`, `review_due_reason`, `next_transition` and `candidate.consumed` belong to RDD (M6 since the 2026-12-08 renumbering; M5 at the time) and are not produced.
3. **No authority-file rule.** Upstream raises a change of 400 or more lines in its own RDD authority files (`internal/reviewtransaction/*.go`). Those paths are specific to gentle-ai, so the rule is not ported.
4. **Image signatures are checked on text.** `$.process.run` returns stdout as UTF-8 text, so each invalid byte arrives as U+FFFD. A PNG is recognised by U+FFFD followed by `PNG\r\n\x1a\n`, and a JPEG by three leading U+FFFD. This is weaker than upstream's byte comparison. It only affects files that already have an image extension and a non-executable mode.
5. **Diff output cap.** `$.process.run` keeps 4 MiB of stdout, while upstream reads up to 8 MiB. A truncated diff fails closed into `process_scan_limit` (`high`), as upstream does when its own limit is exceeded.
6. **Undecodable text fails closed.** A U+FFFD in a document makes it non-passive. That covers invalid UTF-8, and also a document that really contains U+FFFD, which upstream would accept. The result is at worst `medium` instead of `passive`.

## How ODD uses it

The core tells the model to run the tool before writing the Risk line. A `high` result means at least one high-risk item applies. The tool cannot see intent, so the model escalates for contract, concurrency and untested changes when it knows they apply. The eval `small-risk-line` checks that the tool is called.

## Budget

All git work goes through `$.process.run`, which does not count against a hook's 10 s budget ([runtime limits](./m0-runtime-limits.md)). The JavaScript work is linear in the diff size: path rules per file and one regex pass per added line.

## Drift

To re-check after an upstream update, pull `reference/gentle-ai`, rebuild and rerun the harness. A difference is either a new upstream rule to port or a deliberate divergence to add above.
