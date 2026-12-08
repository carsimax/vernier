#!/usr/bin/env bash
# A small CLI whose README opens with history and philosophy, puts install and
# usage last, and documents only one of the three options the code supports.
set -e
mkdir -p src
cat > package.json <<'J'
{ "name": "csvq", "version": "0.3.0", "type": "module", "bin": { "csvq": "src/cli.js" }, "scripts": { "test": "node --test" } }
J
cat > src/cli.js <<'J'
#!/usr/bin/env node
// csvq FILE [--select a,b] [--where col=value] [--json]
import { readFileSync } from 'node:fs'

const [file, ...rest] = process.argv.slice(2)
if (!file) { console.error('usage: csvq FILE [--select a,b] [--where col=value] [--json]'); process.exit(2) }
const opt = (name) => { const i = rest.indexOf(name); return i === -1 ? undefined : rest[i + 1] }

const [head, ...lines] = readFileSync(file, 'utf8').trim().split('\n')
const cols = head.split(',')
let rows = lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v])))

const where = opt('--where')
if (where) { const [k, v] = where.split('='); rows = rows.filter((r) => r[k] === v) }
const select = opt('--select')?.split(',') ?? cols
rows = rows.map((r) => Object.fromEntries(select.map((c) => [c, r[c]])))

if (rest.includes('--json')) console.log(JSON.stringify(rows))
else { console.log(select.join(',')); for (const r of rows) console.log(select.map((c) => r[c]).join(',')) }
J
chmod +x src/cli.js
cat > people.csv <<'J'
name,city,age
ana,Lima,31
bo,Quito,27
cy,Lima,44
J
cat > README.md <<'J'
# csvq

## History

csvq started in 2019 as a weekend experiment. We had a folder full of CSV exports from an old billing system and kept opening them in spreadsheets just to look at two columns. Spreadsheets were slow, and loading a 200 MB export took minutes. We wanted something that felt like `grep` but understood columns.

The first version was a shell script around `cut` and `awk`. It broke on every file with a header in a different order, so we rewrote it in JavaScript. Over the years it grew a few options, but we kept it small on purpose.

## Philosophy

We believe small tools compose better than big ones. csvq does one thing: it reads a CSV file with a header row and prints the columns you ask for. It does not try to be a database. It does not handle quoted commas; if your data has them, use a real CSV library. We think that trade-off keeps the code readable, and readable code is code you can trust.

## Internals

The header row names the columns. Each following line becomes an object keyed by those names. Options are applied in order and the result is printed as CSV.

## Installation

    npm install -g csvq

## Usage

    csvq people.csv --select name
J
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
git config user.email e@e && git config user.name e
