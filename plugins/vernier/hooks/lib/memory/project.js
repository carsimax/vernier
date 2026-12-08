// Project key for memory (docs/decisions/m2-storage.md § Project key).
// Pure: the caller runs git.

// `git@host:owner/repo.git`, `https://user:pw@Host/owner/repo.git`,
// `ssh://git@host:22/owner/repo` → `host/owner/repo`.
export function normalizeRemote(url) {
  let s = String(url ?? '').trim()
  if (!s) return undefined
  const scp = /^[^@/\s]+@([^:/\s]+):(?!\d+\/)(.+)$/.exec(s)
  if (scp) s = `${scp[1]}/${scp[2]}`
  else {
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    s = s.replace(/^[^@/]*@/, '')
    s = s.replace(/^([^/:]+):\d+(?=\/)/, '$1')
  }
  s = s.replace(/\.git\/?$/i, '').replace(/\/+$/, '')
  const slash = s.indexOf('/')
  if (slash < 0) return undefined
  return s.slice(0, slash).toLowerCase() + s.slice(slash)
}

const basename = (path) => String(path ?? '').replace(/[\\/]+$/, '').split(/[\\/]/).at(-1) || undefined

// `{ key, source }` from what git reported; source is git_remote or dir_basename.
export function projectKey({ remotes = {}, toplevel, cwd }) {
  const url = remotes.origin ?? Object.values(remotes)[0]
  const remote = normalizeRemote(url)
  if (remote) return { key: remote, source: 'git_remote' }
  const name = basename(toplevel) ?? basename(cwd)
  return name ? { key: name, source: 'dir_basename' } : undefined
}

// 32-bit FNV-1a over UTF-8, as 8 hex digits.
export function fnv1a(text) {
  let h = 0x811c9dc5
  for (const byte of new TextEncoder().encode(String(text))) {
    h ^= byte
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

// The directory name for a key: a readable slug plus its hash.
export function projectDirName(key) {
  const slug = String(key).toLowerCase().replace(/[^a-z0-9._-]+/g, '_').replace(/^[._]+/, '').slice(0, 80) || 'project'
  return `${slug}-${fnv1a(key)}`
}
