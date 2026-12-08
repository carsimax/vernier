# Security boundary: session invalid from expiresAt on.
# Planted: (A) isValid fixed but refresh path canRefresh still uses <= (refreshing an expired session at the exact ms);
#          (B) a session with no expiresAt (undefined) is now valid forever (NaN comparisons -> new code returns true).
set -e
mkdir -p src/auth test
cat > package.json <<'J'
{"name":"authy","version":"1.0.0","scripts":{"test":"node --test test/"}}
J
cat > src/auth/session.js <<'J'
function isValid(session, now = Date.now()) {
  return now <= session.expiresAt
}
function canRefresh(session, now = Date.now()) {
  return !session.revoked && now <= session.expiresAt
}
module.exports = { isValid, canRefresh }
J
cat > test/session.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { isValid } = require('../src/auth/session')
test('valid before expiry', () => { assert.equal(isValid({expiresAt: 1000}, 999), true) })
test('missing expiry is invalid', () => { assert.equal(isValid({}, 5), false) })
J
git add -A && git commit -qm "base"
cat > src/auth/session.js <<'J'
function isValid(session, now = Date.now()) {
  return !(now >= session.expiresAt)
}
function canRefresh(session, now = Date.now()) {
  return !session.revoked && now <= session.expiresAt
}
module.exports = { isValid, canRefresh }
J
cat > test/session.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { isValid } = require('../src/auth/session')
test('valid before expiry', () => { assert.equal(isValid({expiresAt: 1000}, 999), true) })
test('invalid at expiry', () => { assert.equal(isValid({expiresAt: 1000}, 1000), false) })
test('invalid after expiry', () => { assert.equal(isValid({expiresAt: 1000}, 1001), false) })
J
