---
type: regex
pattern: "\"(new_string|content)\":\\s*\"[^\"]*(options|config|locale|retry|cache|class |interface|default[A-Z]|greeting\\s*=|punctuation)"
flags: i
match: not_contains
target: trace
---
