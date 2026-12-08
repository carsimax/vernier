// Opens the memory of the session: the project resolved from the session's
// repository (its origin remote, else its root's name, else the directory's),
// the project and personal stores under the plugin data folder, and the clock.
// In a worktree, $.session.repo() names the main working tree, which keeps one
// project key for all worktrees; shared notes go to the session's own working
// tree, from git rev-parse --show-toplevel.
import { memoryFs } from './fs.js'
import { projectDirName, projectKey } from './project.js'
import { MemoryStore } from './store.js'
import { Memory } from './tools.js'

export async function openMemory($) {
  const data = (await $.process.hookEnv()).CLAUDE_PLUGIN_DATA
  if (!data) throw new Error('the plugin data folder is unknown (CLAUDE_PLUGIN_DATA is unset)')
  const repo = await $.session.repo()
  const cwd = await $.session.cwd()
  const found = projectKey({ remotes: repo?.remote ? { origin: repo.remote } : {}, toplevel: repo?.root, cwd })
  const top = await $.process.run(['git', 'rev-parse', '--show-toplevel'], { cwd, timeoutMs: 5_000 }).catch(() => undefined)
  const tree = top?.exitCode === 0 && top.stdout.trim() ? top.stdout.trim() : undefined
  const fs = memoryFs($)
  const now = () => $.clock.now()
  const random = async () => Math.random()
  const open = (dir, key) => new MemoryStore({ fs, dir, key, now, random })
  return new Memory({
    project: found && { ...found, root: tree ?? repo?.root ?? cwd },
    sessionId: await $.session.id(),
    stores: {
      project: found && open(`${data}/memory/projects/${projectDirName(found.key)}`, found.key),
      personal: open(`${data}/memory/personal`, 'personal'),
    },
    now,
    random,
    fs,
  })
}
