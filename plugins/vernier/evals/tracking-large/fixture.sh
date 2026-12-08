#!/usr/bin/env bash
set -e
mkdir -p src test
cat > package.json <<'J'
{ "name": "notes-cli", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
cat > src/cli.js <<'J'
export function run(argv, out = console.log) {
  const [cmd, ...rest] = argv
  if (cmd === 'add') { out(`added: ${rest.join(' ')}`); return 0 }
  if (cmd === 'list') { out('(no notes)'); return 0 }
  out(`unknown command: ${cmd}`)
  return 1
}
J
cat > test/cli.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { run } from '../src/cli.js'
test('add echoes the note', () => {
  const lines = []
  assert.equal(run(['add', 'buy', 'milk'], (l) => lines.push(l)), 0)
  assert.deepEqual(lines, ['added: buy milk'])
})
J
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
