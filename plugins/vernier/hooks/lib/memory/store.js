// Memory store (docs/decisions/m2-storage.md): one file per write under log/,
// compacted into shards under a compare-and-set manifest. State is a
// last-writer-wins fold, so reading an operation twice changes nothing.
// Each shard gets a search index segment beside it (docs/decisions/m2-search.md).
// `fs` is `$.fs` or a fake with the same read/write/rename/list/remove/stat.
import { parseSegment, rank, segment, serializeSegment } from './search.js'

export const FORMAT = 1
export const SHARD_BYTES = 3 * 1024 * 1024
export const LOG_LIMIT = 64
export const CONTENT_LIMIT = 32 * 1024
export const TOMBSTONE_MS = 30 * 24 * 3600 * 1000
const TMP_MAX_AGE_MS = 3600 * 1000

const utf8 = (s) => new TextEncoder().encode(s).length

// (at, opId) order: the greater one wins.
export function newer(a, b) {
  if (!b) return true
  return a.at !== b.at ? a.at > b.at : String(a.opId) > String(b.opId)
}

const opTarget = (op) => (op.op === 'put' ? op.entity?.id : op.id)

// Map id → the winning operation.
export function fold(ops, into = new Map()) {
  for (const op of ops) {
    const id = opTarget(op)
    if (typeof id !== 'string' || (op.op !== 'put' && op.op !== 'delete') || typeof op.at !== 'number') continue
    if (newer(op, into.get(id))) into.set(id, op)
  }
  return into
}

// The ids hidden because a newer live observation holds the same scope and topic_key.
export function supersededIds(state) {
  const best = new Map()
  const hidden = new Set()
  for (const op of state.values()) {
    const e = op.op === 'put' ? op.entity : undefined
    if (!e || e.kind !== 'observation' || !e.topic_key) continue
    const key = `${e.scope ?? 'project'}\u0000${e.topic_key}`
    const held = best.get(key)
    if (!held) { best.set(key, op); continue }
    if (newer(op, held)) { hidden.add(held.entity.id); best.set(key, op) } else hidden.add(e.id)
  }
  return hidden
}

// Live entities: puts that are neither deleted nor superseded.
export function visible(state) {
  const hidden = supersededIds(state)
  return [...state.values()].filter((op) => op.op === 'put' && !hidden.has(op.entity.id)).map((op) => op.entity)
}

// What a compaction keeps: visible puts and recent tombstones.
export function survivors(state, now) {
  const hidden = supersededIds(state)
  return [...state.values()]
    .filter((op) => (op.op === 'put' ? !hidden.has(op.entity.id) : now - op.at < TOMBSTONE_MS))
    .sort((a, b) => (newer(a, b) ? 1 : -1))
}

// Operations grouped into shards, each text under `limit` bytes: [{ text, ops }].
export function groupShards(ops, limit = SHARD_BYTES) {
  const shards = []
  let lines = []
  let group = []
  let size = 0
  for (const op of ops) {
    const line = JSON.stringify(op) + '\n'
    const n = utf8(line)
    if (lines.length && size + n > limit) { shards.push({ text: lines.join(''), ops: group }); lines = []; group = []; size = 0 }
    lines.push(line)
    group.push(op)
    size += n
  }
  if (lines.length) shards.push({ text: lines.join(''), ops: group })
  return shards
}

export const packShards = (ops, limit = SHARD_BYTES) => groupShards(ops, limit).map((g) => g.text)

const indexName = (shard) => shard.replace(/\.jsonl$/, '.json')

export function parseLines(text) {
  const ops = []
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue
    try { ops.push(JSON.parse(line)) } catch { /* a torn line cannot happen through rename; skip it if it does */ }
  }
  return ops
}

export class MemoryStore {
  constructor({ fs, dir, now, random, key, shardBytes = SHARD_BYTES, indexBytes = SHARD_BYTES, logLimit = LOG_LIMIT }) {
    Object.assign(this, { fs, dir, now, random, key, shardBytes, indexBytes, logLimit })
  }

