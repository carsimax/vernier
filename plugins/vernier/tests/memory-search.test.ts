import { describe, expect, test } from 'claude-code/testing'
import { parseSegment, rank, segment, serializeSegment, stem, tokenize } from '../hooks/lib/memory/search.js'
import { MemoryStore } from '../hooks/lib/memory/store.js'
import { fakeFs } from './fake-fs.ts'

const obs = (id, extra = {}) => ({ id, kind: 'observation', title: '', type: 'decision', scope: 'project', content: '', ...extra })
const put = (entity, at = 1) => ({ op: 'put', at, opId: `${entity.id}@${at}`, entity })

// Every doc of the given operations is live.
function resolver(ops) {
  const byId = new Map(ops.map((op) => [op.entity.id, op]))
  return (id, opId) => (byId.get(id)?.opId === opId ? byId.get(id).entity : undefined)
}
const ids = (hits) => hits.map((h) => h.entity.id)

describe('tokenize', () => {
  test('folds accents and case', () => {
    expect(tokenize('Migración de SESIÓN')).toEqual(['migracion', 'sesion'])
    expect(tokenize('Decisión')).toEqual(tokenize('decision'))
  })
  test('folds plurals the same way in both languages', () => {
    for (const [a, b] of [
      ['decisiones', 'decisión'],
      ['errores', 'error'],
      ['files', 'file'],
      ['dependencies', 'dependency'],
      ['classes', 'class'],
      ['tests', 'test'],
      ['clases', 'clase'],
      ['usuarios', 'usuario'],
    ]) expect(tokenize(a)).toEqual(tokenize(b))
  })
  test('leaves words that only end like a plural alone', () => {
    expect(stem('status')).toBe('status')
    expect(stem('process')).toBe('process')
    expect(stem('analysis')).toBe('analysis')
    expect(stem('bus')).toBe('bus')
  })
  test('drops Spanish and English function words but keeps negations', () => {
    expect(tokenize('the cache of the user')).toEqual(['cach', 'user'])
    expect(tokenize('el índice de los usuarios')).toEqual(['indic', 'usuario'])
    expect(tokenize('no retry, sin reintento, not without')).toEqual(['no', 'retry', 'sin', 'reintento', 'not', 'without'])
  })
  test('splits identifiers and keeps the whole word too', () => {
    expect(tokenize('authMiddleware')).toEqual(['authmiddlewar', 'auth', 'middlewar'])
    expect(tokenize('parseHTTPResponse')).toEqual(['parsehttprespons', 'pars', 'http', 'respons'])
    expect(tokenize('topic_key mem-save')).toEqual(['topic', 'key', 'mem', 'save'])
  })
  test('keeps numbers and drops one-letter words', () => {
    expect(tokenize('error 404 in v2 x')).toEqual(['error', '404', 'v2'])
    expect(tokenize('')).toEqual([])
    expect(tokenize(undefined)).toEqual([])
  })
})

