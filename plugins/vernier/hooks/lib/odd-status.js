// Reads ODD feature documents (odd/tasks/<feature>.md, layout in
// skills/odd-tracking) into a status report: roadmap 1.7,
// docs/decisions/m1-commands-guard.md. Pure: the caller reads the files.

export const TASK_STATES = ['pending', 'in_progress', 'done', 'blocked', 'dropped']
const OPEN_STATES = new Set(['pending', 'in_progress', 'blocked'])

const TASK_LINE = /^\s*[-*]\s+(T\d+)\s+\[([a-z_ -]+)\]\s*(.*)$/i
const HEADER_FIELD = /\b(Objective|Branch|Tests):\s*(.*?)(?=\s+\b(?:Objective|Branch|Tests):|$)/g

// The title, header fields, tasks and counts of one document.
export function parseFeatureDocument(text) {
  const lines = String(text).split(/\r?\n/)
  const doc = { title: undefined, objective: undefined, branch: undefined, tests: undefined, tasks: [], unknown: [] }
  let section = ''
  for (const line of lines) {
    const heading = /^(#{1,6})\s+(.*?)\s*$/.exec(line)
    if (heading) {
      if (heading[1] === '#' && doc.title === undefined) doc.title = heading[2]
      section = heading[1] === '##' ? heading[2].toLowerCase() : section
      continue
    }
    if (!section) {
      for (const [, key, value] of line.matchAll(HEADER_FIELD)) {
        doc[key.toLowerCase()] ??= value.replace(/\.\s*$/, '').trim() || undefined
      }
    }
    if (section === 'tasks') {
      const m = TASK_LINE.exec(line)
      if (!m) continue
      const status = m[2].trim().toLowerCase().replace(/[ -]/g, '_')
      const task = { id: m[1].toUpperCase(), status, text: m[3].replace(/\s+—\s+.*$/, '').trim() }
      doc.tasks.push(task)
      if (!TASK_STATES.includes(status)) doc.unknown.push(task.id)
    }
  }
  doc.counts = Object.fromEntries(TASK_STATES.map((s) => [s, doc.tasks.filter((t) => t.status === s).length]))
  doc.open = doc.tasks.some((t) => OPEN_STATES.has(t.status)) || doc.tasks.length === 0
  doc.next = doc.tasks.find((t) => t.status === 'in_progress') ?? doc.tasks.find((t) => t.status === 'pending')
  return doc
}

const describeCounts = (counts) =>
  TASK_STATES.filter((s) => counts[s]).map((s) => `${counts[s]} ${s.replace('_', ' ')}`).join(', ') || 'no tasks'

// A plain-text report over `[{ path, text }]`, open documents first.
export function statusReport(files) {
  if (!files.length) return 'No feature documents: odd/tasks/ is empty or missing.'
  const docs = files.map(({ path, text }) => ({ path, ...parseFeatureDocument(text) }))
  docs.sort((a, b) => Number(b.open) - Number(a.open) || a.path.localeCompare(b.path))
  const out = []
  for (const d of docs) {
    out.push(`${d.path}: ${d.title ?? '(no title)'} [${d.open ? 'open' : 'closed'}]`)
    if (d.branch) out.push(`  branch: ${d.branch}`)
    if (d.objective) out.push(`  objective: ${d.objective}`)
    out.push(`  tasks: ${describeCounts(d.counts)}`)
    for (const t of d.tasks.filter((t) => OPEN_STATES.has(t.status))) out.push(`  - ${t.id} [${t.status}] ${t.text}`)
    if (d.next) out.push(`  next: ${d.next.id}`)
    if (d.unknown.length) out.push(`  unknown states: ${d.unknown.join(', ')}`)
  }
  const open = docs.filter((d) => d.open).length
  out.push(`${open} open of ${docs.length} feature document${docs.length === 1 ? '' : 's'}.`)
  return out.join('\n')
}
