// Deterministic notices and the ODD phase (roadmap 1.9, 1.10; docs/decisions/m1-notices.md).
// Pure functions: no `$`. Adapted from gentle-shell's lib/exploration-budget.ts,
// lib/context-backstop.ts, lib/commit-slice-signal.ts,
// lib/delivery-conflict-markers.ts, lib/verifier-settle-reminder.ts and
// lib/odd-phase.ts (MIT).
import { backstopThreshold, declaredHighRiskItem } from './admission.js'

const count = (n) => Math.round(n).toLocaleString('en-US')

// UTF-8 length without an encoder.
export function utf8Length(text) {
  let bytes = 0
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0)
    bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4
  }
  return bytes
}

// ---------------------------------------------------------------------------
// Exploration budget: past 3 lookups or 40 KB of output in one user prompt,
// one notice to hand further discovery to the explorer.

export const LOOKUP_LIMIT = 3
export const LOOKUP_BYTES = 40_000

const LOOKUP_COMMANDS = new Set(['ls', 'cat', 'head', 'tail', 'find', 'fd', 'grep', 'rg', 'ag', 'tree', 'wc', 'less'])
const GIT_LOOKUPS = new Set(['log', 'show', 'grep', 'ls-files', 'blame', 'ls-tree'])

// A Bash command is a lookup when every segment starts with a read-only
// discovery command (`cd` aside).
export function isLookupCommand(command) {
  const segments = String(command).split(/&&|\|\||;|\||\n/).map((s) => s.trim()).filter(Boolean)
  if (!segments.length) return false
  let found = false
  for (const segment of segments) {
    const words = segment.split(/\s+/)
    if (words[0] === 'cd') continue
    if (LOOKUP_COMMANDS.has(words[0])) { found = true; continue }
    if (words[0] === 'sed' && words[1] === '-n') { found = true; continue }
    if (words[0] === 'git' && GIT_LOOKUPS.has(words[1])) { found = true; continue }
    return false
  }
  return found
}

export function isLookup(tool, input) {
  if (tool === 'Read' || tool === 'Grep' || tool === 'Glob') return true
  return tool === 'Bash' && isLookupCommand(input?.command ?? '')
}

// A call that may have changed the repository: a file edit, a shell command
// that is not a lookup, a read-only git command or a test run, or a writer
// launch.
export function isChange(tool, input) {
  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit' || tool === 'MultiEdit') return true
  if (tool === 'Agent') return input?.subagent_type === 'vernier:odd-writer'
  if (tool !== 'Bash') return false
  const segments = String(input?.command ?? '').split(/&&|\|\||;|\||\n/).map((x) => x.trim()).filter(Boolean)
  return !segments.every((segment) => {
    const words = segment.split(/\s+/)
    return words[0] === 'cd' || isLookupCommand(segment) || (words[0] === 'git' && GIT_STATE.has(words[1])) || TEST_RUN.test(segment)
  })
}

// Read-only git commands that report state rather than explore code.
const GIT_STATE = new Set(['status', 'diff', 'rev-parse', 'describe', 'merge-base', 'rev-list', 'cat-file', 'for-each-ref'])

// A test run checks the code without changing it.
const TEST_RUN = /^(?:(?:npm|pnpm|yarn|bun)(?: run)? test|node --test|npx (?:vitest|jest|mocha)|pytest|python3? -m (?:pytest|unittest)|go test|cargo test)(?:\s|$)/

// Whether a Skill call runs Claude Code's code-review skill.
export function isCodeReview(tool, input) {
  return tool === 'Skill' && typeof input?.skill === 'string' && /(^|:)code-review$/.test(input.skill)
}

export function newPromptState() {
  return { lookups: 0, bytes: 0, explorationNoticed: false, reviewed: false, reminded: false, changed: false }
}

// Counts one lookup; returns the notice the first time the budget is passed.
export function recordLookup(state, text) {
  state.lookups++
  state.bytes += utf8Length(text ?? '')
  if (state.explorationNoticed || (state.lookups <= LOOKUP_LIMIT && state.bytes <= LOOKUP_BYTES)) return undefined
  state.explorationNoticed = true
  return (
    `Vernier exploration budget: ${count(state.lookups)} lookups and ${count(state.bytes)} bytes of output in this prompt. ` +
    'If more discovery is needed, give it to one vernier:odd-explorer with a precise question instead of reading on here. ' +
    'Reads that prepare an edit you already understand may continue. This notice is context, not a new request.'
  )
}

