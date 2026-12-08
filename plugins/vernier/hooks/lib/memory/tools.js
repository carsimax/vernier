// The mem_* tools (docs/decisions/m2-tools.md). Pure: the mod passes the
// resolved project, the session id, the two stores, a clock and a random
// source. Each handler returns { result } (JSON text) or { deny } (an error
// that says how to fix the call).
import { SCOPES, STATUSES, TITLE_MAX, TOPIC_MAX, TYPES } from './schema.js'
import { SHARE_DIR, exportNotes, importNotes } from './share.js'
import { CONTENT_LIMIT, visible } from './store.js'

export { SCOPES, STATUSES, TITLE_MAX, TOPIC_MAX, TYPES }
export const SNIPPET = 300
export const SUMMARY_PREVIEW = 4000
const utf8 = (s) => new TextEncoder().encode(s).length
const iso = (ms) => (typeof ms === 'number' ? new Date(ms).toISOString() : undefined)

const ID = { type: 'string', description: 'An observation id, as mem_save, mem_search or mem_context return it (obs-…).' }
const fields = {
  title: { type: 'string', description: `Verb plus what, short and searchable: "Fixed N+1 query in UserList". At most ${TITLE_MAX} characters.` },
  content: {
    type: 'string',
    description:
      'A self-contained note for a future session, in the language the user writes in. Suggested shape: ' +
      '"What: … Why: … Where: <files> Learned: <gotchas>". At most 32 KiB.',
  },
  type: { type: 'string', enum: TYPES },
  topic_key: {
    type: 'string',
    description:
      'Stable key for a topic that evolves, such as architecture/auth-model or config/ci. Saving again with the same ' +
      'key and scope replaces the earlier note instead of adding one. Omit for one-off notes.',
  },
}

