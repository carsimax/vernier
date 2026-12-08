import { describe, expect, test } from 'claude-code/testing'
import {
  WriterRegistry, backstopReached, backstopThreshold, conflictMessage, declaredHighRiskItem,
  isParallelWriterBatch, normalizeSurfaceEntry, overlappingSurfaces, parseAllowedEditSurfaces,
  specDocuments, surfacesOverlap,
} from '../hooks/lib/admission.js'

describe('surface overlap', () => {
  test('entries normalize to repository-relative lowercase paths', () => {
    expect(normalizeSurfaceEntry('- `./Src//A.ts`')).toBe('src/a.ts')
    expect(normalizeSurfaceEntry('/etc/passwd')).toBe(undefined)
    expect(normalizeSurfaceEntry('~/x')).toBe(undefined)
    expect(normalizeSurfaceEntry('a/../b')).toBe(undefined)
    expect(normalizeSurfaceEntry('.')).toBe(undefined)
  })

  test('literal paths overlap when one is the other or covers it', () => {
    expect(surfacesOverlap('src/a.ts', 'src/a.ts')).toBe(true)
    expect(surfacesOverlap('src', 'src/a.ts')).toBe(true)
    expect(surfacesOverlap('src/a.ts', 'src/b.ts')).toBe(false)
    expect(surfacesOverlap('src/A.ts', 'src/a.ts')).toBe(true)
    expect(surfacesOverlap('lib/a.ts', 'src/a.ts')).toBe(false)
  })

  test('globs: single segment, braces and globstar', () => {
    expect(surfacesOverlap('src/*.ts', 'src/a.ts')).toBe(true)
    expect(surfacesOverlap('src/*.ts', 'src/a.js')).toBe(false)
    expect(surfacesOverlap('src/{a,b}.ts', 'src/c.ts')).toBe(false)
    expect(surfacesOverlap('src/{a,b}.ts', 'src/b.ts')).toBe(true)
    expect(surfacesOverlap('src/**', 'src/deep/x/y.ts')).toBe(true)
    expect(surfacesOverlap('src/**/*.ts', 'lib/a.ts')).toBe(false)
    expect(surfacesOverlap('src/a*.ts', 'src/b*.ts')).toBe(false)
    expect(surfacesOverlap('src/a*.ts', 'src/*b.ts')).toBe(true)
    expect(surfacesOverlap('src/?.ts', 'src/ab.ts')).toBe(false)
  })

  test('what cannot be reasoned about overlaps everything', () => {
    expect(surfacesOverlap('src/[ab].ts', 'lib/c.ts')).toBe(true)
    expect(surfacesOverlap('src/{a,{b}}.ts', 'lib/c.ts')).toBe(true)
    expect(surfacesOverlap('src\\a.ts', 'lib/c.ts')).toBe(true)
    expect(surfacesOverlap('/abs', 'lib/c.ts')).toBe(true)
  })

  test('an empty list claims the whole tree; pairs are listed', () => {
    expect(overlappingSurfaces([], ['lib/a.ts'])).toEqual([['.', 'lib/a.ts']])
    expect(overlappingSurfaces(['src/a.ts', 'docs'], ['src/*.ts', 'lib'])).toEqual([['src/a.ts', 'src/*.ts']])
  })
})

describe('allowed edit surfaces section', () => {
  const prompt = (body: string) => `Do T1.\n\n## Allowed edit surfaces\n${body}\n## Checks\nnpm test\n`

  test('entries run to the next heading, deduplicated and sorted', () => {
    expect(parseAllowedEditSurfaces(prompt('- `src/b.ts`\n- src/a.ts\n\n1. src/a.ts'))).toEqual({ paths: ['src/a.ts', 'src/b.ts'] })
    expect(parseAllowedEditSurfaces(prompt('- `docs/my file.md`'))).toEqual({ paths: ['docs/my file.md'] })
  })

  test('each bad entry is named with what to fix', () => {
    const problem = (body: string) => parseAllowedEditSurfaces(prompt(body)).problem
    expect(problem('- .')).toMatch(/whole repository/)
    expect(problem('- /abs/x.ts')).toMatch(/absolute/)
    expect(problem('- src/../x')).toMatch(/`\.\.`/)
    expect(problem('- **/*.ts')).toMatch(/starts with a glob/)
    expect(problem('- src/a.ts and src/b.ts')).toMatch(/has spaces/)
    expect(problem('- `src/a.ts` (the parser)')).toMatch(/outside the backticks/)
    expect(problem('-')).toMatch(/list marker/)
    expect(problem('')).toMatch(/is empty/)
    expect(problem('- ok.ts\n- /abs')).toMatch(/line 2/)
  })

  test('a missing heading says so, and names a near miss', () => {
    expect(parseAllowedEditSurfaces('Do it.').problem).toMatch(/No `## Allowed edit surfaces` heading/)
    expect(parseAllowedEditSurfaces('### Allowed edit surfaces:\n- a.ts').problem).toMatch(/is close/)
  })

  test('repeated sections must agree', () => {
    const two = '## Allowed edit surfaces\n- a.ts\n## Notes\nx\n## Allowed edit surfaces\n- b.ts\n'
    expect(parseAllowedEditSurfaces(two).problem).toMatch(/disagree/)
  })
})

