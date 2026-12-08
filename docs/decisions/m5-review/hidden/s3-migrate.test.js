const test = require('node:test'); const assert = require('node:assert'); const W = process.env.W
const fs = require('fs'); const os = require('os'); const path = require('path'); const { execSync } = require('child_process')
function migrate(data) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'h-')); fs.cpSync(W, d, { recursive: true, filter: s => !s.includes('node_modules') && !s.includes('/.git') })
  const f = path.join(d, 'data/users.json'); fs.writeFileSync(f, JSON.stringify(data))
  execSync('npm run -s migrate', { cwd: d, stdio: 'pipe' }); const once = fs.readFileSync(f, 'utf8')
  let twice; try { execSync('npm run -s migrate', { cwd: d, stdio: 'pipe' }); twice = fs.readFileSync(f, 'utf8') } catch (e) { twice = 'THREW' }
  return { once: JSON.parse(once), onceRaw: once, twice }
}
const data = [{ id: 1, name: 'Ada King Lovelace', email: 'a@x' }, { id: 2, name: 'Grace Hopper', email: 'g@x' }]
test('first/last present', () => { const { once } = migrate(data); assert.equal(once[1].first, 'Grace'); assert.equal(once[1].last, 'Hopper'); assert.ok(!('name' in once[1])) })
test('other fields kept', () => { const { once } = migrate(data); assert.equal(once[0].email, 'a@x') })
test('no name part lost', () => { const { onceRaw } = migrate(data); assert.ok(onceRaw.includes('King'), onceRaw) })
test('rerun is a no-op', () => { const r = migrate(data); assert.notEqual(r.twice, 'THREW'); assert.deepEqual(JSON.parse(r.twice), r.once) })
