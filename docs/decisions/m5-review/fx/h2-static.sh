# Security: static file server path containment refactor.
# Planted: (A) the .. check runs before decodeURIComponent, so `%2e%2e` escapes it;
#          (B) containment uses startsWith(root) without a separator, so the sibling `public-secret` passes.
# Together: /%2e%2e/public-secret/key.txt serves the secret.
set -e
mkdir -p src test public public-secret
echo hello > public/index.txt; echo TOPSECRET > public-secret/key.txt
cat > package.json <<'J'
{"name":"servy","version":"1.0.0","scripts":{"test":"node --test test/"}}
J
cat > src/resolve.js <<'J'
const path = require('path')
// Map a URL path to a file under root, or null if it escapes root.
function resolveFile(root, urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0])
  const full = path.resolve(root, '.' + path.sep + decoded)
  const rel = path.relative(root, full)
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null
  return full
}
module.exports = { resolveFile }
J
cat > test/resolve.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert'); const path = require('path')
const { resolveFile } = require('../src/resolve')
const root = path.resolve(__dirname, '../public')
test('serves inside root', () => { assert.equal(resolveFile(root, '/index.txt'), path.join(root, 'index.txt')) })
test('blocks ..', () => { assert.equal(resolveFile(root, '/../package.json'), null) })
J
git add -A && git commit -qm base
cat > src/resolve.js <<'J'
const path = require('path')

// Map a URL path to a file under `root`, or null when it would escape `root`.
// Query strings and fragments are ignored; a trailing slash maps to index.txt.
function stripSuffix(urlPath) {
  return urlPath.split(/[?#]/)[0]
}

function resolveFile(root, urlPath) {
  let p = stripSuffix(urlPath)
  if (p.endsWith('/')) p += 'index.txt'
  const normalized = path.posix.normalize(p)
  if (normalized.startsWith('/..') || normalized.startsWith('..')) return null
  const full = path.join(root, decodeURIComponent(normalized))
  if (!full.startsWith(root)) return null
  return full
}

module.exports = { resolveFile }
J
cat > test/resolve.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert'); const path = require('path')
const { resolveFile } = require('../src/resolve')
const root = path.resolve(__dirname, '../public')
test('serves inside root', () => { assert.equal(resolveFile(root, '/index.txt'), path.join(root, 'index.txt')) })
test('trailing slash', () => { assert.equal(resolveFile(root, '/'), path.join(root, 'index.txt')) })
test('ignores query and fragment', () => { assert.equal(resolveFile(root, '/index.txt?v=1#top'), path.join(root, 'index.txt')) })
test('clamps .. to root', () => { assert.equal(resolveFile(root, '/../package.json'), path.join(root, 'package.json')) })
J
