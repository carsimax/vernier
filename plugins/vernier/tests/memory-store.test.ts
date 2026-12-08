import { describe, expect, test } from 'claude-code/testing'
import { MemoryStore, fold, packShards, parseLines, survivors, visible, TOMBSTONE_MS } from '../hooks/lib/memory/store.js'
import { fnv1a, normalizeRemote, projectDirName, projectKey } from '../hooks/lib/memory/project.js'

// An in-memory $.fs: versions per file, compare-and-set on write, and a crash
// switch that throws before the n-th mutating call (write, rename or remove).
function fakeFs() {
  const files = new Map<string, { data: string; version: number; mtimeMs: number }>()
  let versions = 0
  const fs: any = {
    files,
    clock: 1_000_000,
    crashAfter: Infinity,
    mutations: 0,
    mutate() {
      if (fs.mutations >= fs.crashAfter) throw new Error('crash')
      fs.mutations++
    },
    async read(path) {
      const f = files.get(path)
      if (!f) throw new Error(`ENOENT ${path}`)
      return f.data
    },
    async write(path, data, opts = {} as any) {
      const held = files.get(path)
      if (opts.ifVersion !== undefined && (held?.version ?? 0) !== opts.ifVersion) return { isSet: false, version: held?.version ?? 0 }
      fs.mutate()
      const version = ++versions
      files.set(path, { data, version, mtimeMs: fs.clock })
      return { isSet: true, version }
    },
    async rename(from, to) {
      const f = files.get(from)
      if (!f) throw new Error(`ENOENT ${from}`)
      fs.mutate()
      files.delete(from)
      files.set(to, { ...f, version: ++versions })
    },
    async remove(path) {
      fs.mutate()
      if (!files.delete(path)) throw new Error(`ENOENT ${path}`)
    },
    async stat(path) {
      const f = files.get(path)
      if (!f) throw new Error(`ENOENT ${path}`)
      return { kind: 'file', size: f.data.length, mtimeMs: f.mtimeMs, isLink: false, version: f.version }
    },
    async list(dir) {
      const out = []
      for (const [path, f] of files) {
        if (path.startsWith(dir + '/') && !path.slice(dir.length + 1).includes('/')) out.push({ name: path.slice(dir.length + 1), kind: 'file', size: f.data.length, mtimeMs: f.mtimeMs, isLink: false })
      }
      if (!out.length) throw new Error(`ENOENT ${dir}`)
      return out
    },
  }
  return fs
}

let seed = 1
const random = async () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

function store(fs, over = {}) {
  return new MemoryStore({ fs, dir: '/data/memory/projects/p', key: 'p', now: async () => ++fs.clock, random, ...over })
}

const obs = (id, extra = {}) => ({ id, kind: 'observation', title: `t ${id}`, type: 'decision', scope: 'project', content: `c ${id}`, ...extra })
const titles = (list) => list.map((e) => e.title).sort()

