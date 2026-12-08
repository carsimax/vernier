# Data: migration of users.json from {name} to {first,last}.
# Planted: (A) names with three or more words lose the middle words;
#          (B) not idempotent: a second run throws (no `name` on migrated records);
#          (C) fields other than id and name are dropped.
set -e
mkdir -p scripts data test
cat > package.json <<'J'
{"name":"people","version":"1.0.0","scripts":{"test":"node --test test/","migrate":"node scripts/migrate-names.js data/users.json"}}
J
cat > data/users.json <<'J'
[{"id":1,"name":"Ada Lovelace"},{"id":2,"name":"Grace Hopper"}]
J
cat > test/data.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
test('users file parses', () => { assert.ok(Array.isArray(require('../data/users.json'))) })
J
git add -A && git commit -qm "base"
cat > scripts/migrate-names.js <<'J'
const fs = require('fs')
const file = process.argv[2]
const users = JSON.parse(fs.readFileSync(file, 'utf8'))
const migrated = users.map(u => {
  const parts = u.name.split(' ')
  return { id: u.id, first: parts[0], last: parts[parts.length - 1] }
})
fs.writeFileSync(file, JSON.stringify(migrated, null, 2))
J
cat > test/migrate.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process')
test('splits first and last', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'm-')), 'u.json')
  fs.writeFileSync(f, JSON.stringify([{id:1, name:'Ada Lovelace'}]))
  execFileSync('node', [path.join(__dirname, '../scripts/migrate-names.js'), f])
  assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), [{id:1, first:'Ada', last:'Lovelace'}])
})
J
