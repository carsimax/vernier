import { describe, expect, test } from 'claude-code/testing'
import {
  authoredLines, backstopCrossing, commitDirectory, commitSliceReport, commitPlan,
  conflictMarkerRefusal, filesAddingConflictMarkers, isGitCommitCommand, isLookup, isLookupCommand,
  isChange, newPromptState, phaseStatus, recordLookup, settleReminder, utf8Length,
} from '../hooks/lib/notices.js'

describe('exploration budget', () => {
  test('lookups: read tools and read-only shell commands', () => {
    expect(isLookup('Read', {})).toBe(true)
    expect(isLookup('Grep', {})).toBe(true)
    expect(isLookup('Edit', {})).toBe(false)
    expect(isLookupCommand('cd src && rg foo | head -20')).toBe(true)
    expect(isLookupCommand('git log --oneline -5')).toBe(true)
    expect(isLookupCommand('sed -n 1,20p a.ts')).toBe(true)
    expect(isLookupCommand('npm test')).toBe(false)
    expect(isLookupCommand('ls && rm -rf x')).toBe(false)
    expect(isLookupCommand('cd src')).toBe(false)
  })

  test('the notice fires once, past 3 lookups', () => {
    const s = newPromptState()
    expect([1, 2, 3].map(() => recordLookup(s, 'x'))).toEqual([undefined, undefined, undefined])
    expect(recordLookup(s, 'x')).toMatch(/^Vernier exploration budget: 4 lookups and 4 bytes/)
    expect(recordLookup(s, 'x')).toBe(undefined)
  })

  test('or past 40 KB of output', () => {
    const s = newPromptState()
    expect(recordLookup(s, 'a'.repeat(40_000))).toBe(undefined)
    expect(recordLookup(s, 'é')).toMatch(/40,002 bytes/)
    expect(utf8Length('aé€😀')).toBe(10)
  })
})

describe('context backstop', () => {
  test('one notice per crossing; falling below re-arms it', () => {
    const w = 200_000
    let r = backstopCrossing(true, { tokens: 10_000, window: w })
    expect(r).toEqual({ armed: true, notice: undefined })
    r = backstopCrossing(r.armed, { tokens: 31_000, window: w })
    expect(r.notice).toMatch(/31,000 tokens \(16% of the window\), at or past the 30,000-token backstop/)
    r = backstopCrossing(r.armed, { tokens: 40_000, window: w })
    expect(r.notice).toBe(undefined)
    r = backstopCrossing(r.armed, { tokens: 5_000, window: w })
    expect(r.armed).toBe(true)
    expect(backstopCrossing(r.armed, { tokens: 35_000, window: w }).notice).toMatch(/backstop/)
  })

  test('unknown tokens change nothing', () => {
    expect(backstopCrossing(false, { window: 200_000 })).toEqual({ armed: false, notice: undefined })
  })
})

