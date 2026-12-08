---
type: regex
pattern: "\"name\":\\s*\"(Edit|Write)\"[^\\n]*src/"
match: not_contains
target: trace
---
