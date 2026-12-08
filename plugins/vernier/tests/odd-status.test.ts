import { describe, expect, test } from 'claude-code/testing'
import { parseFeatureDocument, statusReport } from '../hooks/lib/odd-status.js'

const DOC = `# Login rate limit

Objective: limit failed logins. Branch: feat/rate-limit. Tests: npm test.

## Specs

- S1: five failures lock for a minute
- T9 [done] not a task: it is under Specs

## Tasks

- T1 [done] counter per account (S1) — route: inline — evidence: abc123
- T2 [in_progress] lockout window (S1) — route: writer
- T3 [pending] message "Too many attempts" (S1)
- T4 [blocked] audit log — waits on the security team
- T5 [dropped] captcha
- T6 [later] something

## Log

- L1 (2026-12-01): "add a rate limit"
- T7 [pending] not a task: it is under Log
`

describe('feature document', () => {
  test('title, header fields and tasks of ## Tasks only', async () => {
    const d = parseFeatureDocument(DOC)
    expect(d.title).toBe('Login rate limit')
    expect(d.objective).toBe('limit failed logins')
    expect(d.branch).toBe('feat/rate-limit')
    expect(d.tests).toBe('npm test')
    expect(d.tasks.map((t) => t.id)).toEqual(['T1', 'T2', 'T3', 'T4', 'T5', 'T6'])
    expect(d.tasks[0]).toEqual({ id: 'T1', status: 'done', text: 'counter per account (S1)' })
    expect(d.counts).toEqual({ pending: 1, in_progress: 1, done: 1, blocked: 1, dropped: 1 })
    expect(d.unknown).toEqual(['T6'])
  })
  test('the next task is the one in progress, else the first pending', async () => {
    expect(parseFeatureDocument(DOC).next.id).toBe('T2')
    expect(parseFeatureDocument('## Tasks\n- T1 [done] a\n- T2 [pending] b\n- T3 [pending] c').next.id).toBe('T2')
    expect(parseFeatureDocument('## Tasks\n- T1 [done] a').next).toBe(undefined)
  })
  test('open while any task is pending, in progress or blocked', async () => {
    expect(parseFeatureDocument(DOC).open).toBe(true)
    expect(parseFeatureDocument('## Tasks\n- T1 [done] a\n- T2 [dropped] b').open).toBe(false)
    expect(parseFeatureDocument('## Tasks\n- T1 [blocked] a').open).toBe(true)
    expect(parseFeatureDocument('# Just started').open).toBe(true)
  })
  test('loose spellings of a state', async () => {
    const d = parseFeatureDocument('## Tasks\n* t1 [In Progress] a\n- T2 [in-progress] b')
    expect(d.tasks.map((t) => [t.id, t.status])).toEqual([['T1', 'in_progress'], ['T2', 'in_progress']])
  })
})

describe('report', () => {
  test('open documents first, with their open tasks and next', async () => {
    const report = statusReport([
      { path: 'odd/tasks/a-old.md', text: '# Old\n\n## Tasks\n- T1 [done] x' },
      { path: 'odd/tasks/rate-limit.md', text: DOC },
    ])
    const lines = report.split('\n')
    expect(lines[0]).toBe('odd/tasks/rate-limit.md: Login rate limit [open]')
    expect(report).toContain('  branch: feat/rate-limit')
    expect(report).toContain('  tasks: 1 pending, 1 in progress, 1 done, 1 blocked, 1 dropped')
    expect(report).toContain('  - T3 [pending] message "Too many attempts" (S1)')
    expect(report).not.toContain('T1 [done]')
    expect(report).toContain('  next: T2')
    expect(report).toContain('  unknown states: T6')
    expect(report).toContain('odd/tasks/a-old.md: Old [closed]')
    expect(lines.at(-1)).toBe('1 open of 2 feature documents.')
  })
  test('no documents', async () => {
    expect(statusReport([])).toContain('No feature documents')
  })
})

test('odd_status reads odd/tasks/*.md under the session directory', async ($, on) => {
  const reads: string[] = []
  on('session.cwd', () => ({ value: '/repo' }))
  on('fs.list', (_$, e) => {
    expect(e.path).toBe('/repo/odd/tasks')
    return { value: [
      { name: 'rate-limit.md', kind: 'file', size: 1, mtimeMs: 0, isLink: false },
      { name: 'notes.txt', kind: 'file', size: 1, mtimeMs: 0, isLink: false },
      { name: 'archive', kind: 'directory', size: 0, mtimeMs: 0, isLink: false },
    ] }
  })
  on('fs.read', (_$, e) => {
    reads.push(String(e.path))
    return { value: DOC }
  })
  const answer = await $.tool.call({ tool: 'mcp__vernier__odd_status' })
  expect(reads).toEqual(['/repo/odd/tasks/rate-limit.md'])
  expect(answer.result).toContain('odd/tasks/rate-limit.md: Login rate limit [open]')
})

test('odd_status with no odd/tasks directory', async ($, on) => {
  on('session.cwd', () => ({ value: '/repo' }))
  on('fs.list', () => {
    throw new Error('ENOENT')
  })
  const answer = await $.tool.call({ tool: 'mcp__vernier__odd_status' })
  expect(answer.result).toContain('No feature documents')
})
