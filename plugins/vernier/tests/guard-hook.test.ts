import { expect, test } from 'claude-code/testing'

// The permission check beneath: records what reached it.
function beneath(on, decision = 'ask') {
  const reached: any[] = []
  on('tool.check', (_$, e) => {
    reached.push(e)
    return { decision }
  })
  return reached
}

const check = ($, tool, input) => $.tool.check({ tool, input })

test('guard off (the default): nothing is refused', async ($, on) => {
  const reached = beneath(on)
  const verdict = await check($, 'Bash', { command: 'git reset --hard' })
  expect(verdict.decision).toBe('ask')
  expect(reached.length).toBe(1)
})

test('guard on: destructive commands and secrets are denied before the check beneath', { options: { guard: true } }, async ($, on) => {
  const reached = beneath(on, 'allow')
  for (const [tool, input] of [
    ['Bash', { command: 'git push --force origin main' }],
    ['Bash', { command: 'bash -c "rm -rf ~"' }],
    ['Bash', { command: 'cat .env' }],
    ['Read', { file_path: '/repo/.env' }],
    ['Write', { file_path: '/home/u/.ssh/config', content: 'x' }],
  ] as const) {
    const verdict = await check($, tool, input)
    expect(verdict.decision).toBe('deny')
    expect(verdict.reason).toContain('Vernier guard')
  }
  expect(reached.length).toBe(0)
})

test('guard on: it never approves; other calls get the verdict beneath unchanged', { options: { guard: true } }, async ($, on) => {
  let decision = 'ask'
  const reached: any[] = []
  on('tool.check', (_$, e) => {
    reached.push(e)
    return { decision }
  })
  for (decision of ['ask', 'deny', 'allow']) {
    expect((await check($, 'Bash', { command: 'git status' })).decision).toBe(decision)
  }
  decision = 'ask'
  expect((await check($, 'Read', { file_path: '/repo/.env.example' })).decision).toBe('ask')
  expect((await check($, 'Edit', { file_path: '/repo/src/a.ts' })).decision).toBe('ask')
  expect(reached.length).toBe(5)
})
