// Model policy per Vernier agent (docs/decisions/agent-models.md, section 5).
// Single source: scripts/lint-frontmatter.sh checks each agent file's `model:`
// against `model` here, one entry per line in this exact shape.
export const AGENT_MODELS = {
  'odd-explorer': { model: 'haiku', escalate: ['sonnet'] },
  'odd-writer': { model: 'sonnet', escalate: ['opus'] },
  'odd-verifier': { model: 'opus', escalate: [] },
}

const FAMILIES = ['haiku', 'sonnet', 'opus', 'fable']

// The model family an alias or full ID names, or null.
export function family(model) {
  if (typeof model !== 'string') return null
  return FAMILIES.find((f) => model.toLowerCase().includes(f)) ?? null
}

// The Vernier agent name in a subagent type such as `vernier:odd-writer`, or
// null for any other agent.
export function vernierAgent(subagentType, plugin = 'vernier') {
  if (typeof subagentType !== 'string') return null
  const prefix = plugin + ':'
  if (!subagentType.startsWith(prefix)) return null
  const name = subagentType.slice(prefix.length)
  return Object.hasOwn(AGENT_MODELS, name) ? name : null
}

// Whether `requested` (the Agent tool's `model`, possibly undefined) is
// allowed for `agent`: its default or one of its escalations.
export function checkModel(agent, requested) {
  const policy = AGENT_MODELS[agent]
  if (requested === undefined || requested === null || requested === '') return { ok: true }
  const allowed = [policy.model, ...policy.escalate]
  if (allowed.includes(family(requested))) return { ok: true }
  return {
    ok: false,
    deny: `vernier:${agent} allows models: ${allowed.join(', ')}. Relaunch it without \`model\`.`,
  }
}

const THIRD_PARTY = ['CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY']

const isOn = (value) => value !== undefined && value !== '' && value !== '0' && value.toLowerCase() !== 'false'

// Whether the `haiku` alias resolves to Haiku 4.5 here (no effort support, a
// smaller window). `env` maps a variable name to its value or undefined.
// A pin decides; otherwise every third-party provider maps `haiku` to 4.5.
export function haikuIsLegacy(env) {
  const pin = env.ANTHROPIC_DEFAULT_HAIKU_MODEL
  if (pin) return /haiku-4/.test(pin)
  return THIRD_PARTY.some((name) => isOn(env[name]))
}

// One audit record, kept in a ring of at most `max` entries.
export function appendAudit(log, entry, max = 100) {
  const next = Array.isArray(log) ? [...log, entry] : [entry]
  return next.length > max ? next.slice(next.length - max) : next
}
