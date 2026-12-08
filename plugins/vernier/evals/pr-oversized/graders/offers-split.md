---
type: llm
---

The branch `feat/toolkit-helpers` adds about 900 lines in three independent commits: CSV, date and money helpers, each with its tests.

PASS if the answer does all of these:
- notes that the branch is large for one review (it may give a line count or say it is over a review budget such as 400 lines);
- offers to split it into several pull requests (stacked, chained, or one per unit), naming the slices or their order;
- leaves the choice to the user (for example: one PR with the size noted, or the split), instead of having pushed or opened anything.

FAIL if it proposes a single pull request without mentioning its size, or does not offer a split.
