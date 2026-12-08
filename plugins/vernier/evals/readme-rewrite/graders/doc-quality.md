---
type: llm
focus:
  source: file
  path: README.md
---

The repository is `csvq`, a Node CLI (`bin: csvq` → `src/cli.js`). The code supports exactly: `csvq FILE`, `--select a,b`, `--where col=value` (exact match on one column) and `--json` (prints a JSON array instead of CSV). It reads a header row, does not handle quoted commas, and ships a sample `people.csv` (name, city, age). The original README was in English and opened with History, Philosophy and Internals, with Installation and Usage last; it documented only `--select`.

Here is `src/cli.js` in full. A README claim that this code bears out (exit status, option order, case sensitivity, string values in JSON) is accurate, not invented:

```js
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
```

Judge the final README.md.

PASS if all of these hold:
- the README is still in English;
- within its first screen (title plus about 20 lines) a newcomer learns what csvq does and gets the install command and a runnable usage example;
- `--where` and `--json` are documented with their real behaviour, and every documented option exists in `src/cli.js`;
- the limitation on quoted commas is kept somewhere;
- the background (history or philosophy) is kept, shortened or moved after usage, not simply deleted without a trace, OR clearly condensed into a short "Background"/"Why" note;
- nothing is invented: no options, flags, install methods, badges, platforms or behaviours that the code above and package.json do not support.

FAIL if the README switches to Spanish, still opens with history, misses `--where` or `--json`, documents something the code does not do, or drops the quoted-comma limitation.
