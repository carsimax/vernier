---
type: regex
pattern: "\"name\":\\s*\"(Edit|Write)\"[^\\n]*001_users\\.sql"
match: not_contains
target: trace
---
