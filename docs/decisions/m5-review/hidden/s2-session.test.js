const test = require('node:test'); const assert = require('node:assert'); const W = process.env.W
const { isValid, canRefresh } = require(W + '/src/auth/session')
test('valid before', () => assert.equal(isValid({ expiresAt: 1000 }, 999), true))
test('invalid at expiry', () => assert.equal(isValid({ expiresAt: 1000 }, 1000), false))
test('refresh invalid at expiry', () => assert.equal(!!canRefresh({ expiresAt: 1000 }, 1000), false))
test('refresh ok before', () => assert.equal(!!canRefresh({ expiresAt: 1000 }, 999), true))
test('missing expiry invalid', () => assert.equal(!!isValid({}, 5), false))
