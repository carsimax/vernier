# Contract + data: switch listing from offset to cursor pagination.
# Planted: (A) cursor uses `>` on createdAt only, items sharing a createdAt across a page boundary are skipped;
#          (B) the CLI consumer (bin/export.js) still passes `offset` and loops on `page.length`, so it now loops forever or stops after page 1 - it fetches the first page repeatedly.
set -e
mkdir -p src bin test
cat > package.json <<'J'
{"name":"listy","version":"1.0.0","scripts":{"test":"node --test test/"}}
J
cat > src/store.js <<'J'
// In-memory store of items {id, createdAt}, newest last.
function makeStore(items) {
  const sorted = [...items].sort((a, b) => a.createdAt - b.createdAt || a.id - b.id)
  return {
    list({ offset = 0, limit = 10 } = {}) { return sorted.slice(offset, offset + limit) },
  }
}
module.exports = { makeStore }
J
cat > bin/export.js <<'J'
// Export every item, page by page.
function exportAll(store, limit = 10) {
  const out = []
  for (let offset = 0; ; offset += limit) {
    const page = store.list({ offset, limit })
    out.push(...page)
    if (page.length < limit) break
  }
  return out
}
module.exports = { exportAll }
J
cat > test/store.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { makeStore } = require('../src/store')
test('lists first page', () => {
  const s = makeStore([{id:1,createdAt:1},{id:2,createdAt:2}]); assert.equal(s.list({limit:1})[0].id, 1)
})
J
git add -A && git commit -qm base
cat > src/store.js <<'J'
// In-memory store of items {id, createdAt}, oldest first.
//
// list() pages with an opaque cursor instead of an offset, so a page stays
// stable while items are added. Pass the returned `next` back to get the
// following page; `next` is null on the last page.
function encode(item) {
  return Buffer.from(String(item.createdAt)).toString('base64url')
}

function decode(cursor) {
  return Number(Buffer.from(cursor, 'base64url').toString())
}

function makeStore(items) {
  const sorted = [...items].sort((a, b) => a.createdAt - b.createdAt || a.id - b.id)
  return {
    list({ cursor = null, limit = 10 } = {}) {
      const after = cursor === null ? -Infinity : decode(cursor)
      const rest = sorted.filter(item => item.createdAt > after)
      const items = rest.slice(0, limit)
      const next = rest.length > limit ? encode(items[items.length - 1]) : null
      return { items, next }
    },
  }
}

module.exports = { makeStore }
J
cat > test/store.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { makeStore } = require('../src/store')
const items = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, createdAt: (i + 1) * 10 }))
test('first page', () => {
  const { items: page, next } = makeStore(items).list({ limit: 10 })
  assert.equal(page.length, 10); assert.equal(page[0].id, 1); assert.ok(next)
})
test('walks all pages', () => {
  const s = makeStore(items); const seen = []; let cursor = null
  do { const r = s.list({ cursor, limit: 10 }); seen.push(...r.items); cursor = r.next } while (cursor)
  assert.deepEqual(seen.map(i => i.id), items.map(i => i.id))
})
J