export const MEMORY_TOOLS = [
  {
    name: 'mem_current_project',
    description:
      "Report the memory project of this session: its key (the git remote, else the repository's directory name), " +
      'where the key came from (git_remote or dir_basename) and the session id. Every other mem_* tool already uses ' +
      'this project; call this when the user asks which project memory belongs to.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'mem_save',
    description:
      'Save a note to persistent memory, which later sessions can search. Save after a decision, a bug fix with its ' +
      'root cause, a non-obvious discovery, a convention or a user preference, before the final answer; never only ' +
      'save without answering. With topic_key, an existing note on that topic is updated in place. scope "personal" ' +
      'is for preferences that hold across all projects; the default "project" stays with this repository. To change ' +
      'a note by id, use mem_update.',
    inputSchema: {
      type: 'object',
      properties: { ...fields, scope: { type: 'string', enum: SCOPES, description: 'Default project.' } },
      required: ['title', 'content', 'type'],
    },
  },
  {
    name: 'mem_search',
    description:
      'Search persistent memory by keywords (Spanish or English; accents and plurals do not matter). Returns ranked ' +
      'notes with a snippet; read one whole with mem_get. Call it when the user refers to past work ("remember", ' +
      '"how did we", "last time") after mem_context has not answered, and before starting work that may have been ' +
      'done or decided before. Searches this project and personal notes unless scope narrows it.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords, not a sentence: "auth middleware token".' },
        type: { type: 'string', enum: TYPES },
        scope: { type: 'string', enum: [...SCOPES, 'all'], description: 'Default all.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Default 10.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'mem_context',
    description:
      "Recent memory of this project: the latest session summaries and the most recently updated notes' titles, plus " +
      'recent personal notes. Cheap; call it first when the user asks what was done before, and after a compaction ' +
      'to recover context.',
    inputSchema: {
      type: 'object',
      properties: {
        sessions: { type: 'integer', minimum: 1, maximum: 10, description: 'Session summaries to include. Default 3.' },
        notes: { type: 'integer', minimum: 1, maximum: 50, description: 'Recent notes to list. Default 20.' },
      },
    },
  },
  {
    name: 'mem_get',
    description: 'Read one note in full by id (mem_search and mem_context show only a snippet or the title).',
    inputSchema: { type: 'object', properties: { id: ID }, required: ['id'] },
  },
  {
    name: 'mem_update',
    description:
      'Change fields of an existing note by id; fields left out stay as they are. Use it to correct a note or to mark ' +
      'one as needs_review when it no longer matches the code. The scope of a note cannot change.',
    inputSchema: {
      type: 'object',
      properties: { id: ID, ...fields, status: { type: 'string', enum: STATUSES } },
      required: ['id'],
    },
  },
  {
    name: 'mem_delete',
    description: 'Delete a note by id. Only when the user asks, or when the note is wrong and cannot be corrected.',
    inputSchema: { type: 'object', properties: { id: ID }, required: ['id'] },
  },
  {
    name: 'mem_session_summary',
    description:
      'Save the summary of this session, replacing any earlier summary of it. Call it before the session ends or ' +
      'the user says it is done, and right after a compaction with the compacted summary. Content sections: ' +
      '## Goal, ## Instructions (user preferences; skip if none), ## Discoveries, ## Accomplished, ## Next Steps, ' +
      '## Relevant Files.',
    inputSchema: { type: 'object', properties: { content: { type: 'string' } }, required: ['content'] },
  },
  {
    name: 'mem_timeline',
    description:
      'The notes saved just before and after a given note, in the order they were made: within its session when it ' +
      'has one, else across the project. Use it to see what led to a decision or fix.',
    inputSchema: {
      type: 'object',
      properties: {
        id: ID,
        before: { type: 'integer', minimum: 0, maximum: 20, description: 'Default 5.' },
        after: { type: 'integer', minimum: 0, maximum: 20, description: 'Default 5.' },
      },
      required: ['id'],
    },
  },
  {
    name: 'mem_stats',
    description: "Counts of this project's and the personal memory: notes by type and status, sessions, and storage files.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'mem_export',
    description:
      `Write this project's notes to ${SHARE_DIR}/ in the repository, one JSON file per note, so they can be ` +
      'reviewed and committed for teammates. Personal notes and session summaries stay out. A note deleted here has ' +
      'its file removed; files of notes this machine never had stay. Only when the user asks to export or share memory.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'mem_import',
    description:
      `Read the notes in ${SHARE_DIR}/ of the repository into this project's memory, keeping whichever version of a ` +
      'note is newer. Importing twice changes nothing. Only when the user asks, for example after pulling notes a ' +
      'teammate exported.',
    inputSchema: { type: 'object', properties: {} },
  },
]

const json = (value) => ({ result: JSON.stringify(value, null, 2) })
const deny = (message) => ({ deny: message })

const row = (e) => ({
  id: e.id,
  title: e.title,
  type: e.type,
  scope: e.scope,
  ...(e.topic_key ? { topic_key: e.topic_key } : {}),
  ...(e.status && e.status !== 'active' ? { status: e.status } : {}),
  updated: iso(e.updated_at),
})
const snippet = (text) => {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim()
  return flat.length > SNIPPET ? flat.slice(0, SNIPPET) + '…' : flat
}
const byUpdated = (a, b) => (b.updated_at ?? 0) - (a.updated_at ?? 0) || (a.id < b.id ? -1 : 1)
const byCreated = (a, b) => (a.created_at ?? 0) - (b.created_at ?? 0) || (a.id < b.id ? -1 : 1)
const observations = (list) => list.filter((e) => e.kind === 'observation')
const intIn = (v, lo, hi, dflt) => (v === undefined ? dflt : Number.isInteger(v) && v >= lo && v <= hi ? v : NaN)