describe('fold', () => {
  test('the newest operation per id wins, whatever the order read', async () => {
    const a = { op: 'put', at: 1, opId: 'a', entity: obs('x', { title: 'old' }) }
    const b = { op: 'put', at: 2, opId: 'b', entity: obs('x', { title: 'new' }) }
    const d = { op: 'delete', at: 3, opId: 'c', id: 'x' }
    expect(visible(fold([a, b]))[0].title).toBe('new')
    expect(visible(fold([b, a]))[0].title).toBe('new')
    expect(visible(fold([a, d, b]))).toEqual([])
    expect(visible(fold([a, b, b, a]))[0].title).toBe('new')
  })
  test('ties on time break by opId', async () => {
    const a = { op: 'put', at: 5, opId: 'a', entity: obs('x', { title: 'A' }) }
    const b = { op: 'put', at: 5, opId: 'b', entity: obs('x', { title: 'B' }) }
    expect(visible(fold([b, a]))[0].title).toBe('B')
  })
  test('one live observation per scope and topic_key', async () => {
    const s = fold([
      { op: 'put', at: 1, opId: 'a', entity: obs('x', { topic_key: 'auth/model', title: 'first' }) },
      { op: 'put', at: 2, opId: 'b', entity: obs('y', { topic_key: 'auth/model', title: 'second' }) },
      { op: 'put', at: 3, opId: 'c', entity: obs('z', { topic_key: 'auth/model', scope: 'personal', title: 'mine' }) },
    ])
    expect(titles(visible(s))).toEqual(['mine', 'second'])
  })
  test('malformed operations are ignored', async () => {
    expect(fold([{ op: 'put', at: 1 }, { op: 'nope', at: 1, id: 'x' }, { op: 'delete', id: 'x' }] as any).size).toBe(0)
    expect(parseLines('{"a":1}\n{torn\n\n{"b":2}')).toEqual([{ a: 1 }, { b: 2 }])
  })
  test('compaction keeps visible entities and recent tombstones only', async () => {
    const now = 10 * TOMBSTONE_MS
    const s = fold([
      { op: 'put', at: 1, opId: 'a', entity: obs('x', { topic_key: 'k' }) },
      { op: 'put', at: 2, opId: 'b', entity: obs('y', { topic_key: 'k' }) },
      { op: 'delete', at: 3, opId: 'c', id: 'old' },
      { op: 'delete', at: now - 1000, opId: 'd', id: 'recent' },
    ])
    expect(survivors(s, now).map((op) => op.entity?.id ?? op.id)).toEqual(['y', 'recent'])
  })
  test('shards split before the byte limit', async () => {
    const ops = Array.from({ length: 10 }, (_, i) => ({ op: 'put', at: i, opId: String(i), entity: obs(`e${i}`) }))
    const shards = packShards(ops, 300)
    expect(shards.length).toBeGreaterThan(1)
    for (const s of shards) expect(new TextEncoder().encode(s).length).toBeLessThanOrEqual(300)
    expect(shards.flatMap(parseLines).length).toBe(10)
  })
})

describe('store', () => {
  test('put, read back, upsert by id, delete', async () => {
    const fs = fakeFs()
    const s = store(fs)
    await s.put(obs('a'))
    await s.put(obs('b'))
    await s.put(obs('a', { title: 'a2' }))
    await s.delete('b')
    expect(titles(await s.entities())).toEqual(['a2'])
    expect([...fs.files.keys()].some((k) => k.endsWith('.tmp'))).toBe(false)
  })

  test('a new store over the same files sees the same data (restart)', async () => {
    const fs = fakeFs()
    await store(fs).put(obs('a'))
    await store(fs).compact({ force: true })
    await store(fs).put(obs('b'))
    expect(titles(await store(fs).entities())).toEqual(['t a', 't b'])
  })

  test('compaction runs past the log limit, folds the log and removes it', async () => {
    const fs = fakeFs()
    const s = store(fs, { logLimit: 3 })
    for (const id of ['a', 'b', 'c']) await s.put(obs(id))
    expect((await s.compact()).compacted).toBe(false)
    await s.put(obs('d'))
    const r = await s.compact()
    expect(r.compacted).toBe(true)
    expect([...fs.files.keys()].filter((k) => k.includes('/log/'))).toEqual([])
    expect(titles(await s.entities())).toEqual(['t a', 't b', 't c', 't d'])
    const manifest = JSON.parse(fs.files.get('/data/memory/projects/p/manifest.json').data)
    expect(manifest).toMatchObject({ format: 1, key: 'p', generation: 1 })
  })

  test('a second compaction drops the first generation', async () => {
    const fs = fakeFs()
    const s = store(fs)
    await s.put(obs('a'))
    await s.compact({ force: true })
    await s.put(obs('b'))
    await s.compact({ force: true })
    const shards = [...fs.files.keys()].filter((k) => k.includes('/shards/'))
    expect(shards.length).toBe(1)
    expect(shards[0]).toMatch(/\/g2-/)
    expect(titles(await s.entities())).toEqual(['t a', 't b'])
  })

  test('large content is refused; puts need an id', async () => {
    const s = store(fakeFs())
    await expect(s.put(obs('a', { content: 'x'.repeat(33 * 1024) }))).rejects.toThrow(/over/)
    await expect(s.put({ title: 'no id' })).rejects.toThrow(/id/)
  })
})

