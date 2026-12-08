import { expect, test } from 'claude-code/testing'

test('about reports the name and version it reads from plugin.json', async ($, on) => {
  const reads: string[] = []
  on('fs.read', (_$, e) => {
    reads.push(String(e.path))
    return { value: JSON.stringify({ name: 'vernier', version: '9.9.9' }) }
  })
  const answer = await $.tool.call({ tool: 'mcp__vernier__about' })
  expect(JSON.parse(answer.result)).toEqual({ plugin: 'vernier', version: '9.9.9', mods: 'active' })
  expect(reads.length).toBe(1)
  expect(reads[0].endsWith('/.claude-plugin/plugin.json')).toBe(true)
})
