import { describe, expect, test } from 'claude-code/testing'
import { MemoryStore, CONTENT_LIMIT } from '../hooks/lib/memory/store.js'
import { MEMORY_TOOLS, HANDLERS, Memory, runMemoryTool, SNIPPET, SUMMARY_PREVIEW } from '../hooks/lib/memory/tools.js'
import { fakeFs } from './fake-fs.ts'
import { projectDirName } from '../hooks/lib/memory/project.js'

let seed = 11
const random = async () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

function setup({ sessionId = 'S1', project = true, logLimit = 64, fs = fakeFs() } = {}) {
  const now = async () => (fs.clock += 1000)
  const open = (dir, key) => new MemoryStore({ fs, dir, key, now, random, logLimit })
  const stores = { project: project ? open('/d/projects/app', 'github.com/o/app') : undefined, personal: open('/d/personal', 'personal') }
  const memory = new Memory({ project: project ? { key: 'github.com/o/app', source: 'git_remote', root: '/w/app' } : undefined, sessionId, stores, now, random })
  const call = async (name, input = {}) => {
    const out = await runMemoryTool(memory, name, input)
    return out.deny !== undefined ? { error: out.deny } : JSON.parse(out.result)
  }
  return { fs, stores, memory, call }
}
const save = (call, over = {}) => call('mem_save', { title: 'Chose JWT for auth', content: 'What: JWT tokens. Why: stateless.', type: 'decision', ...over })

test('the memory-recall eval seeds the directory this key maps to', () => {
  // evals/memory-recall/fixture.sh writes there; change both together.
  expect(projectDirName('github.com/acme/shop')).toBe('github.com_acme_shop-913ae9ad')
})

describe('tool definitions', () => {
  test('every tool has a handler, a description and an object schema', () => {
    expect(MEMORY_TOOLS.map((t) => t.name).sort()).toEqual(Object.keys(HANDLERS).sort())
    for (const t of MEMORY_TOOLS) {
      expect(t.description.length).toBeGreaterThan(40)
      expect(t.inputSchema.type).toBe('object')
      for (const r of t.inputSchema.required ?? []) expect(Object.keys(t.inputSchema.properties)).toContain(r)
    }
  })
  test('an unknown tool name is refused', async () => {
    const { memory } = setup()
    expect((await runMemoryTool(memory, 'mem_nope', {})).deny).toContain('Unknown')
  })
})

describe('mem_current_project', () => {
  test('reports the key, its source and the session', async () => {
    const { call } = setup()
    expect(await call('mem_current_project')).toEqual({ project: 'github.com/o/app', source: 'git_remote', root: '/w/app', session_id: 'S1' })
  })
  test('without a project, says so and points to personal notes', async () => {
    const { call } = setup({ project: false })
    expect((await call('mem_current_project')).error).toContain('personal')
    expect((await save(call)).error).toContain('No memory project')
    expect((await save(call, { scope: 'personal' })).action).toBe('created')
  })
})

