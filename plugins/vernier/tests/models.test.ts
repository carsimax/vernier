import { describe, expect, test } from 'claude-code/testing'
import { AGENT_MODELS, appendAudit, checkModel, family, haikuIsLegacy, vernierAgent } from '../hooks/lib/models.js'

describe('model policy', () => {
  test('family reads aliases and full IDs', () => {
    expect(family('haiku')).toBe('haiku')
    expect(family('claude-opus-5-5')).toBe('opus')
    expect(family('us.anthropic.claude-sonnet-4-5-v1')).toBe('sonnet')
    expect(family('inherit')).toBe(null)
    expect(family(undefined)).toBe(null)
  })

  test('vernierAgent names only Vernier agents with a policy', () => {
    expect(vernierAgent('vernier:odd-writer')).toBe('odd-writer')
    expect(vernierAgent('general-purpose')).toBe(null)
    expect(vernierAgent('other:odd-writer')).toBe(null)
    expect(vernierAgent('vernier:unknown')).toBe(null)
  })

  test('checkModel allows no model, the default and the escalation', () => {
    expect(checkModel('odd-writer', undefined).ok).toBe(true)
    expect(checkModel('odd-writer', 'sonnet').ok).toBe(true)
    expect(checkModel('odd-writer', 'opus').ok).toBe(true)
    expect(checkModel('odd-explorer', 'sonnet').ok).toBe(true)
  })

  test('checkModel refuses downgrades, fable and models outside the set', () => {
    const down = checkModel('odd-writer', 'haiku')
    expect(down.ok).toBe(false)
    expect(down.deny).toBe('vernier:odd-writer allows models: sonnet, opus. Relaunch it without `model`.')
    expect(checkModel('odd-verifier', 'sonnet').ok).toBe(false)
    expect(checkModel('odd-explorer', 'opus').ok).toBe(false)
    expect(checkModel('odd-writer', 'fable').ok).toBe(false)
  })

  test('every agent has a default alias and escalations above it', () => {
    for (const [name, policy] of Object.entries(AGENT_MODELS)) {
      expect(['haiku', 'sonnet', 'opus'].includes(policy.model)).toBe(true)
      expect(policy.escalate.includes(policy.model)).toBe(false)
      expect(name.startsWith('odd-')).toBe(true)
    }
  })

  test('haikuIsLegacy: a pin decides, then third-party providers', () => {
    expect(haikuIsLegacy({})).toBe(false)
    expect(haikuIsLegacy({ CLAUDE_CODE_USE_BEDROCK: '1' })).toBe(true)
    expect(haikuIsLegacy({ CLAUDE_CODE_USE_VERTEX: 'true' })).toBe(true)
    expect(haikuIsLegacy({ CLAUDE_CODE_USE_FOUNDRY: '0' })).toBe(false)
    expect(haikuIsLegacy({ CLAUDE_CODE_USE_BEDROCK: '1', ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-5-5' })).toBe(false)
    expect(haikuIsLegacy({ ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-4-5-20251001' })).toBe(true)
  })

  test('appendAudit keeps the newest entries within the cap', () => {
    let log: unknown = undefined
    for (let i = 0; i < 5; i++) log = appendAudit(log, { i }, 3)
    expect(log).toEqual([{ i: 2 }, { i: 3 }, { i: 4 }])
  })
})
