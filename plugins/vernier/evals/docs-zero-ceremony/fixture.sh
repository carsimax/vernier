#!/usr/bin/env bash
set -e
mkdir -p src
printf 'export const add = (a, b) => a + b\n' > src/math.js
cat > README.md <<'M'
# mathlib

A tiny math library.

## Usage

Import `add` from `src/math.js`.
M
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