// The fields of an observation the caller may set, checked. Returns
// { ok: {...} } or { error }.
function checkFields(input, { partial }) {
  const out = {}
  if (input.title !== undefined || !partial) {
    const title = typeof input.title === 'string' ? input.title.trim() : ''
    if (!title) return { error: 'title is required: a short "verb + what" line.' }
    if (title.length > TITLE_MAX) return { error: `title is over ${TITLE_MAX} characters; put the detail in content.` }
    out.title = title
  }
  if (input.content !== undefined || !partial) {
    if (typeof input.content !== 'string' || !input.content.trim()) return { error: 'content is required.' }
    if (utf8(input.content) > CONTENT_LIMIT) return { error: `content is over ${CONTENT_LIMIT} bytes; save the gist and point to the files.` }
    out.content = input.content
  }
  if (input.type !== undefined || !partial) {
    if (!TYPES.includes(input.type)) return { error: `type must be one of: ${TYPES.join(', ')}.` }
    out.type = input.type
  }
  if (input.topic_key !== undefined) {
    const key = typeof input.topic_key === 'string' ? input.topic_key.trim() : ''
    if (key.length > TOPIC_MAX || /\s/.test(key)) return { error: `topic_key must be one token without spaces, at most ${TOPIC_MAX} characters, like architecture/auth-model.` }
    out.topic_key = key || undefined
  }
  if (input.status !== undefined) {
    if (!STATUSES.includes(input.status)) return { error: `status must be one of: ${STATUSES.join(', ')}.` }
    out.status = input.status
  }
  return { ok: out }
}

export class Memory {
  // project: { key, source, root } or undefined; stores: { project?, personal };
  // fs: the file system the shared notes are written to (mem_export, mem_import).
  constructor({ project, sessionId, stores, now, random, fs }) {
    Object.assign(this, { project, sessionId, stores, now, random, fs })
  }

