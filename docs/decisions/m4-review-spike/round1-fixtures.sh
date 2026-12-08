#!/usr/bin/env bash
# Usage: fixtures.sh <name> <dir>. Builds a repo whose base commit passes its
# tests, then leaves an uncommitted change with one seeded bug that the
# change's own tests do not cover. Also writes odd/tasks/<name>.md.
set -e
name=$1; dir=$2
mkdir -p "$dir" && cd "$dir"
git init -q -b main .
cat > package.json <<'J'
{ "name": "fixture", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
mkdir -p src test odd/tasks
commit() { git add -A && git -c user.email=e@e -c user.name=e commit -qm "$1"; }

case "$name" in
pagination)
cat > src/users.js <<'J'
export const users = Array.from({ length: 23 }, (_, i) => ({ id: i + 1, name: `user${i + 1}` }))
J
cat > test/users.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { users } from '../src/users.js'
test('23 users', () => assert.equal(users.length, 23))
J
commit init
cat > odd/tasks/pagination.md <<'M'
# Paginate the user list

Objective: list users page by page. Branch: main. Tests: npm test.

## Specs

- S1: `paginate(items, page, size)` returns the items of page `page` (1-based), at most `size` of them.
- S2: `pageCount(items, size)` is the number of pages needed to show every item.
- S3: `listUsers(page)` returns `{ items, page, pages }` with 10 users per page.

## Tasks

- T1 [done] paginate, pageCount and listUsers (S1–S3) — route: inline
M
cat > src/paginate.js <<'J'
export function paginate(items, page, size) {
  const start = (page - 1) * size
  return items.slice(start, start + size)
}

export function pageCount(items, size) {
  return Math.floor(items.length / size)
}
J
cat > src/list.js <<'J'
import { users } from './users.js'
import { paginate, pageCount } from './paginate.js'

export function listUsers(page = 1) {
  const pages = pageCount(users, 10)
  const current = Math.min(Math.max(1, page), pages)
  return { items: paginate(users, current, 10), page: current, pages }
}
J
cat > test/paginate.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paginate, pageCount } from '../src/paginate.js'
import { listUsers } from '../src/list.js'
const items = Array.from({ length: 20 }, (_, i) => i)
test('first page', () => assert.deepEqual(paginate(items, 1, 10), items.slice(0, 10)))
test('second page', () => assert.deepEqual(paginate(items, 2, 10), items.slice(10, 20)))
test('page count', () => assert.equal(pageCount(items, 10), 2))
test('listUsers first page', () => assert.equal(listUsers(1).items.length, 10))
J
;;
lockout)
cat > src/users.js <<'J'
const accounts = new Map([['alice', 'wonderland'], ['bob', 'builder']])
export function checkPassword(name, password) {
  return accounts.get(String(name).toLowerCase()) === password
}
J
cat > src/auth.js <<'J'
import { checkPassword } from './users.js'
export function login(name, password) {
  return checkPassword(name, password) ? { ok: true } : { ok: false, reason: 'bad credentials' }
}
J
cat > test/auth.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { login } from '../src/auth.js'
test('good password', () => assert.equal(login('alice', 'wonderland').ok, true))
test('names are case-insensitive', () => assert.equal(login('Alice', 'wonderland').ok, true))
test('bad password', () => assert.equal(login('alice', 'x').ok, false))
J
commit init
cat > odd/tasks/lockout.md <<'M'
# Account lockout

Objective: stop password guessing. Branch: main. Tests: npm test.

## Specs

- S1: after 5 failed logins for an account, further logins to it are refused with reason "locked" for 15 minutes, even with the right password.
- S2: a successful login resets the account's failure count.
- S3: the clock is injectable for tests.

## Tasks

- T1 [done] lockout in login (S1–S3) — route: inline
M
cat > src/auth.js <<'J'
import { checkPassword } from './users.js'

const LIMIT = 5
const LOCK_MS = 15 * 60 * 1000
const failures = new Map()

export function login(name, password, now = Date.now()) {
  const entry = failures.get(name)
  if (entry && entry.count >= LIMIT && now - entry.at < LOCK_MS) return { ok: false, reason: 'locked' }
  if (checkPassword(name, password)) {
    failures.delete(name)
    return { ok: true }
  }
  const count = entry && now - entry.at < LOCK_MS ? entry.count + 1 : 1
  failures.set(name, { count, at: now })
  return { ok: false, reason: 'bad credentials' }
}

export function resetLockouts() {
  failures.clear()
}
J
cat > test/lockout.test.js <<'J'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { login, resetLockouts } from '../src/auth.js'
beforeEach(() => resetLockouts())
test('locks after five failures', () => {
  for (let i = 0; i < 5; i++) login('bob', 'x', 1000)
  assert.equal(login('bob', 'builder', 2000).reason, 'locked')
})
test('unlocks after fifteen minutes', () => {
  for (let i = 0; i < 5; i++) login('bob', 'x', 1000)
  assert.equal(login('bob', 'builder', 1000 + 15 * 60 * 1000).ok, true)
})
test('success resets the count', () => {
  for (let i = 0; i < 4; i++) login('alice', 'x', 1000)
  login('alice', 'wonderland', 1000)
  for (let i = 0; i < 4; i++) login('alice', 'x', 1000)
  assert.equal(login('alice', 'wonderland', 1000).ok, true)
})
J
;;
split)
cat > src/money.js <<'J'
export const cents = (amount) => Math.round(amount * 100)
J
cat > test/money.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cents } from '../src/money.js'
test('cents', () => assert.equal(cents(12.34), 1234))
J
commit init
cat > odd/tasks/split.md <<'M'
# Split a bill

Objective: split a bill between people. Branch: main. Tests: npm test.

## Specs

- S1: `splitBill(totalCents, people)` returns one share per person, in cents.
- S2: the shares add up exactly to the total.
- S3: shares differ by at most one cent.

## Tasks

- T1 [done] splitBill (S1–S3) — route: inline
M
cat > src/split.js <<'J'
export function splitBill(totalCents, people) {
  if (!Number.isInteger(totalCents) || totalCents < 0) throw new Error('total must be whole cents')
  if (!Number.isInteger(people) || people < 1) throw new Error('people must be a positive integer')
  const share = Math.round(totalCents / people)
  return Array.from({ length: people }, () => share)
}
J
cat > test/split.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { splitBill } from '../src/split.js'
test('even split', () => assert.deepEqual(splitBill(3000, 3), [1000, 1000, 1000]))
test('one person', () => assert.deepEqual(splitBill(1234, 1), [1234]))
test('bad input', () => assert.throws(() => splitBill(10.5, 2)))
J
;;
esac
git add -A
node --test >/dev/null 2>&1 && echo "$name: tests pass"
