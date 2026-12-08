import { expect, test } from 'claude-code/testing'

// Stubs the tools beneath, git, the session's directory and context, the status line.
function stubs(on, { git = {} as Record<string, string>, tokens = undefined as number | undefined, text = 'out' } = {}) {
  const seen = { calls: [] as any[], status: [] as any[], git: [] as string[], submitted: [] as any[] }
  on('tool.call', (_$, e) => {
    seen.calls.push(e)
    return { result: text, text }
  })
  on('process.run', (_$, e) => {
    const key = e.argv.slice(1).join(' ')
    seen.git.push(key)
    const out = Object.entries(git).find(([k]) => key.startsWith(k))?.[1]
    return { value: { exitCode: out === undefined ? 1 : 0, stdout: out ?? '', stderr: '', isStdoutTruncated: false } }
  })
  on('session.cwd', () => ({ value: '/repo' }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens, window: 200_000 }, rateLimits: [] } }))
  on('ui.status', (_$, e) => {
    seen.status.push(e.text)
    return { value: undefined }
  })
  on('ui.log', () => ({ value: undefined }))
  on('prompt.submit', (_$, e) => {
    seen.submitted.push(e)
    return { text: e.text }
  })
  on('turn.complete', (_$, e) => ({ text: e.answer }))
  return seen
}

const newPrompt = ($) => $.prompt.submit({ text: 'next task', origin: { kind: 'composer' } })
const endTurn = ($, answer = 'Done.') =>
  $.turn.complete({ turnId: 't1', reason: 'answer', answer, durationMs: 1, isAborted: false })

test('the fourth lookup in a prompt carries the exploration notice, once', async ($, on) => {
  stubs(on)
  await newPrompt($)
  const results = []
  for (let i = 0; i < 5; i++) results.push(await $.tool.call({ tool: 'Read', file_path: `f${i}.ts` }))
  expect(results.map((r) => r.context?.length ?? 0)).toEqual([0, 0, 0, 1, 0])
  expect(results[3].context[0]).toMatch(/^Vernier exploration budget: 4 lookups/)

  // A new prompt starts the count again.
  await newPrompt($)
  for (let i = 0; i < 3; i++) expect((await $.tool.call({ tool: 'Grep', pattern: 'x' })).context).toBe(undefined)
  expect((await $.tool.call({ tool: 'Grep', pattern: 'x' })).context[0]).toMatch(/^Vernier exploration budget: 4 lookups/)
})

test('a subagent lookup does not count', async ($, on) => {
  stubs(on)
  await newPrompt($)
  for (let i = 0; i < 5; i++) expect((await $.tool.call({ tool: 'Read', file_path: 'a', agentId: 'sub-1' })).context).toBe(undefined)
})

test('crossing the context backstop attaches one notice', async ($, on) => {
  stubs(on, { tokens: 50_000 })
  await newPrompt($)
  const first = await $.tool.call({ tool: 'Edit', file_path: 'a', old_string: 'x', new_string: 'y' })
  const second = await $.tool.call({ tool: 'Edit', file_path: 'a', old_string: 'x', new_string: 'y' })
  expect(first.context[0]).toMatch(/^Vernier context backstop: this conversation holds 50,000 tokens/)
  expect(second.context).toBe(undefined)
})

test('a commit adding conflict markers is refused before it runs', async ($, on) => {
  const seen = stubs(on, {
    git: { 'diff --cached': 'diff --git a/a.ts b/a.ts\n+++ b/a.ts\n+<<<<<<< HEAD\n+=======\n+>>>>>>> topic\n' },
  })
  const r = await $.tool.call({ tool: 'Bash', command: 'git commit -m "merge"' })
  expect(r.deny).toMatch(/^Commit refused by Vernier: .* `a.ts`/)
  expect(seen.calls.length).toBe(0)
})

test('markers only in a path the command does not add pass', async ($, on) => {
  const seen = stubs(on, {
    git: {
      'diff --cached': '',
      'diff HEAD -U0 --no-color --no-ext-diff --no-renames -- src/ok.ts': '',
      'diff HEAD': 'diff --git a/a.ts b/a.ts\n+++ b/a.ts\n+<<<<<<< HEAD\n+=======\n+>>>>>>> topic\n',
    },
  })
  const r = await $.tool.call({ tool: 'Bash', command: 'git add src/ok.ts && git commit -m x' })
  expect(r.deny).toBe(undefined)
  expect(seen.calls.length).toBe(1)
})

