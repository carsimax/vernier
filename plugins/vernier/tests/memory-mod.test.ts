import { expect, test } from 'claude-code/testing'
import { fakeFs } from './fake-fs.ts'

// Answers the mod's $ calls: session, plugin data folder, clock, and $.fs over the fake.
function wire(on, { remote = 'git@github.com:o/app.git', data = '/data', fs = fakeFs(), toplevel = '/w/app' } = {}) {
  on('process.run', (_$, e) => ({ value: e.argv.join(' ') === 'git rev-parse --show-toplevel' && toplevel ? { exitCode: 0, stdout: toplevel + '\n', stderr: '', isStdoutTruncated: false } : { exitCode: 128, stdout: '', stderr: 'not a git repository', isStdoutTruncated: false } }))
  on('process.hookEnv', () => ({ value: data ? { CLAUDE_PLUGIN_DATA: data } : {} }))
  on('session.repo', () => ({ value: { root: '/w/app', remote, internal: false, name: null } }))
  on('session.id', () => ({ value: 'S1' }))
  on('session.cwd', () => ({ value: '/w/app' }))
  on('clock.now', () => ({ value: (fs.clock += 1000) }))
  on('fs.read', async (_$, e) => ({ value: await fs.read(e.path) }))
  on('fs.write', async (_$, e) => ({ value: await fs.write(e.path, e.text, { ifVersion: e.ifVersion ?? e.options?.ifVersion }) }))
  on('fs.rename', async (_$, e) => { await fs.rename(e.from, e.to); return { value: undefined } })
  on('fs.remove', async (_$, e) => { await fs.remove(e.path); return { value: undefined } })
  on('fs.stat', async (_$, e) => ({ value: await fs.stat(e.path) }))
  on('fs.list', async (_$, e) => ({ value: await fs.list(e.path) }))
  return fs
}
const parse = (answer) => JSON.parse(answer.result)

test('save, search, get and context through the registered tools', async ($, on) => {
  const fs = wire(on)
  const project = parse(await $.tool.call({ tool: 'mcp__vernier__mem_current_project' }))
  expect(project).toEqual({ project: 'github.com/o/app', source: 'git_remote', root: '/w/app', session_id: 'S1' })
  const saved = parse(await $.tool.call({ tool: 'mcp__vernier__mem_save', title: 'Chose JWT for auth', content: 'What: JWT. Why: stateless.', type: 'decision' }))
  expect(saved.action).toBe('created')
  expect([...fs.files.keys()].some((p) => p.startsWith('/data/memory/projects/github.com_o_app-'))).toBe(true)
  const found = parse(await $.tool.call({ tool: 'mcp__vernier__mem_search', query: 'jwt' }))
  expect(found.results.map((r) => r.id)).toEqual([saved.id])
  expect(parse(await $.tool.call({ tool: 'mcp__vernier__mem_get', id: saved.id })).content).toBe('What: JWT. Why: stateless.')
  expect(parse(await $.tool.call({ tool: 'mcp__vernier__mem_context' })).notes.map((n) => n.id)).toEqual([saved.id])
})

test('without a remote the key is the repository folder name', async ($, on) => {
  wire(on, { remote: null })
  expect(parse(await $.tool.call({ tool: 'mcp__vernier__mem_current_project' }))).toMatchObject({ project: 'app', source: 'dir_basename' })
})

test('a refused argument comes back as an error the model can fix', async ($, on) => {
  wire(on)
  const answer = await $.tool.call({ tool: 'mcp__vernier__mem_save', title: 'x', content: 'y', type: 'note' })
  expect(answer.isError).toBe(true)
  expect(answer.text).toContain('type must be one of')
})

test('a failure inside a tool is reported, not thrown', async ($, on) => {
  wire(on, { data: '' })
  const answer = await $.tool.call({ tool: 'mcp__vernier__mem_stats' })
  expect(answer.isError).toBe(true)
  expect(answer.text).toContain('mem_stats failed: the plugin data folder is unknown')
})

test('mem_export writes the notes into the repository and mem_import reads them back', async ($, on) => {
  const fs = wire(on)
  const saved = parse(await $.tool.call({ tool: 'mcp__vernier__mem_save', title: 'Chose JWT for auth', content: 'What: JWT.', type: 'decision' }))
  expect(parse(await $.tool.call({ tool: 'mcp__vernier__mem_export' }))).toMatchObject({ dir: '.vernier/memory', written: 1 })
  expect(JSON.parse(fs.files.get(`/w/app/.vernier/memory/${saved.id}.json`).data).title).toBe('Chose JWT for auth')
  expect(parse(await $.tool.call({ tool: 'mcp__vernier__mem_import' }))).toEqual({ dir: '.vernier/memory', imported: 0, skipped: 1 })
})

test("in a worktree the key stays the main tree's, and notes are shared in the session's own tree", async ($, on) => {
  const fs = wire(on, { remote: null, toplevel: '/w/app-feature' })
  expect(parse(await $.tool.call({ tool: 'mcp__vernier__mem_current_project' }))).toMatchObject({ project: 'app', root: '/w/app-feature' })
  const saved = parse(await $.tool.call({ tool: 'mcp__vernier__mem_save', title: 'Chose JWT for auth', content: 'What: JWT.', type: 'decision' }))
  await $.tool.call({ tool: 'mcp__vernier__mem_export' })
  expect(fs.files.has(`/w/app-feature/.vernier/memory/${saved.id}.json`)).toBe(true)
  expect(fs.files.has(`/w/app/.vernier/memory/${saved.id}.json`)).toBe(false)
})

test('outside git the session folder is the root', async ($, on) => {
  wire(on, { remote: null, toplevel: '' })
  expect(parse(await $.tool.call({ tool: 'mcp__vernier__mem_current_project' }))).toMatchObject({ root: '/w/app' })
})
