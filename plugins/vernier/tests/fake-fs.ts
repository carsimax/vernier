// An in-memory $.fs: versions per file, compare-and-set on write, and a crash
// switch that throws before the n-th mutating call (write, rename or remove).
export function fakeFs() {
  const files = new Map<string, { data: string; version: number; mtimeMs: number }>()
  let versions = 0
  const fs: any = {
    files,
    clock: 1_000_000,
    crashAfter: Infinity,
    mutations: 0,
    mutate() {
      if (fs.mutations >= fs.crashAfter) throw new Error('crash')
      fs.mutations++
    },
    async read(path) {
      const f = files.get(path)
      if (!f) throw new Error(`ENOENT ${path}`)
      return f.data
    },
    async write(path, data, opts = {} as any) {
      const held = files.get(path)
      if (opts.ifVersion !== undefined && (held?.version ?? 0) !== opts.ifVersion) return { isSet: false, version: held?.version ?? 0 }
      fs.mutate()
      const version = ++versions
      files.set(path, { data, version, mtimeMs: fs.clock })
      return { isSet: true, version }
    },
    async rename(from, to) {
      const f = files.get(from)
      if (!f) throw new Error(`ENOENT ${from}`)
      fs.mutate()
      files.delete(from)
      files.set(to, { ...f, version: ++versions })
    },
    async remove(path) {
      fs.mutate()
      if (!files.delete(path)) throw new Error(`ENOENT ${path}`)
    },
    async stat(path) {
      const f = files.get(path)
      if (!f) throw new Error(`ENOENT ${path}`)
      return { kind: 'file', size: f.data.length, mtimeMs: f.mtimeMs, isLink: false, version: f.version }
    },
    async list(dir) {
      const out = []
      for (const [path, f] of files) {
        if (path.startsWith(dir + '/') && !path.slice(dir.length + 1).includes('/')) out.push({ name: path.slice(dir.length + 1), kind: 'file', size: f.data.length, mtimeMs: f.mtimeMs, isLink: false })
      }
      if (!out.length) throw new Error(`ENOENT ${dir}`)
      return out
    },
  }
  return fs
}
