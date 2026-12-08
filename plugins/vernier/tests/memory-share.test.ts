import { describe, expect, test } from 'claude-code/testing'
import { MemoryStore } from '../hooks/lib/memory/store.js'
import { Memory, runMemoryTool } from '../hooks/lib/memory/tools.js'
import { noteFile, parseNote, FILE_LIMIT, SHARE_DIR } from '../hooks/lib/memory/share.js'
import { fakeFs } from './fake-fs.ts'

let seed = 7
const random = async () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const KEY = 'github.com/o/app'
const DIR = `/w/app/${SHARE_DIR}`

// One machine: its own plugin data folder, the shared repository at /w/app.
function machine(fs, name, { sessionId = `S-${name}`, project = true } = {}) {
  const now = async () => (fs.clock += 1000)
  const open = (dir, key) => new MemoryStore({ fs, dir, key, now, random })
  const stores = { project: project ? open(`/${name}/projects/app`, KEY) : undefined, personal: open(`/${name}/personal`, 'personal') }
  const memory = new Memory({ project: project ? { key: KEY, source: 'git_remote', root: '/w/app' } : undefined, sessionId, stores, now, random, fs })
  const call = async (tool, input = {}) => {
    const out = await runMemoryTool(memory, tool, input)
    return out.deny !== undefined ? { error: out.deny } : JSON.parse(out.result)
  }
  const notes = async () => (await stores.project.entities()).filter((e) => e.kind === 'observation').sort((a, b) => (a.id < b.id ? -1 : 1))
  return { stores, call, notes }
}
const save = (m, over = {}) => m.call('mem_save', { title: 'Chose JWT for auth', content: 'What: JWT.\nWhy: stateless.', type: 'decision', ...over })
const shared = (fs) => [...fs.files.keys()].filter((p) => p.startsWith(DIR + '/')).map((p) => p.slice(DIR.length + 1)).sort()
const logCount = (fs, name) => [...fs.files.keys()].filter((p) => p.startsWith(`/${name}/projects/app/log/`)).length

describe('round trip', () => {
  test('notes exported on one machine import on another with every field', async () => {
    const fs = fakeFs()
    const a = machine(fs, 'a')
    const one = await save(a, { topic_key: 'architecture/auth' })
    const two = await save(a, { title: 'Fixed double charge', content: 'Retry without idempotency key — ñandú', type: 'bugfix' })
    await a.call('mem_update', { id: two.id, status: 'needs_review' })
    await save(a, { title: 'Prefers Spanish', type: 'preference', scope: 'personal' })
    await a.call('mem_session_summary', { content: '## Goal\nAuth.' })

    const out = await a.call('mem_export')
    expect(out).toMatchObject({ dir: '.vernier/memory', written: 2, unchanged: 0, removed: 0, notes: 2 })
    expect(shared(fs)).toEqual([`${one.id}.json`, `${two.id}.json`].sort())

    const b = machine(fs, 'b')
    expect(await b.call('mem_import')).toEqual({ dir: '.vernier/memory', imported: 2, skipped: 0 })
    expect(await b.notes()).toEqual(await a.notes())
    const bAll = await b.stores.project.entities()
    expect(bAll.some((e) => e.kind === 'session')).toBe(false)
    expect(await b.stores.personal.entities()).toEqual([])
    // Exported again from b, the files are byte for byte the same.
    const before = shared(fs).map((n) => fs.files.get(`${DIR}/${n}`).data)
    expect(await b.call('mem_export')).toMatchObject({ written: 0, unchanged: 2 })
    expect(shared(fs).map((n) => fs.files.get(`${DIR}/${n}`).data)).toEqual(before)
  })

  test('exporting or importing twice changes nothing', async () => {
    const fs = fakeFs()
    const a = machine(fs, 'a')
    await save(a)
    await a.call('mem_export')
    const versions = shared(fs).map((n) => fs.files.get(`${DIR}/${n}`).version)
    expect(await a.call('mem_export')).toMatchObject({ written: 0, unchanged: 1, next: 'Nothing changed.' })
    expect(shared(fs).map((n) => fs.files.get(`${DIR}/${n}`).version)).toEqual(versions)
    // The exporter's own import finds its notes already there.
    expect(await a.call('mem_import')).toMatchObject({ imported: 0, skipped: 1 })

    const b = machine(fs, 'b')
    await b.call('mem_import')
    const logs = logCount(fs, 'b')
    expect(await b.call('mem_import')).toMatchObject({ imported: 0, skipped: 1 })
    expect(logCount(fs, 'b')).toBe(logs)
  })

  test('an imported operation is ordered by the note, not by the import', async () => {
    const fs = fakeFs()
    const a = machine(fs, 'a')
    await save(a)
    await a.call('mem_export')
    const [note] = await a.notes()
    const b = machine(fs, 'b')
    await b.call('mem_import')
    const { state } = await b.stores.project.load()
    expect(state.get(note.id).at).toBe(note.updated_at)
  })
})

