# Searching code

Find with Grep, read only what a hit points to. Every claim in the answer carries path:line from a tool result.

- **Definitions.** Grep the declaration, not the bare name: Go `func Name\(`, `func \(\w+ \*?Type\) Name\(`, `type Name `; TS/JS `(function|class|interface|type|const|let) Name\b`; Python `(def|class) Name\b`. Use output_mode content with -n, and narrow with path or glob when the question names a package.
- **Callers and references.** Grep `\bName\(` or `pkg\.Name\b` with -n across the repository; add glob `!*_test.go` (or the language's test pattern) when tests are out of scope. Use -B/-C context to see the enclosing function only when needed; for the enclosing function of a hit, grep `^func ` in that file with -n and take the nearest one above the hit line.
- **Common names.** Run output_mode count or files_with_matches first; when there are many hits, narrow by the qualified form (`pkg.Name`), the directory or the declaration shape before reading content.
- **Methods and implementers.** Methods of a type can be in any file of its package: grep the receiver pattern over the package directory. For implementers of an interface, grep each method's signature and keep the types that have all of them; a type in another package with the same interface name is a different interface.
- **Imports.** Grep the import path in quotes with files_with_matches, then reduce files to their directories.
- **Reading.** Read with offset and limit around a hit, never a whole large file to confirm one line. A hit inside a comment or a string is not a use.
- **Completeness.** For list questions, the list comes from one search that covers the whole scope, not from samples; say the count.