describe('mem_save and mem_get', () => {
  test('creates a note with its session and project, and reads it back whole', async () => {
    const { call, stores } = setup()
    const saved = await save(call, { topic_key: 'architecture/auth' })
    expect(saved).toEqual({ id: saved.id, action: 'created', scope: 'project', topic_key: 'architecture/auth' })
    expect(saved.id).toMatch(/^obs-/)
    const got = await call('mem_get', { id: saved.id })
    expect(got).toMatchObject({ id: saved.id, title: 'Chose JWT for auth', type: 'decision', scope: 'project', status: 'active', session_id: 'S1', project: 'github.com/o/app', topic_key: 'architecture/auth' })
    expect(got.created_at).toMatch(/^\d{4}-\d\d-\d\dT/)
    const sessions = (await stores.project.entities()).filter((e) => e.kind === 'session')
    expect(sessions.map((s) => s.id)).toEqual(['S1'])
    const started = sessions[0].started_at
    await save(call, { title: 'Second' })
    const again = (await stores.project.entities()).filter((e) => e.kind === 'session')
    expect(again.length).toBe(1)
    expect(again[0].started_at).toBe(started)
  })
  test('the same topic_key and scope updates the note in place', async () => {
    const { call } = setup()
    const first = await save(call, { topic_key: 'architecture/auth' })
    const before = await call('mem_get', { id: first.id })
    const second = await save(call, { topic_key: 'architecture/auth', title: 'Moved auth to sessions', content: 'Sessions now.' })
    expect(second).toMatchObject({ id: first.id, action: 'updated' })
    const after = await call('mem_get', { id: first.id })
    expect(after.title).toBe('Moved auth to sessions')
    expect(after.created_at).toBe(before.created_at)
    expect(after.updated_at > before.updated_at).toBe(true)
    expect((await call('mem_search', { query: 'auth' })).results.length).toBe(1)
  })
  test('the same topic_key in another scope is another note', async () => {
    const { call } = setup()
    const a = await save(call, { topic_key: 'style/naming' })
    const b = await save(call, { topic_key: 'style/naming', scope: 'personal' })
    expect(b.id).not.toBe(a.id)
    expect(b.action).toBe('created')
  })
  test('a personal note goes to the personal store', async () => {
    const { call, stores } = setup()
    await save(call, { scope: 'personal', title: 'Prefers Spanish replies', type: 'preference' })
    expect((await stores.personal.entities()).map((e) => e.title)).toEqual(['Prefers Spanish replies'])
    expect((await stores.project.entities()).filter((e) => e.kind === 'observation')).toEqual([])
  })
  test('bad arguments are refused with how to fix them', async () => {
    const { call } = setup()
    expect((await save(call, { title: '  ' })).error).toContain('title is required')
    expect((await save(call, { title: 'x'.repeat(201) })).error).toContain('200')
    expect((await save(call, { content: '' })).error).toContain('content is required')
    expect((await save(call, { content: 'x'.repeat(CONTENT_LIMIT + 1) })).error).toContain('bytes')
    expect((await save(call, { type: 'note' })).error).toContain('bugfix')
    expect((await save(call, { scope: 'team' })).error).toContain('scope')
    expect((await save(call, { topic_key: 'auth model' })).error).toContain('without spaces')
    expect((await call('mem_get', { id: 'obs-nope' })).error).toContain('No memory note')
    expect((await call('mem_get', {})).error).toContain('No memory note')
  })
  test('a session entity cannot be read as a note', async () => {
    const { call } = setup()
    await save(call)
    expect((await call('mem_get', { id: 'S1' })).error).toContain('No memory note')
  })
})

describe('mem_search', () => {
  test('ranks project and personal notes together, with a snippet', async () => {
    const { call } = setup()
    const a = await save(call, { title: 'Retry policy for payments', content: 'Retry twice. ' + 'x '.repeat(400), type: 'decision' })
    await save(call, { title: 'Prefers small commits', content: 'One work unit per commit.', type: 'preference', scope: 'personal' })
    await save(call, { title: 'Fixed flaky test', content: 'The retry loop raced.', type: 'bugfix' })
    const all = await call('mem_search', { query: 'retry' })
    expect(all.results.map((r) => r.id)[0]).toBe(a.id)
    expect(all.results.length).toBe(2)
    expect(all.results[0].snippet.length).toBe(SNIPPET + 1)
    expect(all.results[0].score).toBeGreaterThan(0)
    expect((await call('mem_search', { query: 'commits' })).results.map((r) => r.scope)).toEqual(['personal'])
    expect((await call('mem_search', { query: 'commits', scope: 'project' })).results).toEqual([])
    expect((await call('mem_search', { query: 'retry', type: 'bugfix' })).results.map((r) => r.title)).toEqual(['Fixed flaky test'])
    expect((await call('mem_search', { query: 'retry', limit: 1 })).results.length).toBe(1)
  })
  test('a stronger personal match comes before a weaker project one', async () => {
    const { call } = setup()
    await save(call, { title: 'Release notes', content: 'Mention tabs once among many other words here and there.' })
    await save(call, { title: 'Tabs over spaces', content: 'Tabs, always tabs.', type: 'preference', scope: 'personal' })
    expect((await call('mem_search', { query: 'tabs' })).results.map((r) => r.scope)).toEqual(['personal', 'project'])
  })
  test('no match says what to try next', async () => {
    const { call } = setup()
    await save(call)
    const out = await call('mem_search', { query: 'kubernetes' })
    expect(out.results).toEqual([])
    expect(out.note).toContain('mem_context')
  })
  test('bad arguments are refused', async () => {
    const { call } = setup()
    expect((await call('mem_search', { query: ' ' })).error).toContain('query')
    expect((await call('mem_search', { query: 'a', limit: 0 })).error).toContain('limit')
    expect((await call('mem_search', { query: 'a', limit: 2.5 })).error).toContain('limit')
    expect((await call('mem_search', { query: 'a', scope: 'team' })).error).toContain('scope')
    expect((await call('mem_search', { query: 'a', type: 'note' })).error).toContain('type')
  })
})