  async #newId(at) {
    const r = Math.floor((await this.random()) * 36 ** 6).toString(36).padStart(6, '0')
    return `obs-${at.toString(36)}-${r}`
  }

  #storeFor(scope) {
    return scope === 'personal' ? this.stores.personal : this.stores.project
  }

  #noProject() {
    return deny('No memory project for this session: the directory has no git remote and no name. Personal notes (scope "personal") still work.')
  }

  // The live observation with this id, and its store.
  async #find(id) {
    if (typeof id !== 'string' || !id) return {}
    for (const scope of ['project', 'personal']) {
      const store = this.#storeFor(scope)
      if (!store) continue
      const entity = (await store.entities()).find((e) => e.id === id)
      if (entity) return { entity, store }
    }
    return {}
  }

  #missing(id) {
    return deny(`No memory note with id "${id}". Ids come from mem_save, mem_search or mem_context.`)
  }

  // Records this session in the project store the first time it writes.
  async #touchSession(at, known) {
    const store = this.stores.project
    if (!store || !this.sessionId) return
    const list = known ?? (await store.entities())
    if (list.some((e) => e.kind === 'session' && e.id === this.sessionId)) return
    await store.put({ id: this.sessionId, kind: 'session', project: this.project?.key, started_at: at, updated_at: at })
  }

  async current_project() {
    if (!this.project) return this.#noProject()
    return json({ project: this.project.key, source: this.project.source, root: this.project.root, session_id: this.sessionId })
  }

  async save(input) {
    const scope = input.scope ?? 'project'
    if (!SCOPES.includes(scope)) return deny(`scope must be one of: ${SCOPES.join(', ')}.`)
    const store = this.#storeFor(scope)
    if (!store) return this.#noProject()
    const checked = checkFields(input, { partial: false })
    if (checked.error) return deny(checked.error)
    const f = checked.ok
    const list = await store.entities()
    const held = f.topic_key ? observations(list).find((e) => e.topic_key === f.topic_key && (e.scope ?? 'project') === scope) : undefined
    const at = await this.now()
    const id = held?.id ?? (await this.#newId(at))
    const entity = {
      id,
      kind: 'observation',
      title: f.title,
      type: f.type,
      scope,
      ...(f.topic_key ? { topic_key: f.topic_key } : {}),
      content: f.content,
      status: 'active',
      project: this.project?.key,
      ...(this.sessionId ? { session_id: this.sessionId } : {}),
      created_at: held?.created_at ?? at,
      updated_at: at,
    }
    await store.put(entity)
    await this.#touchSession(at, scope === 'project' ? list : undefined)
    await store.compact()
    return json({ id, action: held ? 'updated' : 'created', scope, ...(f.topic_key ? { topic_key: f.topic_key } : {}) })
  }

  async search(input) {
    const query = typeof input.query === 'string' ? input.query.trim() : ''
    if (!query) return deny('query is required: a few keywords.')
    const scope = input.scope ?? 'all'
    if (![...SCOPES, 'all'].includes(scope)) return deny('scope must be project, personal or all.')
    if (input.type !== undefined && !TYPES.includes(input.type)) return deny(`type must be one of: ${TYPES.join(', ')}.`)
    const limit = intIn(input.limit, 1, 50, 10)
    if (Number.isNaN(limit)) return deny('limit must be an integer from 1 to 50.')
    const scopes = scope === 'all' ? SCOPES : [scope]
    const hits = []
    for (const s of scopes) {
      const store = this.#storeFor(s)
      if (!store) continue
      hits.push(...(await store.search(query, { limit, filter: { type: input.type } })))
    }
    hits.sort((a, b) => b.score - a.score)
    const results = hits.slice(0, limit).map((h) => ({ ...row(h.entity), score: Math.round(h.score * 100) / 100, snippet: snippet(h.entity.content) }))
    return json({ project: this.project?.key, query, results, ...(results.length ? {} : { note: 'Nothing matched. Try other keywords or mem_context.' }) })
  }

  async context(input) {
    const sessions = intIn(input.sessions, 1, 10, 3)
    const notes = intIn(input.notes, 1, 50, 20)
    if (Number.isNaN(sessions) || Number.isNaN(notes)) return deny('sessions must be 1 to 10 and notes 1 to 50.')
    const project = this.stores.project ? await this.stores.project.entities() : []
    const personal = await this.stores.personal.entities()
    const recent = project
      .filter((e) => e.kind === 'session' && (e.summary || e.id === this.sessionId))
      .sort(byUpdated)
      .slice(0, sessions)
      .map((e) => {
        const summary = e.summary ?? ''
        const cut = summary.length > SUMMARY_PREVIEW
        return {
          session_id: e.id,
          ...(e.id === this.sessionId ? { current: true } : {}),
          started: iso(e.started_at),
          updated: iso(e.updated_at),
          summary: cut ? summary.slice(0, SUMMARY_PREVIEW) + '…' : summary || undefined,
          ...(cut ? { truncated: true } : {}),
        }
      })
    return json({
      project: this.project?.key,
      sessions: recent,
      notes: observations(project).sort(byUpdated).slice(0, notes).map(row),
      personal: observations(personal).sort(byUpdated).slice(0, 10).map(row),
    })
  }

  async get(input) {
    const { entity } = await this.#find(input.id)
    if (!entity || entity.kind !== 'observation') return this.#missing(input.id)
    return json({ ...entity, created_at: iso(entity.created_at), updated_at: iso(entity.updated_at) })
  }

  async update(input) {
    if (input.scope !== undefined) return deny('The scope of a note cannot change: save a new note in the other scope and delete this one.')
    const { entity, store } = await this.#find(input.id)
    if (!entity || entity.kind !== 'observation') return this.#missing(input.id)
    const checked = checkFields(input, { partial: true })
    if (checked.error) return deny(checked.error)
    const changed = Object.keys(checked.ok)
    if (!changed.length) return deny('Nothing to change: pass at least one of title, content, type, topic_key, status.')
    const at = await this.now()
    const next = { ...entity, ...checked.ok, updated_at: at }
    if (!next.topic_key) delete next.topic_key
    await store.put(next)
    await this.#touchSession(at)
    await store.compact()
    return json({ id: entity.id, updated: changed })
  }

  async delete(input) {
    const { entity, store } = await this.#find(input.id)
    if (!entity || entity.kind !== 'observation') return this.#missing(input.id)
    await store.delete(entity.id)
    await store.compact()
    return json({ deleted: entity.id, title: entity.title })
  }

  async session_summary(input) {
    const store = this.stores.project
    if (!store) return this.#noProject()
    if (!this.sessionId) return deny('This session has no id to attach a summary to.')
    if (typeof input.content !== 'string' || !input.content.trim()) return deny('content is required: the summary with its ## sections.')
    if (utf8(input.content) > CONTENT_LIMIT) return deny(`content is over ${CONTENT_LIMIT} bytes; keep the summary to what the next session needs.`)
    const at = await this.now()
    const held = (await store.entities()).find((e) => e.kind === 'session' && e.id === this.sessionId)
    await store.put({ id: this.sessionId, kind: 'session', project: this.project?.key, started_at: held?.started_at ?? at, updated_at: at, summary: input.content })
    await store.compact()
    return json({ session_id: this.sessionId, saved: true })
  }

  async timeline(input) {
    const before = intIn(input.before, 0, 20, 5)
    const after = intIn(input.after, 0, 20, 5)
    if (Number.isNaN(before) || Number.isNaN(after)) return deny('before and after must be integers from 0 to 20.')
    const { entity, store } = await this.#find(input.id)
    if (!entity || entity.kind !== 'observation') return this.#missing(input.id)
    const all = observations(await store.entities())
    const same = entity.session_id ? all.filter((e) => e.session_id === entity.session_id) : all
    const ordered = same.sort(byCreated)
    const at = ordered.findIndex((e) => e.id === entity.id)
    const window = ordered.slice(Math.max(0, at - before), at + after + 1)
    return json({
      id: entity.id,
      within: entity.session_id ? `session ${entity.session_id}` : 'project',
      notes: window.map((e) => ({ ...row(e), created: iso(e.created_at), ...(e.id === entity.id ? { focus: true } : {}) })),
    })
  }

  async stats() {
    const describe = async (store) => {
      if (!store) return undefined
      const { state, manifest, logs } = await store.load()
      const live = visible(state)
      const notes = observations(live)
      const count = (key) => notes.reduce((m, e) => ((m[e[key] ?? 'none'] = (m[e[key] ?? 'none'] ?? 0) + 1), m), {})
      return {
        notes: notes.length,
        by_type: count('type'),
        by_status: count('status'),
        sessions: live.filter((e) => e.kind === 'session').length,
        newest: iso(notes.reduce((m, e) => Math.max(m, e.updated_at ?? 0), 0) || undefined),
        storage: { generation: manifest?.generation ?? 0, shards: manifest?.shards?.length ?? 0, log_files: logs.length },
      }
    }
    return json({ project: this.project?.key, source: this.project?.source, project_memory: await describe(this.stores.project), personal_memory: await describe(this.stores.personal) })
  }

  #shared() {
    if (!this.stores.project || !this.project?.root) return {}
    return { dir: `${this.project.root}/${SHARE_DIR}` }
  }

  async export_notes() {
    const { dir } = this.#shared()
    if (!dir) return this.#noProject()
    const report = await exportNotes({ fs: this.fs, store: this.stores.project, dir })
    return json({
      dir: SHARE_DIR,
      ...report,
      next: report.written || report.removed ? `Review the changes in ${SHARE_DIR}/ and commit them to share.` : 'Nothing changed.',
    })
  }

  async import_notes() {
    const { dir } = this.#shared()
    if (!dir) return this.#noProject()
    const { invalid, ...counts } = await importNotes({ fs: this.fs, store: this.stores.project, dir, project: this.project.key })
    if (counts.imported) await this.stores.project.compact()
    return json({ dir: SHARE_DIR, ...counts, ...(invalid.length ? { invalid } : {}) })
  }
}

// Tool name → handler.
export const HANDLERS = {
  mem_current_project: 'current_project',
  mem_save: 'save',
  mem_search: 'search',
  mem_context: 'context',
  mem_get: 'get',
  mem_update: 'update',
  mem_delete: 'delete',
  mem_session_summary: 'session_summary',
  mem_timeline: 'timeline',
  mem_stats: 'stats',
  mem_export: 'export_notes',
  mem_import: 'import_notes',
}

export function runMemoryTool(memory, name, input = {}) {
  const method = HANDLERS[name]
  if (!method) return Promise.resolve(deny(`Unknown memory tool ${name}.`))
  return memory[method](input ?? {})
}
