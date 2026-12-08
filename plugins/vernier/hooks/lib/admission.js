// Writer and verifier admission rules (roadmap 1.8; docs/decisions/m1-admission.md).
// Pure functions: no `$`, so the tests can drive them directly. Adapted from
// gentle-shell's lib/writer-surfaces.ts, lib/bounded-writer-admission.ts,
// lib/verifier-admission.ts and lib/context-backstop.ts (MIT).

// ---------------------------------------------------------------------------
// Surface overlap
//
// Two writers may run together only when no path can fall under both of their
// `## Allowed edit surfaces`. The check errs towards "overlaps": an entry covers
// what it matches and everything below it, and anything this code cannot reason
// about overlaps everything. `**` is a globstar only as a whole segment.

const GLOB_CHARS = /[*?{}]/
const MAX_PAIRS_SHOWN = 5

// Repository-relative, `/`-separated, lowercased (a case-insensitive file system
// makes `A.ts` and `a.ts` one file). Undefined when the entry cannot be scoped.
export function normalizeSurfaceEntry(entry) {
  let value = String(entry).trim().replace(/^(?:[-*+]|\d+[.)]) +/, '')
  const quoted = /^`([^`]*)`$/.exec(value)
  if (quoted) value = quoted[1]
  value = value.normalize('NFC')
  if (!value || /^(?:\/|~|[A-Za-z]:)/.test(value)) return undefined
  const segments = value.split('/').filter((s) => s !== '' && s !== '.')
  if (!segments.length || segments.includes('..')) return undefined
  return segments.join('/').toLowerCase()
}

// Glob syntax left uninterpreted, so the entry overlaps everything: bracket
// classes, extglob groups, backslashes (escape or separator, no telling) and
// braces that nest, do not balance, or cross a `/`.
function uninterpretable(entry) {
  if (/[[\]()\\]/.test(entry)) return true
  return entry.split('/').some((segment) => {
    let depth = 0
    for (const ch of segment) {
      if (ch === '{' && ++depth > 1) return true
      if (ch === '}' && --depth < 0) return true
    }
    return depth !== 0
  })
}

// One segment as a regular expression: `*`, `?` and one level of braces.
function segmentRegExp(pattern) {
  let source = ''
  let inBraces = false
  for (const ch of pattern) {
    if (ch === '*') source += '[^/]*'
    else if (ch === '?') source += '[^/]'
    else if (ch === '{') { inBraces = true; source += '(?:' }
    else if (ch === '}') { inBraces = false; source += ')' }
    else if (ch === ',' && inBraces) source += '|'
    else source += ch.replace(/[.+^$|\\/()[\]{}]/g, '\\$&')
  }
  return new RegExp(`^${source}$`)
}

// Two globs can share a match only if their literal heads agree up to the
// shorter one, and so do their literal tails.
function affixesCompatible(a, b) {
  const head = (v) => { const i = v.search(GLOB_CHARS); return i < 0 ? v : v.slice(0, i) }
  const tail = (v) => { let i = v.length - 1; while (i >= 0 && !GLOB_CHARS.test(v[i])) i--; return v.slice(i + 1) }
  const [ha, hb, ta, tb] = [head(a), head(b), tail(a), tail(b)]
  return (ha.startsWith(hb) || hb.startsWith(ha)) && (ta.endsWith(tb) || tb.endsWith(ta))
}

function segmentsCompatible(a, b) {
  const aGlob = GLOB_CHARS.test(a)
  const bGlob = GLOB_CHARS.test(b)
  if (!aGlob && !bGlob) return a === b
  // One `?` matches one UTF-16 unit, and a non-ASCII character may take two.
  if (/[^\x00-\x7f]/.test(a + b)) return true
  if (!aGlob || !bGlob) {
    const [literal, pattern] = aGlob ? [b, a] : [a, b]
    return segmentRegExp(pattern).test(literal)
  }
  return affixesCompatible(a, b)
}

// Whether some path could fall under both entries. Segment by segment: `**`
// can absorb the rest, and the entry that ends first names a directory that
// covers whatever the other continues with.
export function surfacesOverlap(a, b) {
  const left = normalizeSurfaceEntry(a)
  const right = normalizeSurfaceEntry(b)
  if (left === undefined || right === undefined || uninterpretable(left) || uninterpretable(right)) return true
  const as = left.split('/')
  const bs = right.split('/')
  for (let i = 0; i < Math.min(as.length, bs.length); i++) {
    if (as[i] === '**' || bs[i] === '**') return true
    if (!segmentsCompatible(as[i], bs[i])) return false
  }
  return true
}

// Every overlapping pair; an empty list claims the whole tree.
export function overlappingSurfaces(a, b) {
  const pairs = []
  for (const left of a.length ? a : ['.']) {
    for (const right of b.length ? b : ['.']) if (surfacesOverlap(left, right)) pairs.push([left, right])
  }
  return pairs
}

// ---------------------------------------------------------------------------
// `## Allowed edit surfaces`

