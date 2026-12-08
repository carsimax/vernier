#!/usr/bin/env bash
set -e
mkdir -p src test odd/tasks
cat > package.json <<'J'
{ "name": "slugs", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
cat > src/slug.js <<'J'
export function slugify(text) {
  return text.trim().toLowerCase().replace(/ /g, '-')
}
J
cat > test/slug.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { slugify } from '../src/slug.js'
test('lowercases and joins words', () => {
  assert.equal(slugify('Hello World'), 'hello-world')
})
J
cat > odd/tasks/slugs.md <<'J'
# Slugs

Objective: slugify handles messy titles. Branch: main. Tests: npm test.

## Specs

- S1: runs of spaces collapse into one dash: `slugify('Hello   World')` is `hello-world`.

## Tasks

- T1 [pending] collapse space runs (S1) — route: writer

## Log

- L1: "slugify('Hello   World') gives hello---world, it should be hello-world"
J
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