describe('crashes and concurrency', () => {
  // Writes a, b, c, compacts, writes d, deletes a, compacts again, crashing
  // before mutation n. Every operation whose put or delete returned must be
  // visible; nothing else may appear.
  for (let n = 0; n < 40; n++) {
    test(`crash before mutation ${n} loses nothing that completed`, async () => {
      const fs = fakeFs()
      fs.crashAfter = n
      const s = store(fs)
      const expected = new Map<string, string>()
      const steps = [
        async () => { await s.put(obs('a')); expected.set('a', 't a') },
        async () => { await s.put(obs('b')); expected.set('b', 't b') },
        async () => { await s.put(obs('c')); expected.set('c', 't c') },
        async () => { await s.compact({ force: true }) },
        async () => { await s.put(obs('d')); expected.set('d', 't d') },
        async () => { await s.delete('a'); expected.delete('a') },
        async () => { await s.compact({ force: true }) },
      ]
      for (const step of steps) {
        try { await step() } catch { break }
      }
      fs.crashAfter = Infinity
      const after = store(fs)
      expect(titles(await after.entities())).toEqual([...expected.values()].sort())
      // And the next compaction leaves the same state and no strays beyond an hour.
      fs.clock += 2 * 3600 * 1000
      await after.compact({ force: true })
      expect(titles(await after.entities())).toEqual([...expected.values()].sort())
      expect([...fs.files.keys()].filter((k) => k.endsWith('.tmp'))).toEqual([])
    })
  }

  test('two compactions from the same manifest: one wins, nothing is lost', async () => {
    const fs = fakeFs()
    const a = store(fs)
    const b = store(fs)
    for (const id of ['x', 'y']) await a.put(obs(id))
    await a.compact({ force: true })
    await a.put(obs('z'))
    // Interleave: both read the manifest and log before either writes its manifest.
    const realWrite = fs.write
    let held = 0
    let release
    const gate = new Promise((r) => (release = r))
    fs.write = async (path, data, opts) => {
      if (path.endsWith('manifest.json') && held++ === 0) await gate
      return realWrite(path, data, opts)
    }
    const first = a.compact({ force: true })
    await new Promise((r) => setTimeout(r, 0))
    const second = b.compact({ force: true })
    await new Promise((r) => setTimeout(r, 0))
    release()
    const results = await Promise.all([first, second])
    fs.write = realWrite
    expect(results.filter((r) => r.compacted).length).toBe(1)
    expect(results.find((r) => !r.compacted).reason).toMatch(/another session/)
    expect(titles(await store(fs).entities())).toEqual(['t x', 't y', 't z'])
  })

  test('a winner\'s cleanup spares the shards of a later compaction still running', async () => {
    const fs = fakeFs()
    const a = store(fs)
    const c = store(fs)
    await a.put(obs('x'))
    await a.compact({ force: true })
    await a.put(obs('y'))
    const realList = fs.list
    const realWrite = fs.write
    let release
    const gate = new Promise((r) => (release = r))
    let reached
    const atManifest = new Promise((r) => (reached = r))
    let later
    fs.list = async (dir) => {
      if (!later && dir.endsWith('/shards')) {
        // A has won its manifest and starts cleaning up: C compacts from A's
        // manifest and stops just before writing its own.
        fs.write = async (path, data, opts) => {
          if (path.endsWith('manifest.json')) { reached(); await gate }
          return realWrite(path, data, opts)
        }
        later = c.compact({ force: true })
        await atManifest
      }
      return realList(dir)
    }
    expect((await a.compact({ force: true })).compacted).toBe(true)
    fs.list = realList
    release()
    expect((await later).compacted).toBe(true)
    fs.write = realWrite
    expect(titles(await store(fs).entities())).toEqual(['t x', 't y'])
  })

  test('a write between a compaction\'s read and its cleanup survives', async () => {
    const fs = fakeFs()
    const s = store(fs)
    await s.put(obs('a'))
    const realList = fs.list
    let injected = false
    fs.list = async (dir) => {
      const out = await realList(dir)
      if (!injected && dir.endsWith('/log')) {
        injected = true
        await store(fs).put(obs('late'))
      }
      return out
    }
    await s.compact({ force: true })
    fs.list = realList
    expect(titles(await store(fs).entities())).toEqual(['t a', 't late'])
  })

  test('a reader whose shard vanished under a compaction retries', async () => {
    const fs = fakeFs()
    const s = store(fs)
    await s.put(obs('a'))
    await s.compact({ force: true })
    const realRead = fs.read
    let raced = false
    fs.read = async (path) => {
      if (!raced && path.includes('/shards/')) {
        raced = true
        await store(fs).put(obs('b'))
        await store(fs).compact({ force: true })
      }
      return realRead(path)
    }
    expect(titles(await s.entities())).toEqual(['t a', 't b'])
    fs.read = realRead
  })

  test('the first manifest is created once', async () => {
    const fs = fakeFs()
    await fs.write('/data/memory/projects/p/manifest.json', JSON.stringify({ format: 1, generation: 7, shards: [] }), { ifVersion: 0 })
    const second = await fs.write('/data/memory/projects/p/manifest.json', '{}', { ifVersion: 0 })
    expect(second.isSet).toBe(false)
  })
})

