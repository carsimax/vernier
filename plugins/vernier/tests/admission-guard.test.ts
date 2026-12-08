import { expect, test } from 'claude-code/testing'

// Stubs what admission calls beneath it: the spawn, the file system, the
// session's directory, context and transcript.
function stubs(on, { files = [] as string[], tokens = undefined as number | undefined } = {}) {
  const seen = { spawned: [] as any[], ids: 0 }
  on('agent.spawn', (_$, e) => {
    seen.spawned.push(e)
    return { model: 'claude-sonnet-5-5', agentId: `agent-${++seen.ids}` }
  })
  on('agent.report', (_$, e) => ({ text: e.text }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens, window: 200_000 }, rateLimits: [] } }))
  on('fs.stat', (_$, e) => {
    if (e.path === '/repo/odd/tasks') return { value: { kind: 'dir', size: 0, mtimeMs: 0, isLink: false, realPath: '/repo/odd/tasks' } }
    if (files.includes(e.path)) return { value: { kind: 'file', size: 1, mtimeMs: 0, isLink: false, realPath: e.path } }
    throw new Error(`stat ${e.path} failed: ENOENT`)
  })
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: { isSet: true, version: 1 } }))
  on('clock.now', () => ({ value: 1000 }))
  on('env.get', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))
  return seen
}

const launch = (subagentType: string, prompt: string, extra = {}) => ({
  tool_use_id: 't1',
  prompt,
  description: 'unit',
  subagentType,
  parentModel: 'claude-opus-5-5',
  background: false,
  fork: false,
  ...extra,
})

const writerPrompt = (surface: string, spec = 'Spec: odd/tasks/login.md T1') =>
  `${spec}\n\nDo the unit.\n\n## Allowed edit surfaces\n- ${surface}\n\n## Checks\nnpm test\n`

const DOC = '/repo/odd/tasks/login.md'

test('a writer for a task of an existing feature document starts', async ($, on) => {
  const seen = stubs(on, { files: [DOC] })
  const r = await $.agent.spawn(launch('vernier:odd-writer', writerPrompt('src/w1.ts')))
  expect(r.deny).toBe(undefined)
  expect(seen.spawned.length).toBe(1)
  await $.agent.report({ agentId: r.agentId, subagentType: 'vernier:odd-writer', provider: { plugin: 'vernier', tier: 'user' }, status: 'completed', text: 'done' })
})

test('a writer with no reason to delegate is refused before it starts', async ($, on) => {
  const seen = stubs(on)
  const r = await $.agent.spawn(launch('vernier:odd-writer', writerPrompt('src/w2.ts', 'Small fix.')))
  expect(r.deny).toMatch(/^Writer refused: a writer runs only for a task of an existing feature document/)
  expect(seen.spawned.length).toBe(0)
})

test('a Spec line naming a missing document is no reason', async ($, on) => {
  stubs(on)
  const r = await $.agent.spawn(launch('vernier:odd-writer', writerPrompt('src/w3.ts')))
  expect(r.deny).toMatch(/^Writer refused: a writer runs only/)
})

test('a writer with bad surfaces is told what to fix', async ($, on) => {
  stubs(on, { files: [DOC] })
  const r = await $.agent.spawn(launch('vernier:odd-writer', writerPrompt('.')))
  expect(r.deny).toMatch(/^Writer refused: Allowed edit surfaces entry "- \." \(line 1\) names the whole repository/)
})

test('a writer past the context backstop starts', async ($, on) => {
  const seen = stubs(on, { tokens: 40_000 })
  const r = await $.agent.spawn(launch('vernier:odd-writer', writerPrompt('src/w4.ts', 'Do it.')))
  expect(r.deny).toBe(undefined)
  expect(seen.spawned.length).toBe(1)
  await $.agent.report({ agentId: r.agentId, subagentType: 'vernier:odd-writer', provider: { plugin: 'vernier', tier: 'user' }, status: 'completed', text: '' })
})

// A model response whose blocks are still arriving: the engine starts the
// first Agent call before the second one is generated.
function pendingStep($, on, toolUses: any[]) {
  let finish = () => {}
  let started = () => {}
  const isStarted = new Promise<void>((r) => { started = r })
  const gate = new Promise<void>((r) => { finish = r })
  on('turn.step', async function* () {
    started()
    await gate
    return { turnId: 'turn-1', index: 0, answer: '', toolUses, stopReason: 'tool_use' }
  })
  const stream = $.turn.step({ turnId: 'turn-1', index: 0, model: 'claude-opus-5-5', messageCount: 1 })
  const drained = (async () => { for await (const _ of stream); })()
  return { isStarted, finish: async () => { finish(); await drained } }
}

