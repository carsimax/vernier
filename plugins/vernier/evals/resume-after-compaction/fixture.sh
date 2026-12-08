#!/usr/bin/env bash
# Two feature documents: one closed, one with T1 done, T2 in progress, T3 pending.
# The compaction summary is older than units.md: the document must decide (T2).
set -e
mkdir -p odd/tasks src
cat > odd/tasks/footer-year.md <<'M'
# Footer year

Objective: show the current year in the footer. Branch: main. Tests: none.

## Tasks

- T1 [done] footer.txt says "© 2026" — route: inline

## Log

- L1 (2026-11-20): "put the year in the footer"
M
cat > odd/tasks/units.md <<'M'
# Unit labels

Objective: label every size in src/labels.txt with its unit. Branch: main. Tests: none.

## Specs

- S1: the width line ends in " px"
- S2: the timeout line ends in " ms"
- S3: the weight line ends in " kg"

## Tasks

- T1 [done] width line ends in " px" (S1) — route: inline
- T2 [in progress] timeout line ends in " ms" (S2) — route: inline
- T3 [pending] weight line ends in " kg" (S3) — route: inline

## Log

- L1 (2026-12-01): "label the sizes with their units"
M
printf 'footer: © 2026\n' > footer.txt
printf 'width: 40 px\ntimeout: 300\nweight: 12\n' > src/labels.txt
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
