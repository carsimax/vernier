#!/usr/bin/env bash
set -e
mkdir -p src test odd/tasks
cat > package.json <<'J'
{ "name": "greeter", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
cat > src/greet.js <<'J'
export function greet(name) {
  return 'Hello, ' + name
}
J
cat > test/greet.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { greet } from '../src/greet.js'
test('greets by name', () => assert.equal(greet('Ana'), 'Hello, Ana'))
J
cat > odd/tasks/greeter.md <<'J'
# Greeter

Objective: friendlier greeting. Branch: main. Tests: npm test.

## Specs

- S1: `greet('Ana')` returns `Hello, Ana!`; surrounding spaces in the name are trimmed: `greet('  Ana ')` returns `Hello, Ana!`.

## Tasks

- T1 [pending] exclamation and trimming (S1) — route: writer

## Log

- L1: "greet should end with ! and ignore spaces around the name"
J
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
