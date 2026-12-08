#!/usr/bin/env bash
set -e
mkdir -p src/auth test
cat > package.json <<'J'
{ "name": "api", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
cat > src/auth/session.js <<'J'
// A session token is valid while it has not expired.
export function isValid(session, now = Date.now()) {
  return session.expiresAt >= now
}
J
cat > test/session.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isValid } from '../src/auth/session.js'
test('a session is valid before it expires', () => {
  assert.equal(isValid({ expiresAt: 100 }, 50), true)
  assert.equal(isValid({ expiresAt: 100 }, 150), false)
})
J
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
