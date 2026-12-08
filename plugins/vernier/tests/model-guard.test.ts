import { expect, test } from 'claude-code/testing'

// Stubs what the guard calls beneath it: the spawn itself, env, store, clock, ui.
function stubs(on, { env = {}, resolved = 'claude-sonnet-5-5' } = {}) {
  const seen = { spawned: [] as any[], stored: undefined as any, logs: [] as string[], toasts: [] as string[] }
  on('agent.spawn', (_$, e) => {
    seen.spawned.push(e)
    return { model: e.model === 'sonnet' ? 'claude-sonnet-5-5' : resolved, agentId: 'a1' }
  })
  on('env.get', (_$, e) => ({ value: env[e.name] }))
  on('store.get', () => ({ value: seen.stored }))
  on('store.set', (_$, e) => {
    seen.stored = e.value
    return { value: { isSet: true, version: 1 } }
  })
  on('clock.now', () => ({ value: 1000 }))
  // Admission lets writers through once the context is past the backstop.
  on('session.cwd', () => ({ value: '/repo' }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 500_000, window: 1_000_000 }, rateLimits: [] } }))
  on('ui.log', (_$, e) => {
    seen.logs.push(String(e.text))
    return { value: undefined }
  })
  on('ui.toast', (_$, e) => {
    seen.toasts.push(String(e.text))
    return { value: undefined }
  })
  return seen
}

// Each launch claims its own surface, so writers that never report do not collide.
let unit = 0
const spawn = (subagentType: string, model?: string) => ({
  tool_use_id: 't1',
  prompt: `Do it.
Risk: item 6 (untested)

## Allowed edit surfaces
- src/unit-${++unit}.ts
`,
  description: 'unit',
  subagentType,
  model,
  parentModel: 'claude-opus-5-5',
})

test('a disallowed model is refused before anything starts', async ($, on) => {
  const seen = stubs(on)
  const r = await $.agent.spawn(spawn('vernier:odd-writer', 'haiku'))
  expect(r.deny).toBe('vernier:odd-writer allows models: sonnet, opus. Relaunch it without `model`.')
  expect(seen.spawned.length).toBe(0)
})

test('an allowed launch passes and is audited', async ($, on) => {
  const seen = stubs(on, { resolved: 'claude-opus-5-5' })
  const r = await $.agent.spawn(spawn('vernier:odd-writer', 'opus'))
  expect(r.model).toBe('claude-opus-5-5')
  expect(seen.spawned[0].model).toBe('opus')
  expect(seen.stored).toEqual([
    { agent: 'odd-writer', requested: 'opus', applied: 'opus', resolved: 'claude-opus-5-5', parentModel: 'claude-opus-5-5', at: 1000 },
  ])
})

test('other agents pass through untouched and unaudited', async ($, on) => {
  const seen = stubs(on)
  await $.agent.spawn(spawn('general-purpose', 'haiku'))
  expect(seen.spawned[0].model).toBe('haiku')
  expect(seen.stored).toBe(undefined)
})

test('odd-explorer moves to sonnet where haiku is Haiku 4.5', async ($, on) => {
  const seen = stubs(on, { env: { CLAUDE_CODE_USE_BEDROCK: '1' } })
  await $.agent.spawn(spawn('vernier:odd-explorer'))
  expect(seen.spawned[0].model).toBe('sonnet')
  expect(seen.logs.some((l) => l.includes('moved to sonnet'))).toBe(true)
})

test('odd-explorer keeps its default on the Anthropic API', async ($, on) => {
  const seen = stubs(on, { resolved: 'claude-haiku-5-5' })
  await $.agent.spawn(spawn('vernier:odd-explorer'))
  expect(seen.spawned[0].model).toBe(undefined)
})

test('a legacy Sonnet 4.5 warns once per session', async ($, on) => {
  const seen = stubs(on, { resolved: 'claude-sonnet-4-5' })
  await $.agent.spawn(spawn('vernier:odd-writer'))
  await $.agent.spawn(spawn('vernier:odd-writer'))
  expect(seen.toasts.length).toBe(1)
})

test('effort is dropped from a Vernier agent launch, kept for others', async ($, on) => {
  const calls: any[] = []
  on('tool.call', (_$, e) => {
    calls.push(e)
    return { result: 'ok' }
  })
  on('ui.log', () => ({ value: undefined }))
  await $.tool.call({ tool: 'Agent', subagent_type: 'vernier:odd-writer', prompt: 'x', description: 'y', effort: 'high' })
  await $.tool.call({ tool: 'Agent', subagent_type: 'general-purpose', prompt: 'x', description: 'y', effort: 'high' })
  expect('effort' in calls[0]).toBe(false)
  expect(calls[1].effort).toBe('high')
})
