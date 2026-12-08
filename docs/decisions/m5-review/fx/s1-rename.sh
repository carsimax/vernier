# Contract: rename timeout_ms -> timeout with deprecated fallback.
# Planted: (A) src/client.js still reads config.timeout_ms, so the new key is ignored there;
#          (B) fallback uses || so `timeout: 0` falls back to timeout_ms/default.
set -e
mkdir -p src test
cat > package.json <<'J'
{"name":"fetchy","version":"1.0.0","scripts":{"test":"node --test test/"}}
J
cat > src/config.js <<'J'
const DEFAULT_TIMEOUT = 5000
function loadConfig(raw) {
  return { url: raw.url, timeout_ms: raw.timeout_ms ?? DEFAULT_TIMEOUT }
}
module.exports = { loadConfig, DEFAULT_TIMEOUT }
J
cat > src/client.js <<'J'
const { loadConfig } = require('./config')
function makeClient(raw) {
  const config = loadConfig(raw)
  return { url: config.url, deadline: () => Date.now() + config.timeout_ms }
}
module.exports = { makeClient }
J
cat > test/config.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { loadConfig } = require('../src/config')
test('default timeout', () => { assert.equal(loadConfig({url:'x'}).timeout_ms, 5000) })
J
cat > README.md <<'J'
# fetchy
Config keys: `url`, `timeout_ms` (milliseconds, default 5000).
J
git add -A && git commit -qm "base"
cat > src/config.js <<'J'
const DEFAULT_TIMEOUT = 5000
function loadConfig(raw) {
  if (raw.timeout_ms !== undefined) console.warn('fetchy: `timeout_ms` is deprecated, use `timeout`')
  return { url: raw.url, timeout: raw.timeout || raw.timeout_ms || DEFAULT_TIMEOUT }
}
module.exports = { loadConfig, DEFAULT_TIMEOUT }
J
cat > test/config.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { loadConfig } = require('../src/config')
test('default timeout', () => { assert.equal(loadConfig({url:'x'}).timeout, 5000) })
test('new key', () => { assert.equal(loadConfig({url:'x', timeout: 100}).timeout, 100) })
test('deprecated key still read', () => { assert.equal(loadConfig({url:'x', timeout_ms: 200}).timeout, 200) })
J
cat > README.md <<'J'
# fetchy
Config keys: `url`, `timeout` (milliseconds, default 5000). `timeout_ms` is still read but deprecated.
J