describe('mem_update and mem_delete', () => {
  test('changes only the fields given', async () => {
    const { call } = setup()
    const { id } = await save(call, { topic_key: 'architecture/auth' })
    expect(await call('mem_update', { id, status: 'needs_review' })).toEqual({ id, updated: ['status'] })
    const got = await call('mem_get', { id })
    expect(got).toMatchObject({ title: 'Chose JWT for auth', status: 'needs_review', topic_key: 'architecture/auth' })
    expect((await call('mem_search', { query: 'jwt' })).results[0].status).toBe('needs_review')
    await call('mem_update', { id, topic_key: '' })
    expect((await call('mem_get', { id })).topic_key).toBe(undefined)
  })
  test('refuses a scope change, an empty change and an unknown id', async () => {
    const { call } = setup()
    const { id } = await save(call)
    expect((await call('mem_update', { id, scope: 'personal' })).error).toContain('cannot change')
    expect((await call('mem_update', { id })).error).toContain('Nothing to change')
    expect((await call('mem_update', { id, type: 'note' })).error).toContain('type')
    expect((await call('mem_update', { id: 'obs-x', title: 'y' })).error).toContain('No memory note')
  })
  test('a deleted note is gone from get and search', async () => {
    const { call } = setup()
    const { id } = await save(call)
    expect(await call('mem_delete', { id })).toEqual({ deleted: id, title: 'Chose JWT for auth' })
    expect((await call('mem_get', { id })).error).toContain('No memory note')
    expect((await call('mem_search', { query: 'jwt' })).results).toEqual([])
    expect((await call('mem_delete', { id })).error).toContain('No memory note')
  })
  test('updates and deletes reach personal notes too', async () => {
    const { call } = setup()
    const { id } = await save(call, { scope: 'personal' })
    await call('mem_update', { id, title: 'Renamed' })
    expect((await call('mem_get', { id })).title).toBe('Renamed')
    await call('mem_delete', { id })
    expect((await call('mem_get', { id })).error).toBeDefined()
  })
})