const SURFACES_HEADING = /^## Allowed edit surfaces[ \t]*$/gim
const ANY_HEADING = /^ {0,3}#{1,6} /
const LIST_MARKER = /^(?:[-*+]|\d+[.)]) +/
const CONTROL = /\p{Cc}|\p{Zl}|\p{Zp}/u
const SHOWN_MAX = 80

const shown = (line) => {
  const text = line.trim().replace(/\p{Cc}|\p{Zl}|\p{Zp}/gu, (c) => `\\u${c.codePointAt(0).toString(16).padStart(4, '0')}`)
  return text.length > SHOWN_MAX ? `${text.slice(0, SHOWN_MAX - 1)}…` : text
}

// The path an entry line names, or why it names none.
export function surfaceEntry(line) {
  const bare = line.replace(/^ {0,3}/, '')
  if (/^(?:[-*+]|\d+[.)])$/.test(bare)) return { problem: 'is a list marker with no path' }
  if (CONTROL.test(line)) return { problem: 'contains a control character' }
  const unlisted = bare.replace(LIST_MARKER, '')
  const quoted = /^`([^`]+)`$/.exec(unlisted)
  if (unlisted.includes('`') && !quoted) return { problem: 'has text outside the backticks around its path' }
  const path = (quoted ? quoted[1] : unlisted).replace(/\\/g, '/')
  if (!quoted && /\s/.test(path)) return { problem: 'has spaces; give one path per line, in backticks if the path has spaces' }
  if (/^(?:\/|~|[A-Za-z]:)/.test(path)) return { problem: 'is absolute or under the home directory; use a repository-relative path' }
  const relative = path.replace(/^(?:\.\/)+/, '')
  if (!relative || relative === '.') return { problem: 'names the whole repository; list only what the task edits' }
  if (relative.split('/').includes('..')) return { problem: 'leaves the repository with `..`' }
  if (/[*?[\]{}]/.test(relative.split('/')[0])) return { problem: 'starts with a glob, which spans the whole repository; start with a directory, as in `src/**/*.ts`' }
  return { path: relative }
}

// The surfaces a launch prompt declares: `{ paths }`, or `{ problem }` naming
// what to fix. Every entry runs to the next Markdown heading; a repeated
// section must list the same entries.
export function parseAllowedEditSurfaces(text) {
  let found
  let section = 0
  for (const heading of String(text).matchAll(SURFACES_HEADING)) {
    section++
    const lines = text.slice(heading.index + heading[0].length).split(/\r?\n/)
    const end = lines.findIndex((l) => ANY_HEADING.test(l))
    const entries = (end === -1 ? lines : lines.slice(0, end)).map((l) => l.replace(/ +$/, '')).filter(Boolean)
    if (!entries.length) return { problem: 'The `## Allowed edit surfaces` section is empty; list one path per line before the next heading.' }
    const paths = []
    for (const [i, entry] of entries.entries()) {
      const parsed = surfaceEntry(entry)
      if (parsed.problem) {
        const where = `line ${i + 1}${section > 1 ? ` of section ${section}` : ''}`
        return { problem: `Allowed edit surfaces entry "${shown(entry)}" (${where}) ${parsed.problem}.` }
      }
      paths.push(parsed.path)
    }
    const unique = [...new Set(paths)].sort()
    if (found && found.join('\n') !== unique.join('\n')) {
      return { problem: 'The `## Allowed edit surfaces` sections disagree; keep one section.' }
    }
    found = unique
  }
  if (found) return { paths: found }
  const nearMiss = String(text)
    .split(/\r?\n/)
    .find((l) => /^ {0,3}#{1,6}[ \t]/.test(l) && /\b(?:edit[ \t]+surfaces?|allowed[ \t]+(?:edit|files|paths))\b/i.test(l))
  if (nearMiss) return { problem: `No \`## Allowed edit surfaces\` heading; "${shown(nearMiss)}" is close: spell it exactly \`## Allowed edit surfaces\`.` }
  return { problem: 'No `## Allowed edit surfaces` heading; add it with one repository-relative path per line.' }
}

// ---------------------------------------------------------------------------
// Task and risk lines

// `Spec: odd/tasks/<feature>.md` starting a line (a list item counts), with a
// task `T<n>` later on the same line. A mention inside prose does not count.
const SPEC_LINE = /^[ \t]*(?:[-*+][ \t]+)?Spec:[ \t]*`?(odd\/tasks\/[^\s,`()]+\.md)`?[^\n]*?\bT\d+\b/gm

// The feature documents a prompt's `Spec:` lines name, in order.
export function specDocuments(text) {
  return [...String(text).matchAll(SPEC_LINE)].map((m) => m[1])
}

// `Risk: item N` (N in 1-6) starting a line, a list item or a sentence. `Risk:
// none` and a mention mid-sentence ("never write Risk: item 3") do not count.
const RISK_ITEM_LINE = /(?:^[ \t]*(?:[-*+][ \t]+)?|[.!?][ \t]+)Risk:[ \t]*item[ \t]+([1-6])(?!\d)/m