test('a clean commit on a feature branch reports its slice', async ($, on) => {
  stubs(on, {
    git: {
      'diff --cached': '',
      'symbolic-ref -q --short HEAD': 'feat/x',
      'symbolic-ref -q --short refs/remotes/origin/HEAD': 'origin/main',
      'merge-base': 'abc',
      'rev-list': '1',
      'diff --numstat': '10\t2\tsrc/a.ts\0',
    },
  })
  const r = await $.tool.call({ tool: 'Bash', command: 'git commit -m "feat: x"' })
  expect(r.deny).toBe(undefined)
  expect(r.context).toEqual(['Vernier commit slice: 12 authored lines in 1 commit on feat/x since origin/main (lock files excluded). 388 lines left in the ~400-line slice.'])
})

test('a final Risk: item without a verifier queues one reminder', async ($, on) => {
  const seen = stubs(on)
  const risky = 'Done.\nRisk: item 3 (renames --out)'
  await newPrompt($)
  await $.tool.call({ tool: 'Edit', file_path: 'src/cli.js', old_string: 'a', new_string: 'b' })
  await endTurn($, risky)
  await new Promise((r) => setTimeout(r, 0))
  const reminders = seen.submitted.filter((e) => e.text.startsWith('Vernier verification reminder'))
  expect(reminders.length).toBe(1)
  expect(reminders[0].text).toMatch(/declares `Risk: item 3`/)

  // The reminder's own prompt does not reset the state, so its turn earns no second one.
  await $.prompt.submit({ text: reminders[0].text, origin: { kind: 'plugin', name: 'vernier' } })
  await endTurn($, risky)
  await new Promise((r) => setTimeout(r, 0))
  // The queued reminder and the test's own replay of it; no third.
  expect(seen.submitted.filter((e) => e.text.startsWith('Vernier verification reminder')).length).toBe(2)
})

test('a verifier attempt, even a refused one, silences the reminder', async ($, on) => {
  const seen = stubs(on)
  on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'v1' }))
  on('env.get', () => ({ value: undefined }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: { isSet: true, version: 1 } }))
  on('clock.now', () => ({ value: 1 }))
  on('fs.stat', () => { throw new Error('stat failed: ENOENT') })
  await newPrompt($)
  const r = await $.agent.spawn({ tool_use_id: 't', prompt: 'Verify. Risk: none.', description: 'v', subagentType: 'vernier:odd-verifier', parentModel: 'claude-opus-5-5', background: false, fork: false })
  expect(r.deny).toMatch(/^Verifier refused/)
  await $.tool.call({ tool: 'Edit', file_path: 'src/cli.js', old_string: 'a', new_string: 'b' })
  await endTurn($, 'Risk: item 3 (x)')
  await new Promise((r) => setTimeout(r, 0))
  expect(seen.submitted.length).toBe(1)
})

test('odd_phase shows the phase and clears it at the end of the turn', async ($, on) => {
  const seen = stubs(on)
  expect((await $.tool.call({ tool: 'mcp__vernier__odd_phase', phase: 'implementing' })).result).toBe('phase: implementing')
  const bad = await $.tool.call({ tool: 'mcp__vernier__odd_phase', phase: 'coding' })
  expect(bad.isError).toBe(true)
  expect(bad.text).toMatch(/^Unknown phase "coding"/)
  await endTurn($)
  expect(seen.status).toEqual(['ODD · implementing…', undefined])
})

test('a Risk line on a proposal, with only reads in the prompt, gets no reminder', async ($, on) => {
  const seen = stubs(on)
  await newPrompt($)
  await $.tool.call({ tool: 'Read', file_path: 'db/migrations/001_users.sql' })
  await $.tool.call({ tool: 'Bash', command: 'git status' })
  await endTurn($, 'Write 002_users.sql instead?\nRisk: item 1 (migration)')
  await new Promise((r) => setTimeout(r, 0))
  expect(seen.submitted.length).toBe(1)

  // The same answer after an edit is reminded.
  await newPrompt($)
  await $.tool.call({ tool: 'Write', file_path: 'db/migrations/002_users.sql', content: 'x' })
  await endTurn($, 'Wrote 002.\nRisk: item 1 (migration)')
  await new Promise((r) => setTimeout(r, 0))
  expect(seen.submitted.filter((e) => e.text.startsWith('Vernier verification reminder')).length).toBe(1)
})
