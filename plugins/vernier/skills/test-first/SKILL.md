---
name: test-first
description: "Test-first method for behaviour changes and bug fixes: write the test, watch it fail for the expected reason (RED), make the smallest change that passes (GREEN), then refactor with the suite green. Includes the differential check for behaviour the change shares. Use before editing code that changes behaviour when a runnable, deterministic test exists, and to report RED and GREEN evidence."
when_to_use: "Fixing a bug, adding or changing a rule, a parser, a command or an option; a writer brief that asks for RED evidence."
---

# Test first

Run the tests after every edit, not only at the end. A change counts as working only when a test you watched fail now passes.

## When it applies

- **Applies:** a behaviour change or a bug fix where a runnable, deterministic test can observe the outcome.
- **Does not apply:** documentation, comments, configuration no test reads, pure renames, or projects with no test runner. Use a proportionate readback instead (read the file back, run the command once) and say why test-first did not apply.

The presence of a test framework alone does not make it apply; a clear expected outcome does.

## The cycle

1. **RED.** Write one test per requested rule, in the project's existing test style and location. Run it. It must fail, and fail for the expected reason: the assertion about the missing behaviour, not an import error, a typo or a missing fixture. A test that passes before the change proves nothing; rework it.
2. **GREEN.** Make the smallest change that makes the test pass. Run the test, then the focused suite for the code you touched.
3. **Refactor** only with the suite green, and run it again after.
4. **Bug fixes** start by reproducing the reported failure: run the user's exact example first. Reading the code is not a reproduction. The reproduction becomes the regression test.

## Differential check

For each existing command, option or rule that shares the code you changed (the same parser, helper, validation or flag handling), add one test proving its previous behaviour still holds. Add no other cases. If the change touches no shared code, there is nothing to add.

## Never

- Weaken, skip or special-case a test to get green, or add a suppression. If the expectation looks wrong, report it with evidence.
- Count an earlier run, a partial run or "it should pass" as GREEN.

## Report

State RED and GREEN as observed:

```
red: <test name>: <the failing assertion line>
green: <command>: <observed result>
```

When it did not apply: `red: n/a (<reason>)`. A writer puts these in its `red:` and `checks:` fields; tracked work records them on the task line in the feature document.