describe('rank', () => {
  const ops = [
    put(obs('a', { title: 'Session cache', content: 'We cache the session token in memory.' })),
    put(obs('b', { title: 'Database migration', content: 'Retry the migration when the lock times out.' })),
    put(obs('c', { title: 'Notes', content: 'The migration of the cache layer is pending. Cache cache cache.' })),
    put(obs('d', { title: 'Migración de base de datos', content: 'Reintentar la migración si el bloqueo expira.', type: 'bugfix' })),
  ]
  const seg = segment(ops)
  const resolve = resolver(ops)

  test('matches across languages only through shared words, and accents do not matter', () => {
    expect(ids(rank([seg], 'migracion', { resolve }))).toEqual(['d'])
    expect(ids(rank([seg], 'MIGRACIÓN', { resolve }))).toEqual(['d'])
  })
  test('a title match outranks a content match', () => {
    expect(ids(rank([seg], 'migration', { resolve }))[0]).toBe('b')
  })
  test('a term in the title counts more than the same term twice in the content', () => {
    const two = [put(obs('t', { title: 'cache', content: 'layer notes' })), put(obs('u', { title: 'layer', content: 'cache cache' }))]
    expect(ids(rank([segment(two)], 'cache', { resolve: resolver(two) }))).toEqual(['t', 'u'])
  })
  test('a rare term outweighs a common one', () => {
    const hits = rank([seg], 'cache retry', { resolve })
    expect(ids(hits)).toContain('b')
    expect(hits.find((h) => h.entity.id === 'b').score).toBeGreaterThan(0)
    expect(ids(rank([seg], 'lock', { resolve }))).toEqual(['b'])
  })
  test('filters by field and limits', () => {
    expect(ids(rank([seg], 'migration migracion', { resolve, filter: { type: 'bugfix' } }))).toEqual(['d'])
    expect(ids(rank([seg], 'migration migracion', { resolve, filter: { type: undefined } })).length).toBe(3)
    expect(rank([seg], 'migration migracion', { resolve, limit: 1 }).length).toBe(1)
  })
  test('a query with no known term finds nothing', () => {
    expect(rank([seg], 'kubernetes', { resolve })).toEqual([])
    expect(rank([seg], 'the de', { resolve })).toEqual([])
  })
  test('sessions are not indexed', () => {
    expect(segment([put({ id: 's', kind: 'session', summary: 'migration' })]).docs).toEqual([])
  })
  test('scores split over segments equal scores from one segment', () => {
    const whole = rank([seg], 'cache migration retry', { resolve })
    const split = rank([segment(ops.slice(0, 2)), segment(ops.slice(2))], 'cache migration retry', { resolve })
    expect(split.map((h) => [h.entity.id, h.score.toFixed(9)])).toEqual(whole.map((h) => [h.entity.id, h.score.toFixed(9)]))
  })
  test('a doc no longer live drops out of the results and the statistics', () => {
    const replaced = put(obs('c', { title: 'Notes', content: 'nothing here' }), 2)
    const now = [...ops.slice(0, 2), replaced, ops[3]]
    const stale = rank([seg, segment([replaced])], 'cache migration', { resolve: resolver(now) })
    const fresh = rank([segment(now)], 'cache migration', { resolve: resolver(now) })
    expect(stale.map((h) => [h.entity.id, h.score.toFixed(9)])).toEqual(fresh.map((h) => [h.entity.id, h.score.toFixed(9)]))
    expect(ids(stale)).not.toContain('c')
  })
  test('a doc held by two segments counts once', () => {
    expect(rank([seg, seg], 'lock', { resolve })).toEqual(rank([seg], 'lock', { resolve }))
  })
  test('ties go to the most recently updated, then to id', () => {
    const tie = [put(obs('y', { title: 'alpha', updated_at: 1 })), put(obs('x', { title: 'alpha', updated_at: 1 })), put(obs('z', { title: 'alpha', updated_at: 2 }))]
    expect(ids(rank([segment(tie)], 'alpha', { resolve: resolver(tie) }))).toEqual(['z', 'x', 'y'])
  })
  test('a segment survives serialization', () => {
    const back = parseSegment(serializeSegment(seg))
    expect(rank([back], 'cache migration', { resolve })).toEqual(rank([seg], 'cache migration', { resolve }))
    expect(() => parseSegment('{"format":99}')).toThrow()
  })
})

let seed = 7
const random = async () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const DIR = '/data/memory/projects/p'
const store = (fs, over = {}) => new MemoryStore({ fs, dir: DIR, key: 'p', now: async () => ++fs.clock, random, ...over })
const indexFiles = (fs) => [...fs.files.keys()].filter((p) => p.startsWith(`${DIR}/index/`))

async function seeded() {
  const fs = fakeFs()
  const s = store(fs, { shardBytes: 400 })
  await s.put(obs('a', { title: 'Session cache', content: 'We cache the session token.' }))
  await s.put(obs('b', { title: 'Database migration', content: 'Retry the migration on lock timeout.' }))
  await s.put(obs('c', { title: 'Payment retry', content: 'Retry payments twice.', topic_key: 'payments/retry' }))
  await s.put(obs('d', { title: 'Auth middleware', content: 'authMiddleware checks the token.' }))
  await s.compact({ force: true })
  return { fs, s }
}

