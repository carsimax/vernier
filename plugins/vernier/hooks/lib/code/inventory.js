// The code index's file inventory and location (docs/decisions/m3-inventory.md).
// Pure: `git(args)` runs git in the session's directory and resolves
// { exitCode, stdout, isStdoutTruncated }; `fs` is $.fs or a fake.

export const INDEX_DIR = '.vernier/index'
export const EXCLUDE_LINE = '/.vernier/index/'

// Extension → language, for the extractors of M3.2.
export const LANGUAGES = {
  ts: 'typescript', tsx: 'typescript', mts: 'typescript', cts: 'typescript',
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  go: 'go',
  py: 'python', pyi: 'python',
  rs: 'rust',
  java: 'java',
  cs: 'csharp',
  php: 'php',
  rb: 'ruby',
}
const EXTENSIONS = Object.keys(LANGUAGES)

export function languageOf(path) {
  const dot = path.lastIndexOf('.')
  // No dot in the base name, or only a leading one (.ts is a hidden file, not TypeScript).
  if (dot <= path.lastIndexOf('/') + 1) return undefined
  return LANGUAGES[path.slice(dot + 1).toLowerCase()]
}

// Pathspecs for every source file of the tree. Sixteen globs cost git little;
// thousands of them (one per directory) cost seconds, so splitting below uses
// literal prefixes instead.
export const SOURCE_SPECS = EXTENSIONS.map((ext) => `:(glob,icase)**/*.${ext}`)
const literal = (path) => `:(literal)${path}`

const split = (stdout) => stdout.split('\0').filter(Boolean)
const LIST = ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate', '--']

// Where the session's working tree and its git directory are, or undefined
// outside git. Each worktree has its own top level, so its own index; the
// exclude file is shared by all worktrees (it lives in the common directory).
export async function locate(git) {
  const top = await git(['rev-parse', '--show-toplevel'])
  if (top?.exitCode !== 0 || !top.stdout.trim()) return undefined
  const common = await git(['rev-parse', '--path-format=absolute', '--git-common-dir'])
  if (common?.exitCode !== 0 || !common.stdout.trim()) return undefined
  const root = top.stdout.trim()
  return { root, common: common.stdout.trim(), index: `${root}/${INDEX_DIR}` }
}

// Adds EXCLUDE_LINE to the repository's info/exclude unless a line already
// says so. Returns true when it wrote.
export async function ensureExcluded(fs, common) {
  const path = `${common}/info/exclude`
  let text = ''
  try {
    text = await fs.read(path)
  } catch { /* no exclude file yet */ }
  const lines = text.split('\n').map((l) => l.trim())
  if (lines.includes(EXCLUDE_LINE) || lines.includes(EXCLUDE_LINE.slice(0, -1))) return false
  const sep = text && !text.endsWith('\n') ? '\n' : ''
  await fs.write(path, `${text}${sep}# Vernier's code index, rebuilt per worktree\n${EXCLUDE_LINE}\n`)
  return true
}

// Source files of the working tree: tracked and untracked but not ignored,
// minus tracked files deleted from disk, sorted, with their language.
// When git's output reaches the 4 MiB $.process.run limit, the tree is listed
// in parts: `list(dir)` names the entries of root-relative dir ('' or 'a/b'),
// and each part is a set of literal paths, halved until its output fits.
export async function inventory(git, list) {
  const paths = new Set()
  let calls = 0
  const run = async (specs) => {
    calls++
    const r = await git([...LIST, ...specs])
    if (r.exitCode !== 0) throw new Error(`git ls-files failed: ${String(r.stderr ?? '').trim() || `exit ${r.exitCode}`}`)
    return r
  }
  const children = async (dir) => (await list(dir)).filter((n) => n !== '.git').map((n) => (dir ? `${dir}/${n}` : n))
  async function collect(entries) {
    if (!entries.length) return
    const r = await run(entries.map(literal))
    if (!r.isStdoutTruncated) {
      for (const p of split(r.stdout)) paths.add(p)
      return
    }
    if (entries.length > 1) {
      const half = Math.ceil(entries.length / 2)
      await collect(entries.slice(0, half))
      await collect(entries.slice(half))
      return
    }
    await collect(await children(entries[0]))
  }
  const whole = await run(SOURCE_SPECS)
  if (!whole.isStdoutTruncated) for (const p of split(whole.stdout)) paths.add(p)
  else await collect(await children(''))
  calls++
  const deleted = await git(['ls-files', '-z', '--deleted', '--', ...SOURCE_SPECS])
  if (deleted.exitCode === 0 && !deleted.isStdoutTruncated) for (const p of split(deleted.stdout)) paths.delete(p)
  const files = [...paths]
    .filter((p) => !p.startsWith(`${INDEX_DIR}/`))
    .map((path) => ({ path, language: languageOf(path) }))
    .filter((f) => f.language)
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  return { files, gitCalls: calls }
}
