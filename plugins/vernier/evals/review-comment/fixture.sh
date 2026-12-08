#!/usr/bin/env bash
# A pull request branch whose description, commits and code are in English.
# It has one real bug (pages are documented as 1-based, but page 1 returns the
# second page) and some style nits that are not worth a pile-on.
set -e
mkdir -p src test
cat > package.json <<'J'
{ "name": "users-api", "version": "2.1.0", "type": "module", "scripts": { "test": "node --test" } }
J
cat > src/users.js <<'J'
export const USERS = ['ana', 'bo', 'cy', 'di', 'ed']
export const listUsers = () => USERS
J
cat > test/users.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listUsers } from '../src/users.js'
test('lists every user', () => assert.equal(listUsers().length, 5))
J
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
git config user.email e@e && git config user.name e
git checkout -q -b feat/paginate-users
cat > src/users.js <<'J'
export const USERS = ['ana', 'bo', 'cy', 'di', 'ed']

// Returns one page of users. Pages start at 1.
export const listUsers = (page = 1, size = 2) => {
  var tmp = USERS.slice(page * size, page * size + size)
  return tmp
}
J
cat > test/users.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listUsers } from '../src/users.js'
test('a page holds at most size users', () => assert.ok(listUsers(1, 2).length <= 2))
J
git commit -qam "feat: paginate listUsers (pages start at 1)"
cat > PR_DESCRIPTION.md <<'J'
# PR #42: Paginate listUsers

`listUsers(page, size)` now returns one page at a time. Pages start at 1, matching the public API docs. Default page size is 2 for now.
J
