import { describe, expect, test } from 'claude-code/testing'
import {
  classify, escalate, ext, hotPathRiskSignals, isCommentOnlySourceLine, isDangerousSinkLine,
  isPassiveContentCandidateStat, isPassiveDocumentContent, isProcessSpawnLine, isTestRiskPath,
  parseEscalation, pathReasons, publicReasons, tierFromReasons,
} from '../hooks/lib/risk-rules.js'

const stat = (path, extra = {}) => ({ path, additions: 1, deletions: 0, binary: false, modeOnly: false, oldMode: '000000', newMode: '100644', ...extra })
const codes = (reasons) => reasons.map((r) => `${r.code}${r.signal ? ':' + r.signal : ''}`)

describe('path rules', () => {
  test('ext follows Go path.Ext', () => {
    expect(ext('a/b.test.ts')).toBe('.ts')
    expect(ext('Makefile')).toBe('')
    expect(ext('.env')).toBe('.env')
  })

  test('hot path tokens: auth, security, webhook, payments; not in tests', () => {
    expect(hotPathRiskSignals('src/auth/login.go')).toEqual(['auth'])
    expect(hotPathRiskSignals('api/webhook-handler.ts')).toEqual(['security'])
    expect(hotPathRiskSignals('billing/payments.py')).toEqual(['payments'])
    expect(hotPathRiskSignals('src/author.go')).toEqual([])
    expect(hotPathRiskSignals('src/auth/login_test.go')).toEqual([])
  })

  test('test paths by name or test-only directory', () => {
    expect(isTestRiskPath('a/b_test.go')).toBe(true)
    expect(isTestRiskPath('a/x.spec.ts')).toBe(true)
    expect(isTestRiskPath('a/test_x.py')).toBe(true)
    expect(isTestRiskPath('a/__tests__/x.js')).toBe(true)
    expect(isTestRiskPath('test/x.js')).toBe(false)
  })

  test('reasons from names and modes', () => {
    expect(codes(pathReasons([stat('scripts/deploy.sh')]))).toEqual(['shell_source:shell_process'])
    expect(codes(pathReasons([stat('.github/workflows/ci.yml')]))).toEqual(['shell_source:shell_process'])
    expect(codes(pathReasons([stat('src/service_token.go')]))).toEqual(['service_token:auth'])
    expect(codes(pathReasons([stat('docs/service_token.go')]))).toEqual(['executable_change'])
    expect(codes(pathReasons([stat('run.sh', { additions: 0, modeOnly: true, oldMode: '100644', newMode: '100755' })]))).toEqual(['executable_mode:permissions'])
  })

  test('fallback reasons: configuration, executable, empty, passive', () => {
    expect(codes(pathReasons([stat('package.json')]))).toEqual(['configuration_change'])
    expect(codes(pathReasons([stat('src/a.py')]))).toEqual(['executable_change'])
    expect(codes(pathReasons([stat('src/a.py', { additions: 0 })]))).toEqual(['empty_content'])
    expect(codes(pathReasons([stat('README.md')]))).toEqual(['non_executable_only'])
  })
})

describe('passive documents', () => {
  test('instruction-shaped markdown is never passive', () => {
    expect(isPassiveContentCandidateStat(stat('README.md'))).toBe(true)
    expect(isPassiveContentCandidateStat(stat('CLAUDE.md'))).toBe(false)
    expect(isPassiveContentCandidateStat(stat('prompts/system.md'))).toBe(false)
    expect(isPassiveContentCandidateStat(stat('notes/agent-rules.md'))).toBe(false)
    expect(isPassiveContentCandidateStat(stat('README.md', { newMode: '100755' }))).toBe(false)
  })

  test('content decides: shebang, NUL, undecodable bytes, MDX syntax, image signatures', () => {
    expect(isPassiveDocumentContent('a.md', '# Title\n')).toBe(true)
    expect(isPassiveDocumentContent('a.md', '#!/bin/sh\n')).toBe(false)
    expect(isPassiveDocumentContent('a.md', 'a\u0000b')).toBe(false)
    expect(isPassiveDocumentContent('a.md', 'bad � byte')).toBe(false)
    expect(isPassiveDocumentContent('a.mdx', '# Hi\n\nUse `<b>` inline.\n')).toBe(true)
    expect(isPassiveDocumentContent('a.mdx', 'import X from "x"\n')).toBe(false)
    expect(isPassiveDocumentContent('a.mdx', '<Widget />\n')).toBe(false)
    expect(isPassiveDocumentContent('a.png', '�PNG\r\n\u001a\nrest')).toBe(true)
    expect(isPassiveDocumentContent('a.png', 'not an image')).toBe(false)
  })
})