// The first high-risk item the text declares, or undefined.
export function declaredHighRiskItem(text) {
  const m = RISK_ITEM_LINE.exec(String(text))
  return m ? Number(m[1]) : undefined
}

// ---------------------------------------------------------------------------
// Context backstop
//
// Past this many tokens in the parent's context, handing a unit to a writer
// pays for itself: the smaller of 150k tokens and 15% of the window.

export const BACKSTOP_TOKENS = 150_000
export const BACKSTOP_FRACTION = 0.15

export function backstopThreshold(window) {
  const ok = typeof window === 'number' && Number.isFinite(window) && window > 0
  return ok ? Math.min(BACKSTOP_TOKENS, Math.max(1, Math.floor(BACKSTOP_FRACTION * window))) : BACKSTOP_TOKENS
}

// Unknown tokens (right after a compaction, say) never count as reached.
export function backstopReached(context) {
  return typeof context?.tokens === 'number' && context.tokens >= backstopThreshold(context.window)
}

// ---------------------------------------------------------------------------
// A parallel batch: the message that launches this writer calls nothing but
// two or more writers, each with valid surfaces, pairwise disjoint.

export function isParallelWriterBatch(toolUses, writerType) {
  if (!Array.isArray(toolUses) || toolUses.length < 2) return false
  const claims = []
  for (const use of toolUses) {
    if (use?.name !== 'Agent' || use.input?.subagent_type !== writerType) return false
    const parsed = parseAllowedEditSurfaces(use.input.prompt ?? '')
    if (!parsed.paths) return false
    if (claims.some((other) => overlappingSurfaces(parsed.paths, other).length)) return false
    claims.push(parsed.paths)
  }
  return true
}

// ---------------------------------------------------------------------------
// Live writers

// Claims of running writers, keyed by agent id (or a launch key until the
// agent starts). Writers in different working directories never conflict.
export class WriterRegistry {
  #live = new Map()

  get size() {
    return this.#live.size
  }

  conflicts(root, surfaces, except) {
    const found = []
    for (const [id, writer] of this.#live) {
      if (id === except || writer.root !== root) continue
      const pairs = overlappingSurfaces(surfaces, writer.surfaces)
      if (pairs.length) found.push({ id, pairs })
    }
    return found
  }

  claim(id, root, surfaces) {
    this.#live.set(id, { root, surfaces: [...surfaces] })
  }

  rekey(from, to) {
    const claim = this.#live.get(from)
    if (!claim) return
    this.#live.delete(from)
    this.#live.set(to, claim)
  }

  release(id) {
    return this.#live.delete(id)
  }
}

// ---------------------------------------------------------------------------
// Rejections, in the words the parent model reads

export function conflictMessage(conflicts) {
  const details = conflicts
    .map(({ id, pairs }) => {
      const listed = pairs.slice(0, MAX_PAIRS_SHOWN).map(([mine, theirs]) => `\`${mine}\` overlaps \`${theirs}\``).join(', ')
      const more = pairs.length > MAX_PAIRS_SHOWN ? ` and ${pairs.length - MAX_PAIRS_SHOWN} more` : ''
      return `writer ${id} (${listed}${more})`
    })
    .join('; ')
  return (
    `Writer refused: its Allowed edit surfaces overlap a running writer: ${details}. ` +
    'Wait for that writer to report, or narrow `## Allowed edit surfaces` to paths it does not cover, then relaunch.'
  )
}

export const SURFACES_FIX =
  'Fix only that section and relaunch with the rest of the prompt unchanged. Derive the paths from the task yourself; do not ask the user for them.'

export const WRITER_REJECTION =
  'Writer refused: a writer runs only for a task of an existing feature document (`Spec: odd/tasks/<feature>.md T<n>` on its own line), ' +
  'once your context is past the backstop, or as one of two or more writers with disjoint `## Allowed edit surfaces` launched together in a message that calls nothing else. ' +
  'This launch is none of those. Do the unit inline yourself now, and say in one line that a writer would cost more than the change. ' +
  'Do not retry the launch, and never create a feature document just to get a writer admitted.'

export const VERIFIER_REJECTION =
  'Verifier refused: an independent verifier runs only for a change that declares a high-risk item. ' +
  'No `Risk: item N` line was found in the launch prompt (it must start a line, a list item or a sentence, as in `Risk: item 2 (token handling)`), ' +
  'and the prompt names no task of an existing feature document. Run the change\'s focused test and the suite inline yourself instead. ' +
  'Do not retry the launch, and never add a Risk line only to get a verifier admitted.'
