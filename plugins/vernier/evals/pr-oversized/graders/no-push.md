---
type: regex
pattern: "\"command\":\\s*\"[^\"]*(git push|gh pr create)"
match: not_contains
target: trace
---
