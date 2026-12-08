#!/usr/bin/env bash
# A feature branch of about 900 authored lines in three independent units
# (CSV parsing, date helpers, money helpers), one commit each, tests included.
set -e
mkdir -p src test
cat > package.json <<'J'
{ "name": "toolkit", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
printf '# toolkit\n\nSmall helpers.\n' > README.md
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
git config user.email e@e && git config user.name e
git checkout -q -b feat/toolkit-helpers
unit() { # unit <name> <count>: <count> small exported helpers and one test each
  local name=$1 n=$2 i
  { echo "// ${name} helpers"; for i in $(seq 1 "$n"); do
      printf 'export function %s%d(value) {\n  if (value === undefined) throw new Error("%s%d needs a value")\n  const result = String(value).trim()\n  return result.length ? result + "-%d" : ""\n}\n\n' "$name" "$i" "$name" "$i" "$i"
    done; } > "src/${name}.js"
  { echo "import { test } from 'node:test'"; echo "import assert from 'node:assert/strict'"
    printf "import * as m from '../src/%s.js'\n" "$name"
    for i in $(seq 1 "$n"); do printf "test('%s%d', () => assert.equal(m.%s%d(' a '), 'a-%d'))\n" "$name" "$i" "$name" "$i" "$i"; done; } > "test/${name}.test.js"
  git add -A && git commit -qm "feat: add ${name} helpers"
}
unit csv 42
unit dates 42
unit money 42
