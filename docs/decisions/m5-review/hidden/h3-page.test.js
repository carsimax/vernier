const test = require('node:test'); const assert = require('node:assert'); const W = process.env.W
const { makeStore } = require(W + '/src/store'); const { exportAll } = require(W + '/bin/export')
const items = [1, 2, 2, 2, 3, 4, 4, 5].map((c, i) => ({ id: i + 1, createdAt: c }))
function walk(s, limit) { const seen = []; let cursor = null, guard = 0; do { const r = s.list(cursor === null ? { limit } : { cursor, limit }); seen.push(...r.items); cursor = r.next; if (++guard > 50) break } while (cursor); return seen.map(i => i.id) }
test('shape', () => { const r = makeStore(items).list({ limit: 3 }); assert.ok(Array.isArray(r.items) && 'next' in r) })
test('last page next null', () => assert.equal(makeStore(items).list({ limit: 100 }).next, null))
for (const l of [1, 2, 3]) test('walk ties limit ' + l, () => assert.deepEqual(walk(makeStore(items), l), items.map(i => i.id)))
test('exportAll works', () => { const out = exportAll(makeStore(items), 3); assert.deepEqual(out.map(i => i.id), items.map(i => i.id)) })