describe('store search', () => {
  test('compaction writes one index segment per shard', async () => {
    const { fs } = await seeded()
    const shards = [...fs.files.keys()].filter((p) => p.startsWith(`${DIR}/shards/`))
    expect(shards.length).toBeGreaterThan(1)
    expect(indexFiles(fs).length).toBe(shards.length)
  })
  test('finds compacted and logged observations alike', async () => {
    const { s } = await seeded()
    await s.put(obs('e', { title: 'Token rotation', content: 'Rotate the token weekly.' }))
    expect(ids(await s.search('token')).sort()).toEqual(['a', 'd', 'e'])
    expect(ids(await s.search('auth'))).toEqual(['d'])
  })
  test('an update, a delete and a superseding save after compaction show at once', async () => {
    const { s } = await seeded()
    await s.put(obs('a', { title: 'Session store', content: 'Sessions live in redis now.' }))
    await s.delete('b')
    await s.put(obs('c2', { title: 'Payment retry policy', content: 'Retry payments three times.', topic_key: 'payments/retry' }))
    expect(ids(await s.search('cache'))).toEqual([])
    expect(ids(await s.search('redis'))).toEqual(['a'])
    expect(ids(await s.search('migration'))).toEqual([])
    expect(ids(await s.search('payment'))).toEqual(['c2'])
  })
  test('results match an index built from scratch', async () => {
    const { fs, s } = await seeded()
    await s.put(obs('a', { title: 'Session store', content: 'Sessions and the token live in redis.' }))
    const withIndex = await s.search('token retry session')
    for (const p of indexFiles(fs)) fs.files.delete(p)
    expect(await s.search('token retry session')).toEqual(withIndex)
  })
  test('a missing or unreadable segment is indexed in memory', async () => {
    const { fs, s } = await seeded()
    const before = await s.search('retry')
    const [first, second] = indexFiles(fs)
    fs.files.delete(first)
    fs.files.get(second).data = 'not json'
    expect(await s.search('retry')).toEqual(before)
  })
  test('a segment over the size limit is not written, and search still finds its shard', async () => {
    const fs = fakeFs()
    const s = store(fs, { indexBytes: 10 })
    await s.put(obs('a', { title: 'Session cache' }))
    await s.compact({ force: true })
    expect(indexFiles(fs)).toEqual([])
    expect(ids(await s.search('cache'))).toEqual(['a'])
  })
  test('a later compaction removes the old segments', async () => {
    const { fs, s } = await seeded()
    const old = indexFiles(fs)
    await s.put(obs('e', { title: 'More' }))
    await s.compact({ force: true })
    for (const p of old) expect(fs.files.has(p)).toBe(false)
    expect(indexFiles(fs).length).toBeGreaterThan(0)
    expect(ids(await s.search('auth'))).toEqual(['d'])
  })
  test('the losing compaction removes its segments', async () => {
    const fs = fakeFs()
    const a = store(fs)
    const b = store(fs)
    await a.put(obs('x', { title: 'cache' }))
    const write = fs.write
    let raced = false
    fs.write = async (path, data, opts) => {
      if (!raced && path.endsWith('manifest.json')) {
        raced = true
        await b.compact({ force: true })
      }
      return write(path, data, opts)
    }
    const lost = await a.compact({ force: true })
    expect(lost.compacted).toBe(false)
    expect(indexFiles(fs).length).toBe(1)
    expect(ids(await a.search('cache'))).toEqual(['x'])
  })
  for (let n = 0; n < 24; n++) {
    test(`a crash before mutation ${n} of a compaction leaves search correct`, async () => {
      const fs = fakeFs()
      const s = store(fs, { shardBytes: 300 })
      for (const id of ['a', 'b', 'c']) await s.put(obs(id, { title: `cache ${id}`, content: 'retry' }))
      const expected = ids(await s.search('cache retry'))
      fs.crashAfter = fs.mutations + n
      await s.compact({ force: true }).catch(() => {})
      fs.crashAfter = Infinity
      expect(ids(await s.search('cache retry'))).toEqual(expected)
      await s.compact({ force: true })
      expect(ids(await s.search('cache retry'))).toEqual(expected)
    })
  }
})

test('the crash points above cover the whole compaction', async () => {
  const fs = fakeFs()
  const s = store(fs, { shardBytes: 300 })
  for (const id of ['a', 'b', 'c']) await s.put(obs(id, { title: `cache ${id}`, content: 'retry' }))
  const before = fs.mutations
  await s.compact({ force: true })
  expect(fs.mutations - before).toBeLessThan(24)
})
