import { describe, expect, test } from 'claude-code/testing'
import { destructiveReason, guardVerdict, sensitiveInCommand, sensitivePath, tokenize } from '../hooks/lib/guard.js'

const DENIED = [
  'rm -rf /',
  'rm -rf ~',
  'rm -rf ~/',
  'rm -rf $HOME',
  'rm -fr .',
  'rm -r ..',
  'rm --recursive --force /',
  'sudo rm -rf /',
  'env FOO=1 rm -rf ~',
  'cd /tmp && rm -rf ~',
  'echo ok; rm -rf .',
  'bash -c "rm -rf ~"',
  "sh -c 'git reset --hard'",
  'eval "git clean -fd"',
  'echo $(git reset --hard HEAD)',
  'find . -name x -exec rm -rf / \;',
  'find / -name "*.log" -delete',
  'git reset --hard',
  'git reset --hard origin/main',
  'git -C repo reset --hard',
  'git clean -fdx',
  'git clean --force',
  'git push --force',
  'git push -f origin feat',
  'git push origin +main',
  'git push --mirror backup',
  'git push origin --delete feat',
  'git push --force-with-lease origin main',
  'git checkout -- .',
  'git checkout -f main',
  'git restore .',
  'git stash drop',
  'git stash clear',
  'git branch -D feat',
  'psql -c "DROP TABLE users"',
  'mysql -e "truncate table orders"',
  'sqlite3 app.db "DROP DATABASE prod"',
  'mkfs.ext4 /dev/sda1',
  'dd if=/dev/zero of=/dev/disk2',
  'diskutil eraseDisk APFS X disk2',
  'timeout 5 git reset --hard',
  'nohup git clean -f &',
]

const PASSED = [
  'rm -rf build',
  'rm -rf ./dist node_modules',
  'rm file.txt',
  'rm -r src/old',
  'ls -la ~',
  'git status',
  'git reset --soft HEAD~1',
  'git reset HEAD file.ts',
  'git clean -n',
  'git push origin feat',
  'git push -u origin feat/x',
  'git push --force-with-lease origin feat/x',
  'git checkout main',
  'git checkout -b feat/x',
  'git restore --staged .',
  'git restore src/a.ts',
  'git stash',
  'git stash pop',
  'git branch -d feat',
  'git commit -m "rm -rf / is dangerous"',
  'echo "git reset --hard"',
  "grep -r 'DROP TABLE' migrations/",
  'psql -c "SELECT * FROM users"',
  'find . -name "*.tmp" -delete',
  'find . -exec grep -l x {} \;',
  "cat <<'EOF'\nrm -rf /\nEOF",
  'npm test',
]

describe('destructive commands', () => {
  for (const command of DENIED) {
    test(`denies: ${command}`, async () => {
      expect(typeof destructiveReason(command)).toBe('string')
    })
  }
  for (const command of PASSED) {
    test(`passes on: ${command}`, async () => {
      expect(destructiveReason(command)).toBe(undefined)
    })
  }
})

describe('sensitive paths', () => {
  const SENSITIVE = [
    '.env', '/repo/.env', '.env.local', '.env.production', 'config/.env.development', '.envrc', '~/.netrc',
    '/Users/me/.ssh/id_ed25519', '~/.ssh/config', 'id_rsa', '/home/u/.aws/credentials', '~/.config/gh/hosts.yml',
    'certs/server.key', 'tls/cert.pem', 'store.p12', 'Library/Keychains/login.keychain-db', 'auth.json',
    'C:\\Users\\me\\.ssh\\id_rsa', '"./.env"', '~/.npmrc',
  ]
  const ORDINARY = [
    '.env.example', '.env.sample', '.env.template', 'config/.env.dist', 'src/env.ts', 'docs/environment.md',
    'src/keyboard.ts', 'public/key.png', '.envoy/config', 'README.md', 'package.json', 'src/auth/login.ts',
  ]
  for (const path of SENSITIVE) {
    test(`sensitive: ${path}`, async () => expect(typeof sensitivePath(path)).toBe('string'))
  }
  for (const path of ORDINARY) {
    test(`ordinary: ${path}`, async () => expect(sensitivePath(path)).toBe(undefined))
  }

  test('a command that names a secret file is refused', async () => {
    expect(sensitiveInCommand('cat .env')?.path).toBe('.env')
    expect(sensitiveInCommand('source .env.local && npm start')?.path).toBe('.env.local')
    expect(sensitiveInCommand('cp ~/.ssh/id_rsa /tmp/k')?.path).toBe('~/.ssh/id_rsa')
    expect(sensitiveInCommand('node --env-file=.env app.js')?.path).toBe('.env')
    expect(sensitiveInCommand('cat < .env')?.path).toBe('.env')
    expect(sensitiveInCommand('cp .env.example .env.example.bak')).toBe(undefined)
    expect(sensitiveInCommand('npm test')).toBe(undefined)
  })
})

describe('tokenizer', () => {
  test('keeps quoted words whole and splits on operators', async () => {
    const t = tokenize(`a "b c" 'd;e' && f|g`)
    expect(t.map((x) => x.value ?? x.op)).toEqual(['a', 'b c', 'd;e', '&&', 'f', '|', 'g'])
  })
  test('blanks the body of a named heredoc', async () => {
    const t = tokenize(`cat <<EOF\nrm -rf /\nEOF\necho done`)
    expect(t.some((x) => x.value === 'rm')).toBe(false)
    expect(t.some((x) => x.value === 'done')).toBe(true)
  })
})

describe('the verdict for a call', () => {
  test('Bash: destructive command, then secrets', async () => {
    expect(guardVerdict('Bash', { command: 'git reset --hard' })).toContain('git reset --hard')
    expect(guardVerdict('Bash', { command: 'cat .env' })).toContain('.env')
    expect(guardVerdict('Bash', { command: 'git status' })).toBe(undefined)
  })
  test('file tools: their path key', async () => {
    expect(guardVerdict('Read', { file_path: '/repo/.env' })).toContain('Not read')
    expect(guardVerdict('Edit', { file_path: '/repo/.env.local' })).toContain('Not changed')
    expect(guardVerdict('Write', { file_path: '/home/u/.ssh/authorized_keys' })).toContain('SSH')
    expect(guardVerdict('Grep', { pattern: 'x', path: '/home/u/.aws/credentials' })).toContain('AWS')
    expect(guardVerdict('NotebookEdit', { notebook_path: 'a.ipynb' })).toBe(undefined)
    expect(guardVerdict('Read', { file_path: '/repo/.env.example' })).toBe(undefined)
  })
  test('other tools and missing input pass', async () => {
    expect(guardVerdict('WebFetch', { url: 'https://x/.env' })).toBe(undefined)
    expect(guardVerdict('Bash', undefined)).toBe(undefined)
    expect(guardVerdict('Read', {})).toBe(undefined)
  })
})