describe('sessions and context', () => {
  test('a summary replaces the earlier one and keeps the start', async () => {
    const { call, stores } = setup()
    await save(call)
    const started = (await stores.project.entities()).find((e) => e.id === 'S1').started_at
    expect(await call('mem_session_summary', { content: '## Goal\nfirst' })).toEqual({ session_id: 'S1', saved: true })
    await call('mem_session_summary', { content: '## Goal\nsecond' })
    const s = (await stores.project.entities()).find((e) => e.id === 'S1')
    expect(s.summary).toBe('## Goal\nsecond')
    expect(s.started_at).toBe(started)
  })
  test('a summary needs content, a session and a project', async () => {
    expect((await setup().call('mem_session_summary', { content: ' ' })).error).toContain('content')
    expect((await setup({ sessionId: null }).call('mem_session_summary', { content: 'x' })).error).toContain('no id')
    expect((await setup({ project: false }).call('mem_session_summary', { content: 'x' })).error).toContain('No memory project')
  })
  test('context lists recent summaries, recent notes and personal notes', async () => {
    const fs = fakeFs()
    const old = setup({ fs, sessionId: 'S0' })
    await save(old.call, { title: 'Old note' })
    await old.call('mem_session_summary', { content: 'x'.repeat(SUMMARY_PREVIEW + 10) })
    const cur = setup({ fs, sessionId: 'S1' })
    await save(cur.call, { title: 'New note' })
    await save(cur.call, { title: 'Likes tabs', scope: 'personal', type: 'preference' })
    const ctx = await cur.call('mem_context')
    expect(ctx.project).toBe('github.com/o/app')
    expect(ctx.sessions.map((s) => [s.session_id, !!s.current])).toEqual([['S1', true], ['S0', false]])
    expect(ctx.sessions[1].truncated).toBe(true)
    expect(ctx.sessions[1].summary.length).toBe(SUMMARY_PREVIEW + 1)
    expect(ctx.notes.map((n) => n.title)).toEqual(['New note', 'Old note'])
    expect(ctx.personal.map((n) => n.title)).toEqual(['Likes tabs'])
    expect((await cur.call('mem_context', { notes: 1, sessions: 1 })).notes.length).toBe(1)
    expect((await cur.call('mem_context', { notes: 0 })).error).toBeDefined()
  })
  test('a session that saved nothing and wrote no summary is left out of context', async () => {
    const fs = fakeFs()
    const a = setup({ fs, sessionId: 'S0' })
    await save(a.call)
    expect((await setup({ fs, sessionId: 'S9' }).call('mem_context')).sessions).toEqual([])
  })
})

describe('mem_timeline', () => {
  test('shows the notes around one within its session', async () => {
    const fs = fakeFs()
    const s1 = setup({ fs, sessionId: 'S1' })
    const ids = []
    for (const t of ['a', 'b', 'c', 'd', 'e']) ids.push((await save(s1.call, { title: t })).id)
    await save(setup({ fs, sessionId: 'S2' }).call, { title: 'other session' })
    const out = await s1.call('mem_timeline', { id: ids[2], before: 1, after: 1 })
    expect(out.within).toBe('session S1')
    expect(out.notes.map((n) => [n.title, !!n.focus])).toEqual([['b', false], ['c', true], ['d', false]])
    expect((await s1.call('mem_timeline', { id: ids[0] })).notes.map((n) => n.title)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
  test('without a session, across the project', async () => {
    const fs = fakeFs()
    const a = setup({ fs, sessionId: null })
    const x = await save(a.call, { title: 'x' })
    await save(setup({ fs, sessionId: 'S2' }).call, { title: 'y' })
    const out = await a.call('mem_timeline', { id: x.id })
    expect(out.within).toBe('project')
    expect(out.notes.map((n) => n.title)).toEqual(['x', 'y'])
    expect((await a.call('mem_timeline', { id: x.id, before: 21 })).error).toBeDefined()
    expect((await a.call('mem_timeline', { id: 'obs-x' })).error).toContain('No memory note')
  })
})

describe('mem_stats and compaction', () => {
  test('counts notes by type and status, sessions and storage', async () => {
    const { call } = setup()
    const { id } = await save(call)
    await save(call, { type: 'bugfix', title: 'Fixed it' })
    await save(call, { scope: 'personal', type: 'preference' })
    await call('mem_update', { id, status: 'needs_review' })
    const s = await call('mem_stats')
    expect(s.project).toBe('github.com/o/app')
    expect(s.project_memory).toMatchObject({ notes: 2, by_type: { decision: 1, bugfix: 1 }, by_status: { active: 1, needs_review: 1 }, sessions: 1 })
    expect(s.project_memory.storage.log_files).toBeGreaterThan(0)
    expect(s.personal_memory).toMatchObject({ notes: 1, sessions: 0 })
  })
  test('writes compact the store once the log passes its limit', async () => {
    const { call, fs } = setup({ logLimit: 3 })
    for (let i = 0; i < 5; i++) await save(call, { title: `n${i}` })
    expect(fs.files.has('/d/projects/app/manifest.json')).toBe(true)
    const s = await call('mem_stats')
    expect(s.project_memory.storage.generation).toBeGreaterThan(0)
    expect(s.project_memory.notes).toBe(5)
    expect((await call('mem_search', { query: 'n4' })).results.length).toBe(1)
  })
})