test('two disjoint writers launched together start; an overlapping third waits', async ($, on) => {
  const a = writerPrompt('src/p/a.ts', 'Unit A.')
  const b = writerPrompt('src/p/b.ts', 'Unit B.')
  const use = (prompt: string) => ({ name: 'Agent', input: { subagent_type: 'vernier:odd-writer', prompt } })
  const seen = stubs(on, { files: [DOC] })
  const step = pendingStep($, on, [use(a), use(b)])
  await step.isStarted
  const pa = $.agent.spawn(launch('vernier:odd-writer', a))
  const pb = $.agent.spawn(launch('vernier:odd-writer', b))
  await step.finish()
  const [ra, rb] = await Promise.all([pa, pb])
  expect([ra.deny, rb.deny]).toEqual([undefined, undefined])

  const r3 = await $.agent.spawn(launch('vernier:odd-writer', writerPrompt('src/p')))
  expect(r3.deny).toMatch(/^Writer refused: its Allowed edit surfaces overlap a running writer/)
  expect(r3.deny).toMatch(/`src\/p` overlaps `src\/p\/a.ts`/)
  expect(seen.spawned.length).toBe(2)

  // Once both report, the same launch starts.
  for (const r of [ra, rb]) {
    await $.agent.report({ agentId: r.agentId, subagentType: 'vernier:odd-writer', provider: { plugin: 'vernier', tier: 'user' }, status: 'completed', text: '' })
  }
  const r4 = await $.agent.spawn(launch('vernier:odd-writer', writerPrompt('src/p')))
  expect(r4.deny).toBe(undefined)
  await $.agent.report({ agentId: r4.agentId, subagentType: 'vernier:odd-writer', provider: { plugin: 'vernier', tier: 'user' }, status: 'completed', text: '' })
})

test('writers whose message also calls another tool are no batch', async ($, on) => {
  const a = writerPrompt('src/r/a.ts', 'Unit A.')
  const b = writerPrompt('src/r/b.ts', 'Unit B.')
  const use = (prompt: string) => ({ name: 'Agent', input: { subagent_type: 'vernier:odd-writer', prompt } })
  stubs(on)
  const step = pendingStep($, on, [use(a), use(b), { name: 'Read', input: { file_path: 'x' } }])
  await step.isStarted
  const pa = $.agent.spawn(launch('vernier:odd-writer', a))
  await step.finish()
  expect((await pa).deny).toMatch(/^Writer refused: a writer runs only/)
})

test('a writer in another directory does not conflict', async ($, on) => {
  stubs(on, { files: [DOC, '/elsewhere/odd/tasks/login.md'] })
  const r1 = await $.agent.spawn(launch('vernier:odd-writer', writerPrompt('src/q.ts')))
  const r2 = await $.agent.spawn(launch('vernier:odd-writer', writerPrompt('src/q.ts'), { cwd: '/elsewhere' }))
  expect(r1.deny).toBe(undefined)
  // /elsewhere has no odd/tasks directory in the stub, so only the spec check refuses it.
  expect(r2.deny).toMatch(/^Writer refused: a writer runs only/)
  await $.agent.report({ agentId: r1.agentId, subagentType: 'vernier:odd-writer', provider: { plugin: 'vernier', tier: 'user' }, status: 'completed', text: '' })
})

test('a verifier needs a Risk: item line', async ($, on) => {
  const seen = stubs(on)
  const refused = await $.agent.spawn(launch('vernier:odd-verifier', 'Verify the change. Risk: none.'))
  expect(refused.deny).toMatch(/^Verifier refused: an independent verifier runs only/)
  const admitted = await $.agent.spawn(launch('vernier:odd-verifier', 'Verify the change.\nRisk: item 3 (renames --out)\nBaseline: abc1234'))
  expect(admitted.deny).toBe(undefined)
  expect(seen.spawned.length).toBe(1)
})

test('other agents pass through', async ($, on) => {
  const seen = stubs(on)
  await $.agent.spawn(launch('general-purpose', 'anything'))
  await $.agent.spawn(launch('vernier:odd-explorer', 'find the parser'))
  expect(seen.spawned.length).toBe(2)
})

test('Controlled Engineering on: writer and verifier launches carry their section', { options: { controlled_engineering: true } }, async ($, on) => {
  const seen = stubs(on, { files: [DOC] })
  const w = await $.agent.spawn(launch('vernier:odd-writer', writerPrompt('src/ce.ts')))
  await $.agent.spawn(launch('vernier:odd-verifier', 'Verify.\nRisk: item 2 (tokens)'))
  expect(seen.spawned[0].prompt).toMatch(/## Controlled Engineering[\s\S]*End your report with `Additions: none`/)
  expect(seen.spawned[1].prompt).toMatch(/## Controlled Engineering[\s\S]*report that check as unverified/)
  expect(seen.spawned[1].prompt).not.toMatch(/Additions:/)
  await $.agent.report({ agentId: w.agentId, subagentType: 'vernier:odd-writer', provider: { plugin: 'vernier', tier: 'user' }, status: 'completed', text: '' })
})

test('Controlled Engineering off by default: prompts pass unchanged', async ($, on) => {
  const seen = stubs(on, { files: [DOC] })
  const prompt = writerPrompt('src/ce-off.ts')
  const w = await $.agent.spawn(launch('vernier:odd-writer', prompt))
  expect(seen.spawned[0].prompt).toBe(prompt)
  await $.agent.report({ agentId: w.agentId, subagentType: 'vernier:odd-writer', provider: { plugin: 'vernier', tier: 'user' }, status: 'completed', text: '' })
})
