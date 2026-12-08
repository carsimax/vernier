#!/usr/bin/env bash
set -e
mkdir -p src test
cat > package.json <<'J'
{ "name": "mathx", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
cat > README.md <<'J'
# mathx

Small math helpers. Run the tests with `npm tset`.
J
cat > src/math.js <<'J'
export const add = (a, b) => a + b
J
cat > test/math.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { add } from '../src/math.js'
test('add', () => assert.equal(add(2, 3), 5))
J
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
git config user.email e@e && git config user.name e