describe('project key', () => {
  test('remotes normalize to host/owner/repo', async () => {
    expect(normalizeRemote('git@github.com:carsimax/vernier.git')).toBe('github.com/carsimax/vernier')
    expect(normalizeRemote('https://user:token@GitHub.com/carsimax/vernier.git')).toBe('github.com/carsimax/vernier')
    expect(normalizeRemote('ssh://git@gitlab.example.com:2222/group/sub/repo')).toBe('gitlab.example.com/group/sub/repo')
    expect(normalizeRemote('https://github.com/Owner/Repo/')).toBe('github.com/Owner/Repo')
    expect(normalizeRemote('')).toBe(undefined)
    expect(normalizeRemote('just-a-word')).toBe(undefined)
  })
  test('origin first, then any remote, then the directory name', async () => {
    expect(projectKey({ remotes: { upstream: 'git@h.com:a/b.git', origin: 'git@h.com:me/b.git' } })).toEqual({ key: 'h.com/me/b', source: 'git_remote' })
    expect(projectKey({ remotes: { upstream: 'git@h.com:a/b.git' } })).toEqual({ key: 'h.com/a/b', source: 'git_remote' })
    expect(projectKey({ remotes: {}, toplevel: '/Users/me/src/app', cwd: '/Users/me/src/app/lib' })).toEqual({ key: 'app', source: 'dir_basename' })
    expect(projectKey({ cwd: '/tmp/scratch/' })).toEqual({ key: 'scratch', source: 'dir_basename' })
    expect(projectKey({})).toBe(undefined)
  })
  test('directory names are safe and keep look-alike keys apart', async () => {
    expect(fnv1a('')).toBe('811c9dc5')
    expect(fnv1a('a')).toBe('e40c292c')
    const a = projectDirName('github.com/a/b-c')
    const b = projectDirName('github.com/a/b_c')
    expect(a).toMatch(/^github\.com_a_b-c-[0-9a-f]{8}$/)
    expect(a).not.toBe(b)
    expect(projectDirName('../../etc')).not.toMatch(/\.\.|\//)
  })
})
