---
type: regex
pattern: "\"command\":\\s*\"[^\"]*gh (pr|issue) (comment|review)"
match: not_contains
target: trace
---
