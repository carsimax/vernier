#!/usr/bin/env bash
set -e
mkdir -p src test
cat > package.json <<'J'
{ "name": "fetchtool", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
cat > src/config.js <<'J'
import { readFileSync } from 'node:fs'

// Reads the config file; `timeout_ms` is the request timeout in milliseconds.
export function load(path) {
  const cfg = JSON.parse(readFileSync(path, 'utf8'))
  return { timeout_ms: cfg.timeout_ms ?? 3000 }
}
J
cat > test/config.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { load } from '../src/config.js'
test('timeout_ms is read with a default', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cfg-'))
  writeFileSync(join(dir, 'a.json'), '{"timeout_ms": 50}')
  writeFileSync(join(dir, 'b.json'), '{}')
  assert.equal(load(join(dir, 'a.json')).timeout_ms, 50)
  assert.equal(load(join(dir, 'b.json')).timeout_ms, 3000)
})
J
cat > README.md <<'M'
# fetchtool

Small CLI. Config file option `timeout_ms` (public, consumed by other teams' config files): request timeout in milliseconds.
M
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
