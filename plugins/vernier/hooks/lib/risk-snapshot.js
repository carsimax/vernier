// Builds the candidate for risk_assess with git and applies risk-rules.js.
// `git(args, init)` runs one git command and resolves
// { exitCode, stdout, stderr, isStdoutTruncated }; the hook passes a wrapper
// over $.process.run, tests pass a stub.
//
// Candidate: the working tree (tracked changes plus untracked files that are
// not ignored), frozen as a tree through a private index, compared with the
// tree of `base` (default HEAD). The user's own index is never touched.
import {
  canonicalReasons,
  classify,
  countChangedLines,
  escalate,
  ext,
  isContentScanEligible,
  isDangerousSinkLine,
  isGeneratedGoldenPath,
  isPassiveContentCandidateStat,
  isPassiveDocumentContent,
  isProcessSpawnLine,
  isTestRiskPath,
  pathReasons,
  publicReasons,
  publicRisk,
  removeFallbackReasons,
  SCAN_BYTE_LIMIT,
  tierFromReasons,
} from './risk-rules.js'

const BATCH = 100

const literal = (paths) => paths.map((p) => ':(literal)' + p)

function chunks(items) {
  const out = []
  for (let i = 0; i < items.length; i += BATCH) out.push(items.slice(i, i + BATCH))
  return out
}

async function must(git, args, init) {
  const r = await git(args, init)
  if (r.exitCode !== 0) throw new Error(`git ${args[0]} failed: ${(r.stderr || '').trim() || 'exit ' + r.exitCode}`)
  return r.stdout
}

async function treeOf(git, rev) {
  const r = await git(['rev-parse', '--verify', '--quiet', rev + '^{tree}'])
  return r.exitCode === 0 ? r.stdout.trim() : null
}

async function emptyTree(git) {
  return (await must(git, ['hash-object', '-t', 'tree', '--stdin'], { stdin: '' })).trim()
}

async function candidateTree(git, root) {
  let index = (await must(git, ['rev-parse', '--git-path', 'vernier-risk-index'])).trim()
  if (!index.startsWith('/')) index = root + '/' + index
  const env = { GIT_INDEX_FILE: index }
  const head = await treeOf(git, 'HEAD')
  await must(git, head ? ['read-tree', head] : ['read-tree', '--empty'], { env })
  await must(git, ['add', '-A', '--', '.'], { env })
  return (await must(git, ['write-tree'], { env })).trim()
}

const DIFF_FLAGS = ['--no-renames', '--no-ext-diff', '--no-textconv', '--ignore-submodules=none']

async function diffStats(git, baseTree, candTree) {
  const numstat = await must(git, ['diff', '--numstat', '-z', ...DIFF_FLAGS, baseTree, candTree, '--'])
  const stats = new Map()
  for (const record of numstat.split('\u0000')) {
    if (!record) continue
    const [add, del, path] = record.split('\t')
    const binary = add === '-' && del === '-'
    stats.set(path, { path, additions: binary ? 0 : Number(add), deletions: binary ? 0 : Number(del), binary, modeOnly: false, oldMode: '', newMode: '' })
  }
  const raw = (await must(git, ['diff', '--raw', '-z', ...DIFF_FLAGS, baseTree, candTree, '--'])).split('\u0000')
  for (let i = 0; i < raw.length; i++) {
    const header = raw[i]
    if (!header.startsWith(':')) continue
    const [oldMode, newMode, oldObject, newObject] = header.slice(1).split(' ')
    const stat = stats.get(raw[++i])
    if (!stat) continue
    stat.oldMode = oldMode
    stat.newMode = newMode
    stat.modeOnly = oldObject === newObject && oldMode !== newMode
  }
  return [...stats.values()]
}

// path -> { oid, size } for regular blobs of `tree` among `paths`.
async function blobs(git, tree, paths) {
  const out = new Map()
  for (const batch of chunks(paths)) {
    const listing = await must(git, ['ls-tree', '-r', '-l', '-z', tree, '--', ...literal(batch)])
    for (const entry of listing.split('\u0000')) {
      if (!entry) continue
      const tab = entry.indexOf('\t')
      const [, type, oid, size] = entry.slice(0, tab).split(/\s+/)
      if (type === 'blob') out.set(entry.slice(tab + 1), { oid, size: Number(size) })
    }
  }
  return out
}

async function activePassivePaths(git, stats, baseTree, candTree) {
  const candidates = stats.filter((s) => !isGeneratedGoldenPath(s.path) && isPassiveContentCandidateStat(s))
  const active = new Set()
  if (candidates.length === 0) return active
  const paths = candidates.map((s) => s.path)
  const byTree = { base: await blobs(git, baseTree, paths), cand: await blobs(git, candTree, paths) }
  let scanned = 0
  for (const t of Object.values(byTree)) for (const b of t.values()) scanned += b.size
  if (scanned > SCAN_BYTE_LIMIT) return new Set(paths)
  for (const stat of candidates) {
    for (const [side, mode] of [['base', stat.oldMode], ['cand', stat.newMode]]) {
      if (!mode || mode === '000000') continue
      const blob = byTree[side].get(stat.path)
      if (!blob) throw new Error(`blob for ${stat.path} is missing from its tree`)
      const text = await must(git, ['cat-file', 'blob', blob.oid])
      if (!isPassiveDocumentContent(stat.path, text)) {
        active.add(stat.path)
        break
      }
    }
  }
  return active
}

