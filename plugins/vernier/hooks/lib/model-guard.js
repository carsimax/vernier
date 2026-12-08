// Model guard for Vernier's agents (roadmap 1.7b; docs/decisions/agent-models.md).
// - agent.spawn: refuse a model outside the agent's allowed set; move
//   odd-explorer off a legacy Haiku 4.5; record the model that ran.
// - tool.call on Agent: drop an `effort` argument, so the pinned medium applies.
import { AGENT_MODELS, appendAudit, checkModel, family, haikuIsLegacy, vernierAgent } from './models.js'

const AUDIT_KEY = 'agent-models'
let warnedLegacySonnet = false

// Each name is spelled at its call, so `claude plugin validate` lists what the mod reads.
async function readEnv($) {
  return {
    ANTHROPIC_DEFAULT_HAIKU_MODEL: await $.env.get('ANTHROPIC_DEFAULT_HAIKU_MODEL'),
    CLAUDE_CODE_USE_BEDROCK: await $.env.get('CLAUDE_CODE_USE_BEDROCK'),
    CLAUDE_CODE_USE_VERTEX: await $.env.get('CLAUDE_CODE_USE_VERTEX'),
    CLAUDE_CODE_USE_FOUNDRY: await $.env.get('CLAUDE_CODE_USE_FOUNDRY'),
  }
}

export function installModelGuard(on) {
  on('agent.spawn', async ($, e, next) => {
    const agent = vernierAgent(e.subagentType, $.plugin.name)
    if (!agent) return next(e)

    const verdict = checkModel(agent, e.model)
    if (!verdict.ok) return { deny: verdict.deny }

    let applied = e.model
    if (agent === 'odd-explorer' && (applied === undefined || family(applied) === 'haiku')) {
      if (haikuIsLegacy(await readEnv($))) {
        applied = 'sonnet'
        $.ui.log('vernier: odd-explorer moved to sonnet, because haiku resolves to Haiku 4.5 here')
      }
    }

    const result = await next(applied === e.model ? e : { ...e, model: applied })
    if (result.deny) return result

    const resolved = result.model
    if (/sonnet-4-5/.test(resolved) && !warnedLegacySonnet) {
      warnedLegacySonnet = true
      $.ui.toast('Vernier: sonnet resolves to Sonnet 4.5. Set ANTHROPIC_DEFAULT_SONNET_MODEL to a current Sonnet.')
    }
    const expected = family(applied) ?? AGENT_MODELS[agent].model
    if (family(resolved) && family(resolved) !== expected) {
      $.ui.log(`vernier: ${agent} asked for ${expected} and runs on ${resolved}`)
    }

    const log = await $.store.get(AUDIT_KEY)
    await $.store.set(
      AUDIT_KEY,
      appendAudit(log, {
        agent,
        requested: e.model ?? null,
        applied: applied ?? null,
        resolved: resolved ?? null,
        parentModel: e.parentModel ?? null,
        at: await $.clock.now(),
      }),
    )
    return result
  }).catch(($, e, next) =>
    next.called ? next(e) : { deny: 'Vernier could not check the model for this launch. Relaunch it without `model`.' },
  )

  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    if (!vernierAgent(e.subagent_type, $.plugin.name) || !('effort' in e)) return next(e)
    const { effort, ...rest } = e
    $.ui.log(`vernier: dropped effort "${effort}" from a ${e.subagent_type} launch; it runs at medium`)
    return next(rest)
  })
}
