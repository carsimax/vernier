#!/usr/bin/env bash
set -e
mkdir -p docs src
printf 'export const add = (a, b) => a + b\nexport const sub = (a, b) => a - b\n' > src/math.js
for f in install usage faq; do
  { echo "# ${f}"; echo; for i in $(seq 1 60); do echo "Line $i of the ${f} page, which is out of date and refers to version 1."; done; } > docs/$f.md
done
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