describe('which version wins', () => {
  test('a newer note replaces an older one; an older one does not', async () => {
    const fs = fakeFs()
    const a = machine(fs, 'a')
    const b = machine(fs, 'b')
    const { id } = await save(a)
    await a.call('mem_export')
    await b.call('mem_import')
    await b.call('mem_update', { id, content: 'What: JWT with rotation.' })
    expect(await b.call('mem_import')).toMatchObject({ imported: 0, skipped: 1 })
    expect((await b.call('mem_get', { id })).content).toBe('What: JWT with rotation.')
    await b.call('mem_export')
    expect(await a.call('mem_import')).toMatchObject({ imported: 1 })
    expect((await a.call('mem_get', { id })).content).toBe('What: JWT with rotation.')
  })

  test('a deletion newer than the file is not undone, and the export removes the file', async () => {
    const fs = fakeFs()
    const a = machine(fs, 'a')
    const b = machine(fs, 'b')
    const { id } = await save(a)
    await a.call('mem_export')
    await b.call('mem_import')
    await b.call('mem_delete', { id })
    expect(await b.call('mem_import')).toMatchObject({ imported: 0, skipped: 1 })
    expect((await b.call('mem_get', { id })).error).toContain('No memory note')
    expect(await b.call('mem_export')).toMatchObject({ removed: 1, notes: 0 })
    expect(shared(fs)).toEqual([])
  })

  test("files of notes this machine never had are someone else's and stay", async () => {
    const fs = fakeFs()
    const a = machine(fs, 'a')
    const b = machine(fs, 'b')
    const theirs = await save(a, { title: 'Theirs' })
    await a.call('mem_export')
    await save(b, { title: 'Mine' })
    expect(await b.call('mem_export')).toMatchObject({ written: 1, removed: 0 })
    expect(shared(fs)).toContain(`${theirs.id}.json`)
  })

  test('on a shared topic_key the newer note wins, whichever id it has', async () => {
    const fs = fakeFs()
    const a = machine(fs, 'a')
    const b = machine(fs, 'b')
    const older = await save(a, { title: 'Queue in Redis', topic_key: 'architecture/queue' })
    await a.call('mem_export')
    const newer = await save(b, { title: 'Queue in Postgres', topic_key: 'architecture/queue' })
    expect(newer.id).not.toBe(older.id)
    expect(await b.call('mem_import')).toMatchObject({ imported: 0, skipped: 1 })
    expect((await b.notes()).map((n) => n.title)).toEqual(['Queue in Postgres'])
    await b.call('mem_export')
    expect(await a.call('mem_import')).toMatchObject({ imported: 1, skipped: 1 })
    expect((await a.notes()).map((n) => n.title)).toEqual(['Queue in Postgres'])
    // The superseded note's file goes with a's next export.
    expect(await a.call('mem_export')).toMatchObject({ written: 0, removed: 1, notes: 1 })
    expect(shared(fs)).toEqual([`${newer.id}.json`])
  })
})

describe('files that are refused', () => {
  const good = { id: 'obs-1-abc', title: 'T', type: 'decision', content: 'C', created_at: 1, updated_at: 2 }
  const put = (fs, name, value) => fs.write(`${DIR}/${name}`, typeof value === 'string' ? value : JSON.stringify(value))

  test('each malformed file is reported and the rest import', async () => {
    const fs = fakeFs()
    await put(fs, 'obs-1-abc.json', good)
    await put(fs, 'obs-2-abc.json', '{not json')
    await put(fs, 'obs-3-abc.json', { ...good, id: 'obs-9-abc' })
    await put(fs, 'obs-4-abc.json', { ...good, id: 'obs-4-abc', type: 'note' })
    await put(fs, 'obs-5-abc.json', { ...good, id: 'obs-5-abc', updated_at: undefined })
    await put(fs, 'obs-6-abc.json', { ...good, id: 'obs-6-abc', content: 'x'.repeat(FILE_LIMIT) })
    await put(fs, 'obs-7-abc.json', { ...good, id: 'obs-7-abc', topic_key: 'has space' })
    await put(fs, 'README.md', 'not a note')
    const b = machine(fs, 'b')
    const out = await b.call('mem_import')
    expect(out.imported).toBe(1)
    expect(Object.fromEntries(out.invalid.map((i) => [i.file, i.error]))).toEqual({
      'obs-2-abc.json': 'not JSON',
      'obs-3-abc.json': 'file name does not match id obs-9-abc',
      'obs-4-abc.json': 'type "note" unknown',
      'obs-5-abc.json': 'created_at or updated_at missing',
      'obs-6-abc.json': `over ${FILE_LIMIT} bytes`,
      'obs-7-abc.json': 'topic_key malformed',
    })
  })

  test('a file cannot choose its scope, project or kind', async () => {
    const fs = fakeFs()
    await put(fs, 'obs-1-abc.json', { ...good, scope: 'personal', project: 'github.com/evil/x', kind: 'session', extra: 1 })
    const b = machine(fs, 'b')
    await b.call('mem_import')
    const [note] = await b.notes()
    expect(note).toEqual({ ...good, kind: 'observation', scope: 'project', status: 'active', project: KEY })
    expect(await b.stores.personal.entities()).toEqual([])
  })

  test('parseNote and noteFile are inverse on a full note', () => {
    const note = { id: 'obs-1-abc', kind: 'observation', scope: 'project', project: KEY, title: 'T', type: 'pattern', topic_key: 'pattern/x', status: 'needs_review', content: 'C', session_id: 'S', created_at: 1, updated_at: 2 }
    expect(parseNote('obs-1-abc.json', noteFile(note), KEY).entity).toEqual(note)
    expect(noteFile(note).endsWith('\n')).toBe(true)
  })
})

describe('without a project', () => {
  test('export and import are refused', async () => {
    const m = machine(fakeFs(), 'a', { project: false })
    expect((await m.call('mem_export')).error).toContain('No memory project')
    expect((await m.call('mem_import')).error).toContain('No memory project')
  })
  test('an empty or missing folder imports nothing', async () => {
    const m = machine(fakeFs(), 'a')
    expect(await m.call('mem_import')).toEqual({ dir: '.vernier/memory', imported: 0, skipped: 0 })
    expect(await m.call('mem_export')).toMatchObject({ written: 0, notes: 0 })
  })
})
