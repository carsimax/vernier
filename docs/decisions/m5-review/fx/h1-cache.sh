# Concurrency: memoize async loader with in-flight dedupe and TTL, refactor noise.
# Planted: (A) a rejected promise stays cached until TTL, so a transient failure is never retried;
#          (B) key = args.join(',') so ('a,b') and ('a','b') collide and return each other's value.
set -e
mkdir -p src test
cat > package.json <<'J'
{"name":"loady","version":"1.0.0","scripts":{"test":"node --test test/"}}
J
cat > src/memo.js <<'J'
// Memoize a function's results for ttl ms.
function memoize(fn, { ttl = 1000, now = Date.now } = {}) {
  const store = new Map()
  return function (...args) {
    const key = JSON.stringify(args)
    const hit = store.get(key)
    if (hit && now() - hit.at < ttl) return hit.value
    const value = fn(...args)
    store.set(key, { value, at: now() })
    return value
  }
}
module.exports = { memoize }
J
cat > src/users.js <<'J'
const { memoize } = require('./memo')
function makeUserService(fetchUser, opts) {
  const get = memoize(fetchUser, opts)
  return { get }
}
module.exports = { makeUserService }
J
cat > test/memo.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { memoize } = require('../src/memo')
test('caches sync values', () => { let n = 0; const f = memoize(x => ++n); f(1); f(1); assert.equal(n, 1) })
J
git add -A && git commit -qm base
cat > src/memo.js <<'J'
// Memoize a function's results for `ttl` ms.
//
// When `fn` returns a promise, concurrent callers with the same arguments share
// the one in-flight promise instead of starting a second call.
const DEFAULT_TTL = 1000

function keyOf(args) {
  return args.map(String).join(',')
}

function memoize(fn, { ttl = DEFAULT_TTL, now = Date.now } = {}) {
  const store = new Map()

  function fresh(entry) {
    return entry !== undefined && now() - entry.at < ttl
  }

  function memoized(...args) {
    const key = keyOf(args)
    const entry = store.get(key)
    if (fresh(entry)) return entry.value

    const value = fn(...args)
    store.set(key, { value, at: now() })
    return value
  }

  memoized.clear = () => store.clear()
  memoized.size = () => store.size
  return memoized
}

module.exports = { memoize, DEFAULT_TTL }
J
cat > src/users.js <<'J'
const { memoize } = require('./memo')

// A user service that never fetches the same user twice at once.
function makeUserService(fetchUser, opts = {}) {
  const get = memoize(fetchUser, opts)
  return {
    get,
    invalidate: () => get.clear(),
  }
}

module.exports = { makeUserService }
J
cat > test/memo.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { memoize } = require('../src/memo')
const { makeUserService } = require('../src/users')
test('caches sync values', () => { let n = 0; const f = memoize(x => ++n); f(1); f(1); assert.equal(n, 1) })
test('shares in-flight promise', async () => {
  let calls = 0
  const f = memoize(async id => { calls++; await new Promise(r => setTimeout(r, 10)); return { id } })
  const [a, b] = await Promise.all([f(7), f(7)])
  assert.equal(calls, 1); assert.deepEqual(a, b)
})
test('expires after ttl', () => {
  let t = 0, n = 0; const f = memoize(() => ++n, { ttl: 5, now: () => t })
  f(); t = 10; f(); assert.equal(n, 2)
})
test('invalidate clears', async () => {
  let n = 0; const s = makeUserService(async id => ++n)
  await s.get(1); s.invalidate(); await s.get(1); assert.equal(n, 2)
})
J