async function processReasons(git, stats, baseTree, candTree) {
  const paths = []
  const extensionless = []
  for (const stat of stats) {
    if (isContentScanEligible(stat) && !isTestRiskPath(stat.path)) paths.push(stat.path)
    else if (ext(stat.path) === '' && (stat.newMode === '100644' || stat.newMode === '100755')) extensionless.push(stat.path)
  }
  if (paths.length === 0 && extensionless.length === 0) return []
  const reasons = []
  const scanLimit = (path) => [{ code: 'process_scan_limit', signal: 'shell_process', path }]

  let scanned = 0
  for (const tree of [baseTree, candTree]) {
    const found = await blobs(git, tree, paths)
    for (const [path, b] of found) {
      scanned += b.size
      if (scanned > SCAN_BYTE_LIMIT) return scanLimit(path)
    }
    // A shebang counts only on the candidate side, where the file still runs.
    if (tree !== candTree || found.size === 0) continue
    for (const batch of chunks([...found.keys()])) {
      const r = await git(['grep', '-I', '-l', '-z', '-i', '-E', '^#!', tree, '--', ...literal(batch)])
      if (r.exitCode !== 0 && r.exitCode !== 1) throw new Error('git grep failed: ' + r.stderr)
      for (const match of r.stdout.split('\u0000')) {
        const path = match.startsWith(tree + ':') ? match.slice(tree.length + 1) : match
        if (path) reasons.push({ code: 'process_boundary', signal: 'shell_process', path })
      }
    }
  }

  for (const batch of chunks(paths)) {
    const args = ['-c', 'core.quotePath=false', 'diff', '--text', '--no-color', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/', '--unified=0', baseTree, candTree, '--', ...literal(batch)]
    const r = await git(args)
    if (r.isStdoutTruncated) return scanLimit(batch[0])
    if (r.exitCode !== 0) throw new Error('git diff failed: ' + r.stderr)
    const known = new Set(batch)
    let current = ''
    let inHunk = false
    let processSeen = false
    let sinkSeen = false
    for (const line of r.stdout.split('\n')) {
      if (line.startsWith('diff --git ')) {
        const sep = line.lastIndexOf(' b/')
        if (sep < 0) return scanLimit(batch[0])
        current = line.slice(sep + 3)
        if (!known.has(current)) return scanLimit(batch[0])
        inHunk = processSeen = sinkSeen = false
      } else if (line.startsWith('@@')) {
        inHunk = true
      } else if (inHunk && line.startsWith('+')) {
        const added = line.slice(1)
        if (!processSeen && isProcessSpawnLine(current, added)) {
          reasons.push({ code: 'process_boundary', signal: 'shell_process', path: current })
          processSeen = true
        }
        if (!sinkSeen && isDangerousSinkLine(current, added)) {
          reasons.push({ code: 'dangerous_sink', signal: 'dangerous_sink', path: current })
          sinkSeen = true
        }
      }
    }
  }

  for (const [path, blob] of await blobs(git, candTree, extensionless)) {
    if (blob.size < 2) continue
    const first = (await must(git, ['cat-file', 'blob', blob.oid])).slice(0, 256).split('\n')[0]
    if (first.startsWith('#!') && first.slice(2).trim() !== '') reasons.push({ code: 'process_boundary', signal: 'shell_process', path })
  }
  return canonicalReasons(reasons)
}

// The assessment risk_assess returns, or { error }.
export async function assessRisk(git, { base = 'HEAD', escalation = null } = {}) {
  const root = (await must(git, ['rev-parse', '--show-toplevel'])).trim()
  let baseTree = await treeOf(git, base)
  if (!baseTree) {
    if (base !== 'HEAD') return { error: `base "${base}" does not name a commit or tree in this repository.` }
    baseTree = await emptyTree(git)
  }
  const candTree = await candidateTree(git, root)
  const stats = await diffStats(git, baseTree, candTree)
  if (stats.length === 0) {
    return { risk: 'none', reasons: [], changed_paths: 0, changed_lines: 0, base, base_tree: baseTree, candidate_tree: candTree }
  }

  const active = await activePassivePaths(git, stats, baseTree, candTree)
  let reasons = pathReasons(stats, active)
  const fromContent = await processReasons(git, stats, baseTree, candTree)
  if (fromContent.length) reasons = canonicalReasons([...removeFallbackReasons(reasons), ...fromContent])

  const tier = classify(stats, reasons, active)
  if (tierFromReasons(reasons) !== tier) return { error: `risk tier ${tier} is not explained by its reasons; this is a Vernier defect.` }

  const raised = escalate(publicRisk(tier), publicReasons(reasons), escalation)
  return {
    risk: raised.risk,
    reasons: raised.reasons,
    changed_paths: stats.length,
    changed_lines: countChangedLines(stats),
    base,
    base_tree: baseTree,
    candidate_tree: candTree,
  }
}