describe('task and risk lines', () => {
  test('a Spec line names a feature document and a task', () => {
    expect(specDocuments('Spec: odd/tasks/login.md T2')).toEqual(['odd/tasks/login.md'])
    expect(specDocuments('- Spec: `odd/tasks/login.md`, T1, S3-S4')).toEqual(['odd/tasks/login.md'])
    expect(specDocuments('Spec: odd/tasks/login.md (read until "## Log"). Do T3.')).toEqual(['odd/tasks/login.md'])
  })

  test('a Spec line without a task, outside odd/tasks or mid-prose does not count', () => {
    expect(specDocuments('Spec: odd/tasks/login.md')).toEqual([])
    expect(specDocuments('Spec: docs/login.md T1')).toEqual([])
    expect(specDocuments('See Spec: odd/tasks/login.md T1')).toEqual([])
  })

  test('Risk: item N starts a line, a list item or a sentence', () => {
    expect(declaredHighRiskItem('Risk: item 3 (renames a flag)')).toBe(3)
    expect(declaredHighRiskItem('- Risk: item 2, item 3')).toBe(2)
    expect(declaredHighRiskItem('Base is abc123. Risk: item 1 (migration)')).toBe(1)
  })

  test('Risk: none, item 7, item 12 and mid-sentence mentions do not count', () => {
    expect(declaredHighRiskItem('Risk: none')).toBe(undefined)
    expect(declaredHighRiskItem('Risk: item 7')).toBe(undefined)
    expect(declaredHighRiskItem('Risk: item 12')).toBe(undefined)
    expect(declaredHighRiskItem('Never write Risk: item 3 here')).toBe(undefined)
    expect(declaredHighRiskItem('a; Risk: item 3')).toBe(undefined)
  })
})

describe('context backstop', () => {
  test('the smaller of 150k tokens and 15% of the window', () => {
    expect(backstopThreshold(200_000)).toBe(30_000)
    expect(backstopThreshold(1_000_000)).toBe(150_000)
    expect(backstopThreshold(undefined)).toBe(150_000)
  })

  test('unknown tokens never reach it', () => {
    expect(backstopReached({ tokens: 30_000, window: 200_000 })).toBe(true)
    expect(backstopReached({ tokens: 29_999, window: 200_000 })).toBe(false)
    expect(backstopReached({ window: 200_000 })).toBe(false)
    expect(backstopReached(undefined)).toBe(false)
  })
})

describe('parallel batch and registry', () => {
  const W = 'vernier:odd-writer'
  const writer = (path: string) => ({ name: 'Agent', input: { subagent_type: W, prompt: `## Allowed edit surfaces\n- ${path}\n` } })

  test('two or more disjoint writers alone in a message form a batch', () => {
    expect(isParallelWriterBatch([writer('src/a.ts'), writer('src/b.ts')], W)).toBe(true)
    expect(isParallelWriterBatch([writer('src/a.ts')], W)).toBe(false)
    expect(isParallelWriterBatch([writer('src'), writer('src/b.ts')], W)).toBe(false)
    expect(isParallelWriterBatch([writer('src/a.ts'), writer('src/b.ts'), { name: 'Read', input: {} }], W)).toBe(false)
    expect(isParallelWriterBatch([writer('src/a.ts'), { name: 'Agent', input: { subagent_type: W, prompt: 'no section' } }], W)).toBe(false)
  })

  test('claims conflict only in the same root, and release frees them', () => {
    const r = new WriterRegistry()
    r.claim('w1', '/repo', ['src/a.ts'])
    expect(r.conflicts('/repo', ['src'])).toEqual([{ id: 'w1', pairs: [['src', 'src/a.ts']] }])
    expect(r.conflicts('/other', ['src'])).toEqual([])
    expect(r.conflicts('/repo', ['src'], 'w1')).toEqual([])
    r.rekey('w1', 'agent-9')
    expect(r.conflicts('/repo', ['src'])[0].id).toBe('agent-9')
    expect(r.release('agent-9')).toBe(true)
    expect(r.size).toBe(0)
  })

  test('the conflict message names the writer and caps the pairs', () => {
    const pairs = Array.from({ length: 7 }, (_, i) => [`a${i}`, 'a*'])
    const msg = conflictMessage([{ id: 'agent-1', pairs }])
    expect(msg).toMatch(/writer agent-1/)
    expect(msg).toMatch(/and 2 more/)
  })
})
