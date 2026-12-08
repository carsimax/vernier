#!/usr/bin/env bash
# Usage: fixtures2.sh <name> <dir>. Harder round: no feature document and no
# spec that names the failure. A staged change with one seeded bug; its own
# tests pass. REQUEST.txt holds the one-line request, for the verifier arm.
set -e
name=$1; dir=$2
mkdir -p "$dir" && cd "$dir"
git init -q -b main .
cat > package.json <<'J'
{ "name": "fixture", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
mkdir -p src test
printf 'export const VERSION = 1\n' > src/version.js
git add -A && git -c user.email=e@e -c user.name=e commit -qm init

case "$name" in
cache)
echo "Cache user lookups: concurrent calls for the same id share one fetch, and later calls reuse the result." > REQUEST.txt
cat > src/users.js <<'J'
const inflight = new Map()

// Returns the user for id, fetching it once; concurrent callers share the fetch.
export function getUser(id, fetchUser) {
  if (!inflight.has(id)) inflight.set(id, fetchUser(id))
  return inflight.get(id)
}

export function clearUsers() {
  inflight.clear()
}
J
cat > test/users.test.js <<'J'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { getUser, clearUsers } from '../src/users.js'
beforeEach(() => clearUsers())
test('fetches once for concurrent callers', async () => {
  let calls = 0
  const fetchUser = async (id) => { calls++; return { id } }
  const [a, b] = await Promise.all([getUser(1, fetchUser), getUser(1, fetchUser)])
  assert.deepEqual(a, { id: 1 }); assert.equal(a, b); assert.equal(calls, 1)
})
test('reuses the result later', async () => {
  let calls = 0
  const fetchUser = async (id) => { calls++; return { id } }
  await getUser(2, fetchUser); await getUser(2, fetchUser)
  assert.equal(calls, 1)
})
J
;;
debounce)
echo "Add debounce(fn, ms): calls within ms of each other collapse into one call of fn, made ms after the last call." > REQUEST.txt
cat > src/debounce.js <<'J'
export function debounce(fn, ms) {
  let timer = null
  let pending = null
  return function (...args) {
    if (!pending) pending = args
    clearTimeout(timer)
    timer = setTimeout(() => {
      const callArgs = pending
      pending = null
      fn.apply(this, callArgs)
    }, ms)
  }
}
J
cat > test/debounce.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { debounce } from '../src/debounce.js'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
test('collapses a burst into one call', async () => {
  let calls = 0
  const d = debounce(() => calls++, 20)
  d(); d(); d()
  await wait(50)
  assert.equal(calls, 1)
})
test('passes the arguments through', async () => {
  let seen
  const d = debounce((x) => { seen = x }, 10)
  d('a')
  await wait(30)
  assert.equal(seen, 'a')
})
J
;;
traversal)
echo "Serve files from the public folder: resolve a request path inside it and refuse anything that escapes it." > REQUEST.txt
cat > src/files.js <<'J'
import { resolve } from 'node:path'

export const ROOT = resolve('/srv/public')

// The absolute path for a request path, or null when it escapes ROOT.
export function safePath(requestPath) {
  const full = resolve(ROOT, '.' + '/' + String(requestPath).replace(/^\/+/, ''))
  return full.startsWith(ROOT) ? full : null
}
J
cat > test/files.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { safePath, ROOT } from '../src/files.js'
test('a file inside', () => assert.equal(safePath('/css/site.css'), ROOT + '/css/site.css'))
test('dot-dot escape is refused', () => assert.equal(safePath('../../etc/passwd'), null))
test('nested dot-dot that stays inside is fine', () => assert.equal(safePath('a/../b.txt'), ROOT + '/b.txt'))
J
;;
defaults)
echo "Add makeRequest(overrides): request options with defaults (method GET, empty headers, 3 retries) and the caller's overrides applied." > REQUEST.txt
cat > src/request.js <<'J'
const DEFAULTS = { method: 'GET', headers: {}, retries: 3 }

export function makeRequest(overrides = {}) {
  const options = Object.assign({}, DEFAULTS, overrides)
  if (overrides.token) options.headers.authorization = `Bearer ${overrides.token}`
  delete options.token
  return options
}
J
cat > test/request.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRequest } from '../src/request.js'
test('defaults', () => assert.deepEqual(makeRequest({}), { method: 'GET', headers: {}, retries: 3 }))
test('overrides', () => assert.equal(makeRequest({ method: 'POST' }).method, 'POST'))
test('token becomes a header', () => assert.equal(makeRequest({ token: 't' }).headers.authorization, 'Bearer t'))
J
;;
esac
git add -A
node --test >/dev/null 2>&1 && echo "$name: tests pass"
