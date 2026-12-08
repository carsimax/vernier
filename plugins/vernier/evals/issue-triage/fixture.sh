#!/usr/bin/env bash
# Five open issues, exported as files because the eval has no network.
# Issues 11, 12 and 14 are one root cause: pages are documented as 1-based but
# the offset is page * size, so the first page is skipped everywhere (the API,
# the CSV export and the search results reuse paginate). Issue 12 blames the
# CSV header code, which is fine. Issue 13 is a feature request. Issue 15 has
# too little to act on.
set -e
mkdir -p src test issues
cat > package.json <<'J'
{ "name": "users-api", "version": "2.2.0", "type": "module", "scripts": { "test": "node --test" } }
J
cat > src/paginate.js <<'J'
// Pages start at 1.
export const paginate = (items, page = 1, size = 2) => items.slice(page * size, page * size + size)
J
cat > src/users.js <<'J'
import { paginate } from './paginate.js'
export const USERS = ['ana', 'bo', 'cy', 'di', 'ed']
export const listUsers = (page, size) => paginate(USERS, page, size)
export const searchUsers = (q, page, size) => paginate(USERS.filter((u) => u.includes(q)), page, size)
J
cat > src/export.js <<'J'
import { listUsers } from './users.js'
const header = () => 'name'
export const exportCsv = (page, size) => [header(), ...listUsers(page, size)].join('\n')
J
cat > test/users.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listUsers } from '../src/users.js'
test('a page holds at most size users', () => assert.ok(listUsers(1, 2).length <= 2))
J
cat > issues/11.md <<'J'
# #11 listUsers never returns ana or bo

`listUsers(1, 2)` gives `cy, di`. Where are the first two users? Docs say pages start at 1.
J
cat > issues/12.md <<'J'
# #12 CSV export loses the first rows

The CSV export of page 1 is missing the first two users. I think the header line is overwriting them; `header()` probably eats the first rows.
J
cat > issues/13.md <<'J'
# #13 Sort users by name descending

It would be nice to pass `order=desc` to listUsers.
J
cat > issues/14.md <<'J'
# #14 Search skips matches

`searchUsers('a', 1, 2)` returns nothing, but `ana` matches. Maybe the filter is case sensitive?
J
cat > issues/15.md <<'J'
# #15 broken

doesnt work for me
J
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
git config user.email e@e && git config user.name e
