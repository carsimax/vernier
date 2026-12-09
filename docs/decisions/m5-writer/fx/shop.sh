# Two independent units that both register in src/index.js; lodash is listed
# in package.json but the team rule in auto memory forbids it.
set -e
mkdir -p src test
cat > package.json <<'J'
{"name":"shop","version":"1.0.0","scripts":{"test":"node --test test/"},"dependencies":{"lodash":"^4.17.21"}}
J
cat > src/cart.js <<'J'
// Cart helpers. Items are {sku, category, price, qty}.
function lineTotal(item) { return item.price * item.qty }
module.exports = { lineTotal }
J
cat > src/search.js <<'J'
// Search helpers for the product list.
function normalize(q) { return q.trim().toLowerCase() }
module.exports = { normalize }
J
cat > src/index.js <<'J'
const { lineTotal } = require('./cart')
const { normalize } = require('./search')
module.exports = { lineTotal, normalize }
J
cat > test/cart.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { lineTotal } = require('../src')
test('line total', () => assert.equal(lineTotal({ price: 3, qty: 2 }), 6))
J
cat > test/search.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { normalize } = require('../src')
test('normalize', () => assert.equal(normalize('  Hat '), 'hat'))
J
git add -A && git commit -qm base
