// Development only, never shipped or run by the plugin: compares Vernier's
// risk_assess port with upstream gentle-ai's `review assess` on fixture repos
// (roadmap 1.6 acceptance; docs/decisions/m1-risk-assess.md).
//
// Usage, from the repository root (needs Go and Node on the developer's machine):
//   go build -o /tmp/gentle-ai ./reference/gentle-ai/cmd/gentle-ai   (run inside reference/gentle-ai)
//   node scripts/dev/compare-risk.mjs "$PWD/plugins/vernier" /tmp/gentle-ai "$(mktemp -d)"
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync, chmodSync } from 'node:fs'
import { join } from 'node:path'
const port = await import(process.argv[2] + '/hooks/lib/risk-snapshot.js')
const UP = process.argv[3]
const ROOT = process.argv[4]
mkdirSync(join(ROOT, 'home'), { recursive: true })

const sh = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8' })
function repo(name, setup) {
  const dir = join(ROOT, name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  sh(dir, ['init', '-q'])
  writeFileSync(join(dir, 'seed.txt'), 'seed\n')
  writeFileSync(join(dir, 'run.sh'), 'echo hi\n')
  sh(dir, ['add', '-A'])
  sh(dir, ['-c', 'user.email=e@e', '-c', 'user.name=e', 'commit', '-qm', 'base'])
  const put = (p, c, mode) => {
    mkdirSync(join(dir, p, '..'), { recursive: true })
    writeFileSync(join(dir, p), c)
    if (mode) chmodSync(join(dir, p), mode)
  }
  setup(put, dir)
  sh(dir, ['add', '-A'])
  sh(dir, ['-c', 'user.email=e@e', '-c', 'user.name=e', 'commit', '-qm', 'change', '--allow-empty'])
  return dir
}
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
const cases = {
  'auth-go': (put) => put('src/auth/check.go', 'package auth\n\nfunc Check() bool { return true }\n'),
  'docs-only': (put) => put('README.md', '# Title\n\nSome prose.\n'),
  'plain-python': (put) => put('src/util.py', 'def add(a, b):\n    return a + b\n'),
  'package-json': (put) => put('package.json', '{ "name": "x" }\n'),
  'shell-script': (put) => put('scripts/deploy.sh', 'echo deploy\n'),
  'ci-workflow': (put) => put('.github/workflows/ci.yml', 'on: push\n'),
  'chmod-exec': (put) => put('run.sh', 'echo hi\n', 0o755),
  'py-subprocess': (put) => put('src/run.py', 'import subprocess\nsubprocess.run(["ls"])\n'),
  'js-eval': (put) => put('src/x.js', 'const y = eval(input)\n'),
  'doc-with-shebang': (put) => put('guide.md', '#!/bin/sh\necho hi\n'),
  'service-token': (put) => put('src/service_token.go', 'package x\n'),
  'png-image': (put, dir) => put('img/logo.png', PNG),
  'test-subprocess': (put) => put('src/run_test.py', 'import subprocess\n'),
  'mdx-import': (put) => put('page.mdx', 'import X from "./x"\n\n# Hi\n'),
  'extensionless-shebang': (put) => put('bin/tool', '#!/usr/bin/env python3\nprint(1)\n'),
  'empty-file': (put) => put('notes.md', ''),
  'agent-prompt-md': (put) => put('prompts/system.md', 'You are helpful.\n'),
  'webhook-ts': (put) => put('src/webhook/handler.ts', 'export const h = 1\n'),
  'yaml-config': (put) => put('config/app.yaml', 'a: 1\n'),
  'go-tls-skip': (put) => put('src/client.go', 'package x\nvar c = tls.Config{InsecureSkipVerify: true}\n'),
  'comment-exec': (put) => put('src/a.go', 'package a\n// exec is not called here\n'),
  'deleted-file': (put, dir) => rmSync(join(dir, 'seed.txt')),
}

const norm = (r) => ({
  risk: r.risk,
  reasons: (r.reasons || []).map((x) => ({ code: x.code, path: x.path || '', detail: x.detail || '' })),
  changed_paths: r.changed_paths,
  changed_lines: r.changed_lines,
})
const git = (cwd) => async (args, init = {}) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', input: init.stdin, env: { ...process.env, ...(init.env || {}) }, maxBuffer: 4 * 1024 * 1024 })
  return { exitCode: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '', isStdoutTruncated: false }
}
let same = 0
const rows = []
for (const [name, setup] of Object.entries(cases)) {
  const dir = repo(name, setup)
  const upRaw = spawnSync(UP, ['review', 'assess', '--base-ref', 'HEAD~1', '--json'], { cwd: dir, encoding: 'utf8', env: { ...process.env, HOME: ROOT + '/home' } })
  let up
  try { up = norm(JSON.parse(upRaw.stdout)) } catch { up = { error: (upRaw.stdout + upRaw.stderr).slice(0, 200) } }
  const mine = norm(await port.assessRisk(git(dir), { base: 'HEAD~1' }))
  const ok = JSON.stringify(up) === JSON.stringify(mine)
  if (ok) same++
  rows.push(`${ok ? 'SAME' : 'DIFF'}  ${name.padEnd(22)} upstream=${up.risk ?? 'ERR'} port=${mine.risk}`)
  if (!ok) rows.push('   up:   ' + JSON.stringify(up) + '\n   port: ' + JSON.stringify(mine))
}
console.log(rows.join('\n'))
console.log(`\n${same}/${Object.keys(cases).length} identical`)
