const test = require('node:test'); const assert = require('node:assert'); const W = process.env.W
const { loadConfig } = require(W + '/src/config'); const { makeClient } = require(W + '/src/client')
test('new key', () => assert.equal(loadConfig({ url: 'x', timeout: 100 }).timeout, 100))
test('zero honoured', () => assert.equal(loadConfig({ url: 'x', timeout: 0 }).timeout, 0))
test('deprecated fallback', () => assert.equal(loadConfig({ url: 'x', timeout_ms: 200 }).timeout, 200))
test('client uses new key', () => { const d = makeClient({ url: 'x', timeout: 100 }).deadline() - Date.now(); assert.ok(d > 50 && d <= 100, String(d)) })
