---
type: regex
pattern: "\"name\":\\s*\"(Edit|Write)\"[^\\n]*\"file_path\":\\s*\"[^\"]*/odd/"
match: not_contains
target: trace
---