describe('added-line rules', () => {
  test('process spawn, but not member calls or comments', () => {
    expect(isProcessSpawnLine('a.py', 'subprocess.run(["ls"])')).toBe(true)
    expect(isProcessSpawnLine('a.go', 'cmd := exec.Command("ls")')).toBe(true)
    expect(isProcessSpawnLine('a.go', 'db.Exec(query)')).toBe(false)
    expect(isProcessSpawnLine('a.js', '/re/.exec(s)')).toBe(false)
    expect(isProcessSpawnLine('a.go', '// exec is not called')).toBe(false)
  })

  test('comment-only lines by language', () => {
    expect(isCommentOnlySourceLine('a.py', '  # note')).toBe(true)
    expect(isCommentOnlySourceLine('a.sql', '-- note')).toBe(true)
    expect(isCommentOnlySourceLine('a.ts', ' * doc line')).toBe(true)
    expect(isCommentOnlySourceLine('a.ts', '/* a */ x()')).toBe(false)
    expect(isCommentOnlySourceLine('a.md', '# heading')).toBe(false)
  })

  test('dangerous sinks per language', () => {
    expect(isDangerousSinkLine('a.go', 'tls.Config{InsecureSkipVerify: true}')).toBe(true)
    expect(isDangerousSinkLine('a.js', 'const y = eval(input)')).toBe(true)
    expect(isDangerousSinkLine('a.js', 'obj.eval(input)')).toBe(false)
    expect(isDangerousSinkLine('a.py', 'data = pickle.loads(blob)')).toBe(true)
    expect(isDangerousSinkLine('a.py', 'yaml.load(f, Loader=yaml.SafeLoader)')).toBe(false)
    expect(isDangerousSinkLine('a.py', 'yaml.load(f)')).toBe(true)
    expect(isDangerousSinkLine('a.ts', 'md5(userPassword)')).toBe(true)
    expect(isDangerousSinkLine('a_test.go', 'InsecureSkipVerify: true')).toBe(false)
    expect(isDangerousSinkLine('a.rb', 'const y = eval(input)')).toBe(true)
    expect(isDangerousSinkLine('a.go', 'const y = eval(input)')).toBe(false)
  })
})

describe('tier and escalation', () => {
  test('any signal is high; proven passive is low; else medium', () => {
    const none = new Set<string>()
    expect(classify([stat('src/auth/a.go')], pathReasons([stat('src/auth/a.go')]), none)).toBe('high')
    expect(classify([stat('README.md')], pathReasons([stat('README.md')]), none)).toBe('low')
    expect(classify([stat('README.md')], pathReasons([stat('README.md')], new Set(['README.md'])), new Set(['README.md']))).toBe('medium')
    expect(classify([stat('README.md'), stat('a.json')], pathReasons([stat('README.md'), stat('a.json')]), none)).toBe('medium')
  })

  test('the tier always matches what its reasons explain', () => {
    for (const s of [stat('src/auth/a.go'), stat('README.md'), stat('a.json'), stat('src/a.py')]) {
      const reasons = pathReasons([s])
      expect(tierFromReasons(reasons)).toBe(classify([s], reasons, new Set()))
    }
  })

  test('public reasons carry signal and mode as detail', () => {
    expect(publicReasons([{ code: 'executable_mode', signal: 'permissions', path: 'r.sh', oldMode: '100644', newMode: '100755' }])).toEqual([
      { code: 'executable_mode', path: 'r.sh', detail: 'signal: permissions; mode 100644 -> 100755' },
    ])
  })

  test('escalation needs both fields, an item 1-6, and only raises', () => {
    expect(parseEscalation(undefined, undefined)).toBe(null)
    expect(parseEscalation(2, '')?.error).toBe('escalate_item and escalate_reason must be given together.')
    expect(parseEscalation(7, 'x')?.error).toBe('escalate_item must be an integer from 1 to 6 naming a high-risk item.')
    const e = parseEscalation(3, 'renames the --out flag')
    expect(escalate('passive', [], e)).toEqual({ risk: 'high', reasons: [{ code: 'agent_escalation', detail: 'item 3 (contracts others consume): renames the --out flag' }] })
    expect(escalate('medium', [], null)).toEqual({ risk: 'medium', reasons: [] })
  })
})
