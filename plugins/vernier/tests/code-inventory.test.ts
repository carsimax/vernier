import { describe, expect, test } from 'claude-code/testing'
import { EXCLUDE_LINE, INDEX_DIR, LANGUAGES, SOURCE_SPECS, ensureExcluded, inventory, languageOf, locate } from '../hooks/lib/code/inventory.js'
import { fakeFs } from './fake-fs.ts'

// A working tree as git sees it: tracked files (some deleted from disk),
// untracked files, ignored files. ls-files answers the pathspecs the
// inventory uses, and cuts its output at `limit` bytes as $.process.run does.
function fakeGit({ tracked = [], untracked = [], ignored = [], deleted = [], limit = 4 * 1024 * 1024, top = '/w/app', common = '/w/app/.git' } = {}) {
  const calls = []
  const onDisk = [...tracked.filter((p) => !deleted.includes(p)), ...untracked, ...ignored]
  const matches = (path, spec) => {
    const glob = /^:\(glob,icase\)\*\*\/\*\.(\w+)$/.exec(spec)
    if (glob) return path.toLowerCase().endsWith(`.${glob[1]}`)
    const lit = /^:\(literal\)(.+)$/.exec(spec)
    if (lit) return path === lit[1] || path.startsWith(`${lit[1]}/`)
    throw new Error(`unexpected pathspec ${spec}`)
  }
  const out = (paths) => {
    const text = paths.map((p) => p + '\0').join('')
    const bytes = new TextEncoder().encode(text)
    return bytes.length > limit
      ? { exitCode: 0, stdout: new TextDecoder().decode(bytes.slice(0, limit)), isStdoutTruncated: true }
      : { exitCode: 0, stdout: text, isStdoutTruncated: false }
  }
  const git = async (args) => {
    calls.push(args)
    if (args[0] === 'rev-parse') {
      if (!top) return { exitCode: 128, stdout: '', stderr: 'fatal: not a git repository' }
      return { exitCode: 0, stdout: (args.includes('--show-toplevel') ? top : common) + '\n' }
    }
    const specs = args.slice(args.indexOf('--') + 1)
    const pick = (list) => list.filter((p) => specs.some((s) => matches(p, s)))
    if (args.includes('--deleted')) return out(pick(deleted))
    return out(pick([...new Set([...(args.includes('--cached') ? tracked : []), ...(args.includes('--others') ? untracked : [])])]))
  }
  // The entries of a root-relative directory, as $.fs.list would show them.
  const list = async (dir) => {
    const prefix = dir ? `${dir}/` : ''
    const names = new Set(onDisk.filter((p) => p.startsWith(prefix)).map((p) => p.slice(prefix.length).split('/')[0]))
    if (!dir) names.add('.git')
    return [...names]
  }
  return { git, list, calls }
}

describe('languages', () => {
  test('by extension, case-insensitive', () => {
    expect(languageOf('src/a.ts')).toBe('typescript')
    expect(languageOf('src/A.TSX')).toBe('typescript')
    expect(languageOf('lib/x.mjs')).toBe('javascript')
    expect(languageOf('cmd/main.go')).toBe('go')
    expect(languageOf('app/models.pyi')).toBe('python')
    expect(languageOf('src/lib.rs')).toBe('rust')
    expect(languageOf('A.java')).toBe('java')
    expect(languageOf('B.cs')).toBe('csharp')
    expect(languageOf('index.php')).toBe('php')
    expect(languageOf('Rakefile.rb')).toBe('ruby')
  })
  test('no extension, a leading dot only, or an unknown one', () => {
    expect(languageOf('Makefile')).toBeUndefined()
    expect(languageOf('src/.ts')).toBeUndefined()
    expect(languageOf('a.go/README')).toBeUndefined()
    expect(languageOf('README.md')).toBeUndefined()
    expect(languageOf('x.')).toBeUndefined()
  })
  test('one pathspec per extension', () => {
    expect(SOURCE_SPECS.length).toBe(Object.keys(LANGUAGES).length)
  })
})

