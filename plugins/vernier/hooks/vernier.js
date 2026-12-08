// Vernier hooks module. A tool's body runs at `tool.run`, after Claude Code's
// permission check, never at `tool.call` (docs/decisions/m0-runtime-limits.md).
import { installModelGuard } from './lib/model-guard.js'

async function about($) {
  const manifest = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`))
  return { result: JSON.stringify({ plugin: manifest.name, version: manifest.version, mods: 'active' }) }
}

export function register(on) {
  installModelGuard(on)

  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: 'about',
      description:
        "Report Vernier's version and whether its mod runtime is active in this session. " +
        'Call it when the user asks whether Vernier is installed or working.',
      inputSchema: { type: 'object', properties: {} },
    })
    return next(e)
  })

  on('tool.run', { tool: 'mcp__vernier__about' }, async ($) => about($))
    .catch(() => ({ deny: 'Vernier could not read its own manifest.' }))
}
