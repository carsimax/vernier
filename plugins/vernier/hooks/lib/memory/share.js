// Export and import of project notes through the repository
// (docs/decisions/m2-share.md): one JSON file per observation under
// .vernier/memory/, so two people's exports merge in git without conflict.
// Pure: `fs` is $.fs or a fake, `store` the project MemoryStore.
import { STATUSES, TITLE_MAX, TOPIC_MAX, TYPES } from './schema.js'
import { CONTENT_LIMIT, supersededIds } from './store.js'

export const SHARE_DIR = '.vernier/memory'
export const FILE_LIMIT = 64 * 1024
const ID = /^[a-z0-9][a-z0-9-]{0,80}$/
// The fields a shared note carries, in file order. The project is the
// importer's own; anything else in a file is dropped.
const FIELDS = ['id', 'title', 'type', 'topic_key', 'status', 'content', 'session_id', 'created_at', 'updated_at']
const utf8 = (s) => new TextEncoder().encode(s).length

// An observation as its shared file: fixed key order, so an unchanged note
// exports byte for byte the same.
export function noteFile(entity) {
  const out = {}
  for (const k of FIELDS) if (entity[k] !== undefined) out[k] = entity[k]
  return JSON.stringify(out, null, 2) + '\n'
}

// A shared file back to an observation of this project, or { error }.
export function parseNote(name, text, project) {
  let v
  try {
    v = JSON.parse(text)
  } catch {
    return { error: 'not JSON' }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { error: 'not an object' }
  if (typeof v.id !== 'string' || !ID.test(v.id)) return { error: 'id missing or malformed' }
  if (name !== `${v.id}.json`) return { error: `file name does not match id ${v.id}` }
  if (typeof v.title !== 'string' || !v.title.trim() || v.title.length > TITLE_MAX) return { error: 'title missing or too long' }
  if (typeof v.content !== 'string' || !v.content.trim()) return { error: 'content missing' }
  if (utf8(v.content) > CONTENT_LIMIT) return { error: `content over ${CONTENT_LIMIT} bytes` }
  if (!TYPES.includes(v.type)) return { error: `type ${JSON.stringify(v.type)} unknown` }
  if (v.status !== undefined && !STATUSES.includes(v.status)) return { error: `status ${JSON.stringify(v.status)} unknown` }
  if (v.topic_key !== undefined && (typeof v.topic_key !== 'string' || !v.topic_key || v.topic_key.length > TOPIC_MAX || /\s/.test(v.topic_key))) return { error: 'topic_key malformed' }
  if (!Number.isFinite(v.updated_at) || !Number.isFinite(v.created_at ?? v.updated_at)) return { error: 'created_at or updated_at missing' }
  const entity = { kind: 'observation', scope: 'project', status: 'active', project }
  for (const k of FIELDS) if (v[k] !== undefined) entity[k] = v[k]
  return { entity }
}

async function files(fs, dir) {
  try {
    return (await fs.list(dir)).filter((f) => f.kind === 'file' && f.name.endsWith('.json'))
  } catch {
    return []
  }
}

// Writes every live project note to dir/<id>.json, and removes the file of a
// note deleted here. Files of notes this store never had are someone else's
// and stay.
export async function exportNotes({ fs, store, dir }) {
  const { state } = await store.load()
  const hidden = supersededIds(state)
  const notes = [...state.values()]
    .filter((op) => op.op === 'put' && op.entity.kind === 'observation' && (op.entity.scope ?? 'project') === 'project' && !hidden.has(op.entity.id))
    .map((op) => op.entity)
    .filter((e) => ID.test(e.id))
  const report = { written: 0, unchanged: 0, removed: 0 }
  for (const e of notes) {
    const path = `${dir}/${e.id}.json`
    const text = noteFile(e)
    let held
    try {
      held = await fs.read(path)
    } catch { /* new note */ }
    if (held === text) {
      report.unchanged++
      continue
    }
    await fs.write(`${path}.tmp`, text)
    await fs.rename(`${path}.tmp`, path)
    report.written++
  }
  const gone = new Set([...state.values()].filter((op) => op.op === 'delete').map((op) => op.id))
  for (const id of hidden) gone.add(id)
  for (const f of await files(fs, dir)) {
    if (!gone.has(f.name.slice(0, -'.json'.length))) continue
    await fs.remove(`${dir}/${f.name}`)
    report.removed++
  }
  return { ...report, notes: notes.length }
}

// Puts each shared note that is newer than what this store holds for its id
// and for its topic. An imported operation is stamped with the note's own
// updated_at, so the fold orders it by when it was written, not by when it
// arrived. Importing the same files twice writes nothing the second time.
export async function importNotes({ fs, store, dir, project }) {
  const { state } = await store.load()
  const hidden = supersededIds(state)
  const topics = new Map()
  for (const op of state.values()) {
    const e = op.op === 'put' ? op.entity : undefined
    if (e?.kind === 'observation' && e.topic_key && (e.scope ?? 'project') === 'project' && !hidden.has(e.id)) topics.set(e.topic_key, op)
  }
  const report = { imported: 0, skipped: 0, invalid: [] }
  for (const f of await files(fs, dir)) {
    let text
    try {
      text = await fs.read(`${dir}/${f.name}`)
    } catch {
      report.invalid.push({ file: f.name, error: 'unreadable' })
      continue
    }
    if (utf8(text) > FILE_LIMIT) {
      report.invalid.push({ file: f.name, error: `over ${FILE_LIMIT} bytes` })
      continue
    }
    const { entity, error } = parseNote(f.name, text, project)
    if (error) {
      report.invalid.push({ file: f.name, error })
      continue
    }
    // A local operation at or after the note's updated_at already wins the
    // fold: the note itself, a later edit, or a deletion.
    const held = state.get(entity.id)
    const rival = entity.topic_key ? topics.get(entity.topic_key) : undefined
    if ((held && held.at >= entity.updated_at) || (rival && rival.entity.id !== entity.id && rival.at >= entity.updated_at)) {
      report.skipped++
      continue
    }
    const op = await store.put(entity, { at: entity.updated_at })
    if (entity.topic_key) topics.set(entity.topic_key, op)
    report.imported++
  }
  return report
}
