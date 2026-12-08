// Vernier hooks module. A tool's body runs at `tool.run`, after Claude Code's
// permission check, never at `tool.call` (docs/decisions/m0-runtime-limits.md).
import { installAdmission } from './lib/admission-guard.js'
import { installGuard } from './lib/guard-hook.js'
import { openMemory } from './lib/memory/open.js'
import { MEMORY_TOOLS, runMemoryTool } from './lib/memory/tools.js'
import { installModelGuard } from './lib/model-guard.js'
import { installNotices } from './lib/notices-guard.js'
import { ODD_PHASES, phaseStatus } from './lib/notices.js'
import { statusReport } from './lib/odd-status.js'
import { parseEscalation } from './lib/risk-rules.js'
import { assessRisk } from './lib/risk-snapshot.js'

async function about($) {
  const manifest = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`))
  return { result: JSON.stringify({ plugin: manifest.name, version: manifest.version, mods: 'active' }) }
}

// Every odd/tasks/*.md under the session's directory; none when it is missing.
export async function featureDocuments($) {
  const dir = `${await $.session.cwd()}/odd/tasks`
  let entries
  try {
    entries = await $.fs.list(dir)
  } catch {
    return []
  }
  const files = entries.filter((f) => f.kind === 'file' && f.name.endsWith('.md'))
  return Promise.all(files.map(async (f) => ({ path: `odd/tasks/${f.name}`, text: await $.fs.read(`${dir}/${f.name}`) })))
}

export function register(on, options = {}) {
  installAdmission(on, options)
  installModelGuard(on)
  installNotices(on)
  installGuard(on, options)

  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: 'about',
      description:
        "Report Vernier's version and whether its mod runtime is active in this session. " +
        'Call it when the user asks whether Vernier is installed or working.',
      inputSchema: { type: 'object', properties: {} },
    })
    await $.tool.register({
      name: 'risk_assess',
      description:
        "Classify the risk of the current change: the working tree (tracked edits and new files that are not ignored) " +
        "compared with a base commit (default HEAD). Returns JSON with `risk` (passive, medium, high, or none when " +
        'nothing changed), `reasons` (code, path, detail), `changed_paths` and `changed_lines`. ' +
        'High means a path or added line touches auth, security, payments, shell or process execution, permissions or a ' +
        'known dangerous call; passive means every changed file is plain documentation proven by its content. ' +
        'Call it before writing the Risk line of a code change, and pass base to assess commits already made ' +
        '(for example the branch point). To raise the result to high for a high-risk item the rules cannot see, ' +
        'pass escalate_item (1-6, as in the ODD high-risk list) with escalate_reason; this never lowers a tier. ' +
        'Read-only: it does not stage, commit or change any file.',
      inputSchema: {
        type: 'object',
        properties: {
          base: { type: 'string', description: 'Commit to compare against, such as HEAD~3 or main. Default HEAD.' },
          escalate_item: { type: 'integer', minimum: 1, maximum: 6, description: 'High-risk item that applies (1 data, 2 security, 3 contracts, 4 concurrency, 5 delivery, 6 untested).' },
          escalate_reason: { type: 'string', description: 'One line on why the item applies. Required with escalate_item.' },
        },
      },
    })
    await $.tool.register({
      name: 'odd_phase',
      description:
        'Show the current ODD phase to the user in the status line under the prompt. Call it when the phase changes: ' +
        'authorizing, exploring, researching, deciding, planning, implementing, checking, closing; or clear. ' +
        'It changes nothing else and is cleared when the turn ends.',
      inputSchema: {
        type: 'object',
        properties: { phase: { type: 'string', enum: [...ODD_PHASES, 'clear'] } },
        required: ['phase'],
      },
    })
    await $.tool.register({
      name: 'odd_status',
      description:
        'List the ODD feature documents in odd/tasks/ with their branch, objective, task counts by state, the open ' +
        'tasks and the next one to take; open documents first. Call it for /vernier:status and /vernier:resume, and ' +
        'before resuming tracked work. Read-only.',
      inputSchema: { type: 'object', properties: {} },
    })
    for (const tool of MEMORY_TOOLS) await $.tool.register(tool)
    return next(e)
  })

  for (const { name } of MEMORY_TOOLS) {
    on('tool.run', { tool: `mcp__vernier__${name}` }, async ($, e) => runMemoryTool(await openMemory($), name, e))
      .catch(($, e, next) => ({ deny: `${name} failed: ${String(next.error?.message ?? 'unknown error').replace(/^(\w*Error: )+/, '')}` }))
  }

  on('tool.run', { tool: 'mcp__vernier__odd_status' }, async ($) => ({ result: statusReport(await featureDocuments($)) }))
    .catch(() => ({ deny: 'odd_status could not read odd/tasks/.' }))

  on('tool.run', { tool: 'mcp__vernier__odd_phase' }, async ($, e) => {
    if (e.phase === 'clear') {
      $.ui.status(undefined)
      return { result: 'cleared' }
    }
    const status = phaseStatus(e.phase)
    if (!status) return { deny: `Unknown phase "${e.phase}". Use one of: ${ODD_PHASES.join(', ')}, clear.` }
    $.ui.status(status)
    return { result: `phase: ${e.phase}` }
  })

  on('tool.run', { tool: 'mcp__vernier__risk_assess' }, async ($, e) => {
    const escalation = parseEscalation(e.escalate_item, e.escalate_reason)
    if (escalation?.error) return { deny: escalation.error }
    const git = (args, init = {}) => $.process.run(['git', ...args], { timeoutMs: 120_000, env: init.env, stdin: init.stdin })
    const result = await assessRisk(git, { base: e.base || 'HEAD', escalation })
    if (result.error) return { deny: result.error }
    return { result: JSON.stringify(result, null, 2) }
  }).catch(($, e, next) => ({ deny: 'risk_assess failed: ' + (next.error?.message ?? 'unknown error') }))

  on('tool.run', { tool: 'mcp__vernier__about' }, async ($) => about($))
    .catch(() => ({ deny: 'Vernier could not read its own manifest.' }))
}
