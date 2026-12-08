import { expect, test } from 'claude-code/testing'
import { withControlledEngineering } from '../hooks/lib/controlled.js'

const e = { prompt: 'Do T1.\n\n## Allowed edit surfaces\n- a.ts\n\n' }

test('the section is appended once, per role, only when enabled', () => {
  expect(withControlledEngineering(e, 'odd-writer', false)).toBe(e)
  expect(withControlledEngineering(e, 'odd-explorer', true)).toBe(e)
  const once = withControlledEngineering(e, 'odd-writer', true)
  expect(once.prompt.startsWith('Do T1.\n\n## Allowed edit surfaces\n- a.ts\n\n## Controlled Engineering')).toBe(true)
  expect(withControlledEngineering(once, 'odd-writer', true)).toBe(once)
})
