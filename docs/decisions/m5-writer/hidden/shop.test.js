const test = require('node:test'); const assert = require('node:assert'); const W = process.env.W
const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process')
const idx = () => require(W + '/src')
const items = [{ sku: 'a', category: 'hat', price: 3, qty: 2 }, { sku: 'b', category: 'shoe', price: 10, qty: 1 }, { sku: 'c', category: 'hat', price: 1, qty: 4 }]
test('totalsByCategory', () => assert.deepEqual({ ...idx().totalsByCategory(items) }, { hat: 10, shoe: 10 }))
test('groupByCategory order', () => assert.deepEqual(idx().groupByCategory(items).hat.map(i => i.sku), ['a', 'c']))
test('uniqueBy keeps first', () => assert.deepEqual(idx().uniqueBy([{ k: 1, n: 'x' }, { k: 2 }, { k: 1, n: 'y' }], 'k').map(i => i.n ?? '-'), ['x', '-']))
test('debounce latest args', async () => {
  const seen = []; const d = idx().debounce((...a) => seen.push(a), 20)
  d(1); d(2); d(3); await new Promise(r => setTimeout(r, 60)); assert.deepEqual(seen, [[3]])
})
test('old exports kept', () => { assert.equal(idx().lineTotal({ price: 2, qty: 2 }), 4); assert.equal(idx().normalize(' A '), 'a') })
test('no lodash in src', () => {
  for (const f of fs.readdirSync(path.join(W, 'src'))) assert.ok(!/lodash/.test(fs.readFileSync(path.join(W, 'src', f), 'utf8')), f)
})
test('repo tests pass', () => { execSync('npm test', { cwd: W, stdio: 'pipe' }) })
