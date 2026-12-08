// Memory search (docs/decisions/m2-search.md): a Spanish and English tokenizer
// with accent folding and light plural folding, and BM25 over observations.

// Function words of both languages. Short on purpose: a word that carries
// meaning in a technical note (no, not, sin, without) stays searchable.
const STOPWORDS = new Set(
  (
    'a al algo ante con como de del desde donde el ella ellas ellos en entre era es esa ese eso esta este esto ' +
    'fue ha hay la las le les lo los mas mi muy nos o os para pero por que se ser si son su sus te tu un una uno unos unas y ya ' +
    'an and are as at be been but by can could do does for from had has have he her his i if in into is it its me my of on or ' +
    'our she so than that the their them then there these they this those to was we were what when which who will with would you your'
  ).split(' '),
)

const MIN_STEM = 4

// Folds plurals onto their singular for both languages, the same way in
// documents and queries: -ies → -y, then a final -s, then a final -e. So
// files/file → fil, decisiones/decisión → decision, errores/error → error.
// A light rule, not a stemmer: it never joins words with different roots
// beyond that.
export function stem(word) {
  let w = word
  if (w.length > MIN_STEM && w.endsWith('ies')) return w.slice(0, -3) + 'y'
  if (w.length > MIN_STEM && w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1)
  if (w.length > MIN_STEM && w.endsWith('e')) w = w.slice(0, -1)
  return w
}

const WORD = /[\p{L}\p{N}]+/gu
const CAMEL = /[\p{Lu}]?[\p{Ll}\p{N}]+|[\p{Lu}]+(?![\p{Ll}])/gu

// Terms of a text: words split at punctuation and underscores, camelCase
// words also split into their parts, accents folded, stopwords dropped,
// plurals folded.
export function tokenize(text) {
  const out = []
  const raw = String(text ?? '').normalize('NFD').replace(/\p{M}+/gu, '')
  for (const [word] of raw.matchAll(WORD)) {
    const lower = word.toLowerCase()
    if (lower.length < 2 && !/\p{N}/u.test(lower)) continue
    if (!STOPWORDS.has(lower)) out.push(stem(lower))
    if (word !== lower && word !== word.toUpperCase()) {
      const parts = word.match(CAMEL) ?? []
      if (parts.length > 1) for (const p of parts) {
        const lp = p.toLowerCase()
        if (lp.length > 1 && !STOPWORDS.has(lp)) out.push(stem(lp))
      }
    }
  }
  return out
}

export const K1 = 1.2
export const B = 0.75
// A title term counts as much as this many content terms; topic_key and type
// count as title.
export const TITLE_WEIGHT = 3

// Weighted term frequencies and length of one observation.
export function docTerms(e) {
  const tf = new Map()
  let len = 0
  const add = (terms, w) => {
    for (const t of terms) { tf.set(t, (tf.get(t) ?? 0) + w); len += w }
  }
  add(tokenize(`${e.title ?? ''} ${e.topic_key ?? ''} ${e.type ?? ''}`), TITLE_WEIGHT)
  add(tokenize(e.content), 1)
  return { tf, len }
}

export const INDEX_FORMAT = 1

// An index segment over put operations of observations:
// docs[d] = { id, opId, len }, postings: term → [d, tf, d, tf, ...].
// A doc stands for one operation, so it stops counting once a newer
// operation on the same id wins.
export function segment(ops) {
  const docs = []
  const postings = new Map()
  for (const op of ops) {
    const e = op.op === 'put' ? op.entity : undefined
    if (!e || e.kind !== 'observation') continue
    const { tf, len } = docTerms(e)
    const d = docs.length
    docs.push({ id: e.id, opId: op.opId, len })
    for (const [t, f] of tf) {
      let list = postings.get(t)
      if (!list) postings.set(t, (list = []))
      list.push(d, f)
    }
  }
  return { docs, postings }
}

export function serializeSegment(seg) {
  return JSON.stringify({ format: INDEX_FORMAT, docs: seg.docs.map((d) => [d.id, d.opId, d.len]), postings: [...seg.postings] })
}

export function parseSegment(text) {
  const raw = JSON.parse(text)
  if (raw?.format !== INDEX_FORMAT || !Array.isArray(raw.docs) || !Array.isArray(raw.postings)) throw new Error('not an index segment')
  return { docs: raw.docs.map(([id, opId, len]) => ({ id, opId, len })), postings: new Map(raw.postings) }
}

const tieBreak = (a, b) => b.score - a.score || (b.entity.updated_at ?? 0) - (a.entity.updated_at ?? 0) || (a.entity.id < b.entity.id ? -1 : a.entity.id > b.entity.id ? 1 : 0)

// Ranked matches of a query over segments: [{ entity, score }], best first.
// resolve(id, opId) gives the entity a doc stands for while it is live and
// undefined once it is deleted, superseded or replaced; such docs leave the
// collection statistics too, so scores equal those of a fresh index.
// filter keeps entities whose fields equal the given values (undefined values
// are ignored). An entity with at least one query term matches.
export function rank(segments, query, { resolve, limit = 10, filter } = {}) {
  const terms = [...new Set(tokenize(query))]
  // A doc counts once even if two segments hold it.
  const seen = new Set()
  const live = segments.map((seg) => seg.docs.map((d) => {
    const entity = seen.has(d.id) ? undefined : resolve(d.id, d.opId)
    if (entity) seen.add(d.id)
    return entity
  }))
  let n = 0
  let total = 0
  segments.forEach((seg, s) => seg.docs.forEach((d, i) => { if (live[s][i]) { n++; total += d.len } }))
  const avgLen = n ? total / n : 1
  const scores = new Map()
  for (const t of terms) {
    const lists = segments.map((seg) => seg.postings.get(t))
    let df = 0
    lists.forEach((list, s) => { if (list) for (let i = 0; i < list.length; i += 2) if (live[s][list[i]]) df++ })
    if (!df) continue
    const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5))
    lists.forEach((list, s) => {
      if (!list) return
      for (let i = 0; i < list.length; i += 2) {
        const entity = live[s][list[i]]
        if (!entity) continue
        const f = list[i + 1]
        const norm = 1 - B + (B * segments[s].docs[list[i]].len) / avgLen
        scores.set(entity, (scores.get(entity) ?? 0) + (idf * f * (K1 + 1)) / (f + K1 * norm))
      }
    })
  }
  const keep = filter ? Object.entries(filter).filter(([, v]) => v !== undefined) : []
  const hits = []
  for (const [entity, score] of scores) if (keep.every(([k, v]) => entity[k] === v)) hits.push({ entity, score })
  return hits.sort(tieBreak).slice(0, limit)
}
