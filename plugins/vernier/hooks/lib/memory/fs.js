// The store's file system, over $.fs. The mods validator wants every $ call
// spelled at its call site ($.fs cannot be passed as a value), hence a wrapper
// per method.
export function memoryFs($) {
  return {
    read: (path) => $.fs.read(path),
    write: (path, data, options) => $.fs.write(path, data, options),
    rename: (from, to) => $.fs.rename(from, to),
    remove: (path) => $.fs.remove(path),
    stat: (path) => $.fs.stat(path),
    list: (path) => $.fs.list(path),
  }
}