describe('inventory', () => {
  const repo = {
    tracked: ['src/b.ts', 'src/a.ts', 'cmd/main.go', 'README.md', 'gone.py', 'docs/x.json'],
    untracked: ['new.rb'],
    ignored: ['node_modules/m/index.js'],
    deleted: ['gone.py'],
  }

  test('tracked and untracked source files, minus deleted ones, sorted, in two git calls', async () => {
    const { git, list } = fakeGit(repo)
    const { files, gitCalls } = await inventory(git, list)
    expect(files).toEqual([
      { path: 'cmd/main.go', language: 'go' },
      { path: 'new.rb', language: 'ruby' },
      { path: 'src/a.ts', language: 'typescript' },
      { path: 'src/b.ts', language: 'typescript' },
    ])
    expect(gitCalls).toBe(2)
  })

  test('output over the limit is listed in parts with the same result', async () => {
    const tracked = []
    for (let d = 0; d < 40; d++) for (let f = 0; f < 25; f++) tracked.push(`src/pkg_${d}/file_${f}.ts`)
    tracked.push('weird[dir]*/x.go', 'root.py', 'notes/readme.md')
    const whole = await inventory(fakeGit({ tracked }).git, fakeGit({ tracked }).list)
    const small = fakeGit({ tracked, limit: 2000 })
    const parts = await inventory(small.git, small.list)
    expect(parts.files).toEqual(whole.files)
    expect(parts.files.length).toBe(1002)
    expect(parts.gitCalls).toBeGreaterThan(2)
    // Halving keeps the number of calls near output/limit, not one per directory.
    expect(parts.gitCalls).toBeLessThan(80)
    // Parts use literal paths, never one glob per directory.
    const splitCalls = small.calls.slice(1).filter((a) => a[0] === 'ls-files' && !a.includes('--deleted'))
    for (const a of splitCalls) for (const s of a.slice(a.indexOf('--') + 1)) expect(s.startsWith(':(literal)')).toBe(true)
    expect(splitCalls.some((a) => a.includes(':(literal).git'))).toBe(false)
  })

  test('a single directory too big for one call is opened', async () => {
    const tracked = Array.from({ length: 300 }, (_, i) => `only/deep/f${i}.go`)
    const small = fakeGit({ tracked, limit: 1500 })
    const { files } = await inventory(small.git, small.list)
    expect(files.length).toBe(300)
  })

  test('a git failure is an error, not an empty inventory', async () => {
    const git = async () => ({ exitCode: 128, stdout: '', stderr: 'fatal: bad index file' })
    await expect(inventory(git, async () => [])).rejects.toThrow('bad index file')
  })

  test('files under the index folder are never inventoried', async () => {
    const { git, list } = fakeGit({ tracked: [`${INDEX_DIR}/x.ts`, 'a.ts'] })
    expect((await inventory(git, list)).files.map((f) => f.path)).toEqual(['a.ts'])
  })
})

describe('location', () => {
  test('outside git there is no index', async () => {
    expect(await locate(fakeGit({ top: '' }).git)).toBeUndefined()
  })
  test('a worktree gets its own index; the exclude file is the common one', async () => {
    const where = await locate(fakeGit({ top: '/w/app-feature', common: '/w/app/.git' }).git)
    expect(where).toEqual({ root: '/w/app-feature', common: '/w/app/.git', index: `/w/app-feature/${INDEX_DIR}` })
  })
})

describe('exclude', () => {
  test('creates info/exclude when missing, then leaves it alone', async () => {
    const fs = fakeFs()
    expect(await ensureExcluded(fs, '/w/app/.git')).toBe(true)
    const text = fs.files.get('/w/app/.git/info/exclude').data
    expect(text.split('\n')).toContain(EXCLUDE_LINE)
    expect(await ensureExcluded(fs, '/w/app/.git')).toBe(false)
    expect(fs.files.get('/w/app/.git/info/exclude').data).toBe(text)
  })
  test('appends after existing lines, adding a missing final newline', async () => {
    const fs = fakeFs()
    await fs.write('/g/info/exclude', '# git ls-files --others --exclude-from=.git/info/exclude\n*.log')
    await ensureExcluded(fs, '/g')
    const lines = fs.files.get('/g/info/exclude').data.split('\n')
    expect(lines[1]).toBe('*.log')
    expect(lines).toContain(EXCLUDE_LINE)
    expect(fs.files.get('/g/info/exclude').data.endsWith('\n')).toBe(true)
  })
  test('a line the user wrote, with or without the final slash, counts', async () => {
    for (const line of ['/.vernier/index/', '  /.vernier/index  ']) {
      const fs = fakeFs()
      await fs.write('/g/info/exclude', `${line}\n`)
      expect(await ensureExcluded(fs, '/g')).toBe(false)
    }
  })
})