  async #list(sub) {
    try {
      return (await this.fs.list(`${this.dir}/${sub}`)).filter((f) => f.kind === 'file')
    } catch {
      return []
    }
  }

  async #manifest() {
    let stat
    try {
      stat = await this.fs.stat(`${this.dir}/manifest.json`)
    } catch {
      return { manifest: undefined, version: 0 }
    }
    const manifest = JSON.parse(await this.fs.read(`${this.dir}/manifest.json`))
    return { manifest, version: stat.version }
  }

  async #opId(at) {
    const r = Math.floor((await this.random()) * 36 ** 6).toString(36).padStart(6, '0')
    return `${at.toString(36).padStart(9, '0')}-${r}`
  }

  // Everything on disk, folded. A shard removed by a concurrent compaction
  // between reading the manifest and the shard means a newer manifest: start over.
  async load(attempts = 4) {
    const { manifest, version } = await this.#manifest()
    const state = new Map()
    try {
      for (const name of manifest?.shards ?? []) fold(parseLines(await this.fs.read(`${this.dir}/shards/${name}`)), state)
    } catch (err) {
      if (attempts > 1) return this.load(attempts - 1)
      throw err
    }
    const logs = (await this.#list('log')).filter((f) => f.name.endsWith('.json'))
    for (const f of logs) {
      try {
        fold([JSON.parse(await this.fs.read(`${this.dir}/log/${f.name}`))], state)
      } catch { /* removed by a concurrent compaction after the listing: its operation is in the new shards */ }
    }
    return { state, manifest, version, logs }
  }

  async entities() {
    return visible((await this.load()).state)
  }

  // Observations matching a query, ranked by BM25: [{ entity, score }].
  // Shard segments are read from index/; a segment that is missing or
  // unreadable, and the log, are indexed in memory.
  async search(query, { limit = 10, filter } = {}) {
    const { state, manifest } = await this.load()
    const hidden = supersededIds(state)
    const resolve = (id, opId) => {
      const op = state.get(id)
      return op?.op === 'put' && op.opId === opId && !hidden.has(id) ? op.entity : undefined
    }
    const segments = []
    const covered = new Set()
    for (const name of manifest?.shards ?? []) {
      let seg
      try {
        seg = parseSegment(await this.fs.read(`${this.dir}/index/${indexName(name)}`))
      } catch {
        continue
      }
      segments.push(seg)
      for (const d of seg.docs) if (resolve(d.id, d.opId)) covered.add(d.id)
    }
    const rest = [...state.values()].filter((op) => op.op === 'put' && !covered.has(op.entity.id) && !hidden.has(op.entity.id))
    segments.push(segment(rest))
    return rank(segments, query, { resolve, limit, filter })
  }

  async #append(op) {
    const name = `log/${op.opId}.json`
    await this.fs.write(`${this.dir}/${name}.tmp`, JSON.stringify(op))
    await this.fs.rename(`${this.dir}/${name}.tmp`, `${this.dir}/${name}`)
    return op
  }

  // `at` stamps the operation with another time than now, for an import
  // that must be ordered by when the note was written.
  async put(entity, { at: stamp } = {}) {
    if (!entity || typeof entity.id !== 'string') throw new Error('put needs an entity with an id')
    if (typeof entity.content === 'string' && utf8(entity.content) > CONTENT_LIMIT) throw new Error(`content is over ${CONTENT_LIMIT} bytes`)
    const at = Number.isFinite(stamp) ? stamp : await this.now()
    return this.#append({ op: 'put', at, opId: await this.#opId(at), entity })
  }

  async delete(id, { hard = false } = {}) {
    const at = await this.now()
    return this.#append({ op: 'delete', at, opId: await this.#opId(at), id, hard })
  }

  // Folds the log into a new shard generation. Without force, only past the log limit.
  async compact({ force = false } = {}) {
    // Counting the log first spares a full read after most writes.
    if (!force && (await this.#list('log')).filter((f) => f.name.endsWith('.json')).length <= this.logLimit) return { compacted: false, reason: 'log under limit' }
    const { state, manifest, version, logs } = await this.load()
    if (!force && logs.length <= this.logLimit) return { compacted: false, reason: 'log under limit' }
    const now = await this.now()
    const generation = (manifest?.generation ?? 0) + 1
    const groups = groupShards(survivors(state, now), this.shardBytes)
    const names = []
    const run = await this.#opId(now)
    for (const [i, { text, ops }] of groups.entries()) {
      const name = `g${generation}-${run}-${i}.jsonl`
      await this.fs.write(`${this.dir}/shards/${name}.tmp`, text)
      await this.fs.rename(`${this.dir}/shards/${name}.tmp`, `${this.dir}/shards/${name}`)
      names.push(name)
      // A segment over the size limit is not written; search indexes that shard in memory.
      const index = serializeSegment(segment(ops))
      if (utf8(index) <= this.indexBytes) {
        await this.fs.write(`${this.dir}/index/${indexName(name)}.tmp`, index)
        await this.fs.rename(`${this.dir}/index/${indexName(name)}.tmp`, `${this.dir}/index/${indexName(name)}`)
      }
    }
    const next = { format: FORMAT, key: this.key, generation, shards: names, updatedAt: now }
    const landed = await this.fs.write(`${this.dir}/manifest.json`, JSON.stringify(next), { ifVersion: version })
    if (!landed?.isSet) {
      for (const name of names) {
        await this.fs.remove(`${this.dir}/shards/${name}`).catch(() => {})
        await this.fs.remove(`${this.dir}/index/${indexName(name)}`).catch(() => {})
      }
      return { compacted: false, reason: 'another session compacted first' }
    }
    for (const f of logs) await this.fs.remove(`${this.dir}/log/${f.name}`).catch(() => {})
    // Older generations are dead. A shard of this generation or a later one that
    // the manifest does not list may belong to a compaction still running: it
    // goes only once it is an hour old, as do stray .tmp files.
    // Index segments follow the same rule as their shards.
    for (const [sub, keep] of [['shards', new Set(names)], ['index', new Set(names.map(indexName))]]) {
      for (const f of await this.#list(sub)) {
        if (keep.has(f.name)) continue
        const gen = Number(/^g(\d+)-/.exec(f.name)?.[1])
        const old = now - (f.mtimeMs ?? now) > TMP_MAX_AGE_MS
        if ((!f.name.endsWith('.tmp') && gen < generation) || old) await this.fs.remove(`${this.dir}/${sub}/${f.name}`).catch(() => {})
      }
    }
    for (const f of await this.#list('log')) {
      if (f.name.endsWith('.tmp') && now - (f.mtimeMs ?? now) > TMP_MAX_AGE_MS) await this.fs.remove(`${this.dir}/log/${f.name}`).catch(() => {})
    }
    return { compacted: true, generation, shards: names.length, entities: state.size }
  }
}