// ---------------------------------------------------------------------------
// Context backstop: one notice per crossing; falling below re-arms it.

export function backstopCrossing(armed, context) {
  const tokens = context?.tokens
  if (typeof tokens !== 'number') return { armed, notice: undefined }
  const threshold = backstopThreshold(context.window)
  if (tokens < threshold) return { armed: true, notice: undefined }
  if (!armed) return { armed, notice: undefined }
  const share = context.window > 0 ? ` (${Math.round((tokens / context.window) * 100)}% of the window)` : ''
  return {
    armed: false,
    notice:
      `Vernier context backstop: this conversation holds ${count(tokens)} tokens${share}, at or past the ${count(threshold)}-token backstop. ` +
      'Hand the next unit that needs several reads, edits and checks to a vernier:odd-writer with a short brief; keep single small edits and state checks here. ' +
      'This notice is context, not a new request.',
  }
}

// ---------------------------------------------------------------------------
// git commit: where it runs, the slice it leaves, the conflict markers it adds.

const COMMIT = /^\s*(?:\w+=\S*\s+)*git(?:\s+-[Cc]\s+\S+)*\s+commit(?:\s|$)/
const SEGMENT = /;|&&|\|\||\n/

// A git commit that starts a shell segment; a message that mentions one is not.
export function isGitCommitCommand(command) {
  return String(command).split(/[;&|(\n]/).some((segment) => COMMIT.test(segment))
}

const unquote = (v) => v.replace(/^["']|["']$/g, '')
const join = (base, path) => (path.startsWith('/') ? path : `${base.replace(/\/$/, '')}/${path}`)

// The directory the commit runs in: each `cd <dir>` before it, then `git -C <dir>`.
export function commitDirectory(command, cwd) {
  let base = cwd
  for (const segment of String(command).split(SEGMENT)) {
    if (COMMIT.test(segment)) {
      const c = /\bgit\s+-C\s+("[^"]+"|'[^']+'|\S+)/.exec(segment)?.[1]
      return c ? join(base, unquote(c)) : base
    }
    const cd = /^\s*cd\s+("[^"]+"|'[^']+'|\S+)\s*$/.exec(segment)?.[1]
    if (cd) base = join(base, unquote(cd))
  }
  return base
}

// What the commit will record beyond today's index, or undefined when a git
// command before it changes the index in a way this check cannot predict
// (restore, reset, rm, stash...). `whole`: every tracked change (`-a`,
// `--all`, or `git add` of the whole tree); `paths`: what an earlier
// `git add <paths>` stages.
const INDEX_CHANGERS = new Set(['restore', 'reset', 'rm', 'mv', 'stash', 'checkout', 'switch', 'merge', 'rebase', 'cherry-pick', 'revert', 'am', 'apply', 'commit', 'read-tree', 'update-index'])

// Shell words: whitespace splits, quotes group and are removed.
function words(segment) {
  const out = []
  for (const m of segment.matchAll(/(?:"[^"]*"|'[^']*'|[^\s"']+)+/g)) out.push(m[0].replace(/"([^"]*)"|'([^']*)'/g, '$1$2'))
  return out
}

function gitArgs(segment) {
  const w = words(segment)
  let i = 0
  while (/^\w+=/.test(w[i] ?? '')) i++
  if (w[i] !== 'git') return undefined
  i++
  while (i < w.length && w[i].startsWith('-')) i += w[i] === '-C' || w[i] === '-c' ? 2 : 1
  return w.slice(i)
}

export function commitPlan(command) {
  const plan = { whole: false, paths: [] }
  for (const segment of String(command).split(SEGMENT)) {
    const args = gitArgs(segment)
    if (!args) continue
    const [sub, ...rest] = args
    if (sub === 'commit') {
      if (rest.some((a) => a === '--all' || /^-[a-zA-Z]*a[a-zA-Z]*$/.test(a))) plan.whole = true
      return plan
    }
    if (sub === 'add' || sub === 'stage') {
      const paths = rest.filter((a) => !a.startsWith('-'))
      if (!paths.length || paths.includes('.') || rest.some((a) => ['-A', '--all', '-u', '--update'].includes(a))) plan.whole = true
      else plan.paths.push(...paths)
      continue
    }
    if (INDEX_CHANGERS.has(sub)) return undefined
  }
  return plan
}

export const SLICE_LINES = 400
const GENERATED = [/(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?|Cargo\.lock|go\.sum|poetry\.lock|composer\.lock|Gemfile\.lock)$/, /\.min\.(js|css)$/]

// Authored lines in a `git diff --numstat -z -M` output, lock and minified files aside.
export function authoredLines(numstat) {
  let lines = 0
  const fields = String(numstat).split('\0')
  for (let i = 0; i < fields.length; i++) {
    const [added, deleted, inline] = fields[i].split('\t')
    if (deleted === undefined) continue
    const path = inline === '' ? fields[(i += 2)] : inline
    if (!path || added === '-' || GENERATED.some((p) => p.test(path))) continue
    lines += Number(added) + Number(deleted)
  }
  return lines
}

// One line after a commit on a feature branch, or undefined. `git(args)`
// resolves to trimmed stdout, or undefined when git failed.
export async function commitSliceReport(git) {
  const branch = await git(['symbolic-ref', '-q', '--short', 'HEAD'])
  if (!branch) return undefined
  let target = await git(['symbolic-ref', '-q', '--short', 'refs/remotes/origin/HEAD'])
  for (const name of ['main', 'master']) {
    if (target) break
    if ((await git(['rev-parse', '--verify', '-q', `refs/heads/${name}`])) !== undefined) target = name
  }
  if (!target || branch === target || `origin/${branch}` === target) return undefined
  const base = await git(['merge-base', 'HEAD', target])
  const commits = base ? Number(await git(['rev-list', '--count', `${base}..HEAD`])) : 0
  if (!base || !(commits > 0)) return undefined
  const numstat = await git(['diff', '--numstat', '-z', '-M', base, 'HEAD'])
  if (numstat === undefined) return undefined
  const lines = authoredLines(numstat)
  const head = `Vernier commit slice: ${lines} authored lines in ${commits} commit${commits === 1 ? '' : 's'} on ${branch} since ${target} (lock files excluded).`
  return lines > SLICE_LINES
    ? `${head} Past the ~${SLICE_LINES}-line slice: record the slice boundary in the feature document and choose how to deliver when publishing.`
    : `${head} ${SLICE_LINES - lines} lines left in the ~${SLICE_LINES}-line slice.`
}

// Files whose added lines (a `git diff -U0` output) hold a whole set of
// conflict markers: an opening, a separator and a closing line.
export function filesAddingConflictMarkers(diff) {
  const found = []
  let file
  let seen
  const close = () => { if (file && seen.size === 3) found.push(file) }
  for (const line of String(diff).split('\n')) {
    if (line.startsWith('diff --git ')) { close(); file = undefined; seen = new Set(); continue }
    if (line.startsWith('+++ ')) { file = line.slice(4).replace(/^b\//, ''); continue }
    if (!file || !line.startsWith('+')) continue
    if (/^\+<{7}(?:\s|$)/.test(line)) seen.add('<')
    else if (/^\+={7}\s*$/.test(line)) seen.add('=')
    else if (/^\+>{7}(?:\s|$)/.test(line)) seen.add('>')
  }
  close()
  return found
}

export function conflictMarkerRefusal(files) {
  const shown = files.slice(0, 5).map((f) => `\`${f}\``).join(', ')
  const more = files.length > 5 ? ` and ${files.length - 5} more` : ''
  return `Commit refused by Vernier: it would add unresolved conflict markers (<<<<<<<, =======, >>>>>>>) to ${shown}${more}. Resolve them, stage the result and commit again.`
}

// ---------------------------------------------------------------------------
// Settle reminder: a final message that declares `Risk: item N` with no
// code-review skill run in the user's prompt gets one reminder; the
// reminder's own turn cannot earn another (docs/decisions/m5-review.md).

// Only for a prompt that changed something: a Risk line on a proposal has
// nothing to review yet.
export function settleReminder(state, finalText) {
  if (state.reminded || state.reviewed || !state.changed) return undefined
  const item = declaredHighRiskItem(finalText ?? '')
  if (item === undefined) return undefined
  state.reminded = true
  return (
    `Vernier review reminder: your final message declares \`Risk: item ${item}\`, but the code-review skill did not run for this prompt. ` +
    'Run it now (Skill tool, skill `code-review`, args `medium`), fix the findings you confirm, rerun the checks and report again. ' +
    "The user's approval does not replace that check. If it cannot run, say what remains unproven and do not call the change complete."
  )
}

// ---------------------------------------------------------------------------
// ODD phase

export const ODD_PHASES = ['authorizing', 'exploring', 'researching', 'deciding', 'planning', 'implementing', 'checking', 'closing']

export function phaseStatus(phase) {
  return ODD_PHASES.includes(phase) ? `ODD · ${phase}…` : undefined
}