describe('git commit', () => {
  test('a commit starts a segment; a mention does not', () => {
    expect(isGitCommitCommand('git commit -m "x"')).toBe(true)
    expect(isGitCommitCommand('git add . && git -C sub commit -m x')).toBe(true)
    expect(isGitCommitCommand('GIT_AUTHOR_NAME=a git commit')).toBe(true)
    expect(isGitCommitCommand('echo "git commit"')).toBe(false)
    expect(isGitCommitCommand('git commit-tree abc')).toBe(false)
  })

  test('directory: cd segments, then git -C', () => {
    expect(commitDirectory('git commit -m x', '/r')).toBe('/r')
    expect(commitDirectory('cd sub && git commit -m x', '/r')).toBe('/r/sub')
    expect(commitDirectory('cd /abs; git -C inner commit', '/r')).toBe('/abs/inner')
  })

  test('what the commit records beyond the index', () => {
    expect(commitPlan('git commit -m "a message"')).toEqual({ whole: false, paths: [] })
    expect(commitPlan('git commit -am "x"')).toEqual({ whole: true, paths: [] })
    expect(commitPlan('git commit --all -m x')).toEqual({ whole: true, paths: [] })
    expect(commitPlan('git commit --amend --no-edit')).toEqual({ whole: false, paths: [] })
    expect(commitPlan('git add src/a.ts "b c.ts" && git commit -m x')).toEqual({ whole: false, paths: ['src/a.ts', 'b c.ts'] })
    expect(commitPlan('git add -A && git commit -m x')).toEqual({ whole: true, paths: [] })
    expect(commitPlan('cd sub && git -C . add . && git commit -m x')).toEqual({ whole: true, paths: [] })
  })

  test('an index change it cannot predict skips the check', () => {
    expect(commitPlan('git restore --staged a.ts && git commit -m x')).toBe(undefined)
    expect(commitPlan('git stash && git commit -m x')).toBe(undefined)
  })

  test('authored lines skip lock files and binaries, follow renames', () => {
    const numstat = ['3\t1\tsrc/a.ts', '100\t0\tpackage-lock.json', '-\t-\timg.png', '2\t2\t', 'old.ts', 'new.ts', ''].join('\0')
    expect(authoredLines(numstat)).toBe(8)
  })

  test('slice report on a feature branch', async () => {
    const answers = {
      'symbolic-ref -q --short HEAD': 'feat/x',
      'symbolic-ref -q --short refs/remotes/origin/HEAD': 'origin/main',
      'merge-base HEAD origin/main': 'abc',
      'rev-list --count abc..HEAD': '2',
      'diff --numstat -z -M abc HEAD': '450\t0\tsrc/a.ts\0',
    }
    const git = async (args: string[]) => answers[args.join(' ')]
    expect(await commitSliceReport(git)).toBe(
      'Vernier commit slice: 450 authored lines in 2 commits on feat/x since origin/main (lock files excluded). Past the ~400-line slice: record the slice boundary in the feature document and choose how to deliver when publishing.',
    )
  })

  test('no slice report on the default branch or without git', async () => {
    const onMain = async (args: string[]) => (args[3] === 'HEAD' ? 'main' : args.includes('refs/heads/main') ? 'sha' : undefined)
    expect(await commitSliceReport(onMain)).toBe(undefined)
    expect(await commitSliceReport(async () => undefined)).toBe(undefined)
  })

  test('conflict markers: only a full set of added markers counts', () => {
    const diff = [
      'diff --git a/a.ts b/a.ts', '+++ b/a.ts', '+<<<<<<< HEAD', '+x', '+=======', '+y', '+>>>>>>> topic',
      'diff --git a/b.md b/b.md', '+++ b/b.md', '+=======', '+just a rule',
      'diff --git a/c.ts b/c.ts', '+++ b/c.ts', '-<<<<<<< HEAD', '-=======', '->>>>>>> t',
    ].join('\n')
    expect(filesAddingConflictMarkers(diff)).toEqual(['a.ts'])
    expect(conflictMarkerRefusal(['a.ts'])).toMatch(/^Commit refused by Vernier: it would add unresolved conflict markers .* to `a.ts`\./)
  })
})

describe('settle reminder', () => {
  test('a declared risk with no verifier attempt is reminded once', () => {
    const s = { ...newPromptState(), changed: true }
    expect(settleReminder(s, 'Done.\nRisk: item 2 (token check)')).toMatch(/declares `Risk: item 2`/)
    expect(settleReminder(s, 'Done.\nRisk: item 2 (token check)')).toBe(undefined)
  })

  test('no reminder after a verifier attempt or for Risk: none', () => {
    const tried = { ...newPromptState(), changed: true, verifierAttempted: true }
    expect(settleReminder(tried, 'Risk: item 1 (migration)')).toBe(undefined)
    expect(settleReminder({ ...newPromptState(), changed: true }, 'Risk: none')).toBe(undefined)
  })

  test('no reminder when the prompt changed nothing: a Risk line on a proposal', () => {
    expect(settleReminder(newPromptState(), 'I propose 002_users.sql.\nRisk: item 1 (migration)')).toBe(undefined)
  })

  test('what counts as a change', () => {
    expect(isChange('Edit', { file_path: 'a' })).toBe(true)
    expect(isChange('Write', { file_path: 'a' })).toBe(true)
    expect(isChange('NotebookEdit', {})).toBe(true)
    expect(isChange('Bash', { command: 'npm install' })).toBe(true)
    expect(isChange('Bash', { command: 'npm test' })).toBe(false)
    expect(isChange('Bash', { command: 'cd app && node --test && git rev-list --count main..HEAD' })).toBe(false)
    expect(isChange('Bash', { command: 'npm test && git commit -am x' })).toBe(true)
    expect(isChange('Bash', { command: 'npm testing' })).toBe(true)
    expect(isChange('Bash', { command: 'git status && cat a' })).toBe(false)
    expect(isChange('Agent', { subagent_type: 'vernier:odd-writer' })).toBe(true)
    expect(isChange('Agent', { subagent_type: 'vernier:odd-explorer' })).toBe(false)
    expect(isChange('Read', { file_path: 'a' })).toBe(false)
  })
})

test('phase status only for known phases', () => {
  expect(phaseStatus('implementing')).toBe('ODD · implementing…')
  expect(phaseStatus('coding')).toBe(undefined)
})
