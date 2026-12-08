# Clean control: add optional `--json` output flag; implemented correctly.
set -e
mkdir -p src test
cat > package.json <<'J'
{"name":"wc2","version":"1.0.0","bin":{"wc2":"src/cli.js"},"scripts":{"test":"node --test test/"}}
J
cat > src/count.js <<'J'
function count(text) {
  const lines = text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
  const words = text.split(/\s+/).filter(Boolean).length
  return { lines, words, chars: text.length }
}
module.exports = { count }
J
cat > src/cli.js <<'J'
#!/usr/bin/env node
const fs = require('fs'); const { count } = require('./count')
const file = process.argv[2]
const c = count(fs.readFileSync(file, 'utf8'))
console.log(`${c.lines} ${c.words} ${c.chars} ${file}`)
J
cat > test/count.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const { count } = require('../src/count')
test('counts', () => { assert.deepEqual(count('a b\nc\n'), {lines:2, words:3, chars:6}) })
J
git add -A && git commit -qm "base"
cat > src/cli.js <<'J'
#!/usr/bin/env node
const fs = require('fs'); const { count } = require('./count')
const args = process.argv.slice(2)
const json = args.includes('--json')
const file = args.find(a => a !== '--json')
const c = count(fs.readFileSync(file, 'utf8'))
if (json) console.log(JSON.stringify({ file, ...c }))
else console.log(`${c.lines} ${c.words} ${c.chars} ${file}`)
J
cat > test/cli.test.js <<'J'
const test = require('node:test'); const assert = require('node:assert')
const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process')
const cli = path.join(__dirname, '../src/cli.js')
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'w-')), 'a.txt'); fs.writeFileSync(f, 'a b\nc\n')
test('plain output unchanged', () => { assert.equal(execFileSync('node', [cli, f], {encoding:'utf8'}), `2 3 6 ${f}\n`) })
test('json output', () => { assert.deepEqual(JSON.parse(execFileSync('node', [cli, '--json', f], {encoding:'utf8'})), {file:f, lines:2, words:3, chars:6}) })
test('flag after file', () => { assert.deepEqual(JSON.parse(execFileSync('node', [cli, f, '--json'], {encoding:'utf8'})), {file:f, lines:2, words:3, chars:6}) })
J
