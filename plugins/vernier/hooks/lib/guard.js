// Deny-only guard (roadmap 1.12; docs/decisions/m1-commands-guard.md).
// Recognizes destructive shell commands and sensitive paths. It never
// approves anything: a call it does not deny goes on to the normal
// permission check. Adapted from gentle-shell's
// lib/destructive-command-guard.ts and lib/sensitive-paths.ts, and from
// cds-skills' secret-guard.sh and guard.sh (MIT). Deliberately not a shell
// interpreter: it reads literal command forms, and what it cannot read is
// left to the permission system.

// ---------------------------------------------------------------------------
// Sensitive paths

const SENSITIVE = [
  [/(^|\/)\.ssh(\/|$)/, 'an SSH directory'],
  [/(^|\/)\.credentials(\/|$)/, 'a credentials directory'],
  [/(^|\/)library\/keychains(\/|$)/, 'a keychain'],
  [/(^|\/)\.aws\/credentials$/, 'AWS credentials'],
  [/(^|\/)\.config\/gh\/hosts\.ya?ml$/, 'GitHub CLI tokens'],
  [/(^|\/)\.(envrc|netrc|npmrc|pypirc)$/, 'a credentials file'],
  [/(^|\/)(auth|credentials)\.json$/, 'a credentials file'],
  [/\.(pem|key|p12|pfx)$/, 'a private key or certificate'],
  [/(^|\/)id_(rsa|dsa|ecdsa|ed25519)$/, 'a private SSH key'],
  [/(^|\/)\.env([._-][^/]*)?$/, 'an environment file'],
  [/(^|\/)\.env\//, 'an environment directory'],
]
// Committed templates of an env file hold no secrets.
const ENV_TEMPLATE = /(^|\/)\.env[._-](example|sample|template|dist|defaults)([._-][^/]*)?$/

const normalizePath = (path) => String(path).trim().replace(/\\/g, '/').replace(/^["']|["']$/g, '').toLowerCase()

// What a path is, when it is sensitive; undefined otherwise.
export function sensitivePath(path) {
  const p = normalizePath(path)
  if (!p || ENV_TEMPLATE.test(p)) return undefined
  return SENSITIVE.find(([re]) => re.test(p))?.[1]
}

// ---------------------------------------------------------------------------
// Shell words

const SEPARATORS = new Set([';', '&&', '||', '|', '&', '\n', '(', ')'])

// Literal, named heredocs are data, not commands.
const blankHeredocs = (command) =>
  command.replace(/<<-?\s*(['"]?)([A-Za-z_]\w*)\1[^\n]*\n[\s\S]*?\n\2(?=\n|$)/g, (raw) => raw.slice(0, raw.indexOf('\n') + 1))

// Tokens with quotes removed; `quoted` marks a word that had quotes or escapes.
export function tokenize(command) {
  const tokens = []
  const re = /(?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s;&|()'"\\])+|&&|\|\||[;&|()\n]/g
  for (const m of blankHeredocs(String(command)).matchAll(re)) {
    const raw = m[0]
    if (SEPARATORS.has(raw)) { tokens.push({ op: raw }); continue }
    const value = raw.replace(/"((?:\\.|[^"\\])*)"|'([^']*)'|\\(.)/g, (_, d, s, e) =>
      d !== undefined ? d.replace(/\\(["\\$`])/g, '$1') : (s ?? e ?? ''))
    tokens.push({ value, quoted: value !== raw })
  }
  return tokens
}

function segments(tokens) {
  const out = [[]]
  for (const t of tokens) {
    if (t.op) out.push([])
    else out.at(-1).push(t)
  }
  return out.filter((s) => s.length)
}

const base = (word) => word.split('/').at(-1)
const WRAPPERS = new Set(['sudo', 'env', 'command', 'exec', 'nohup', 'nice', 'time', 'timeout', 'xargs', 'doas'])
const WRAPPER_VALUE = { sudo: ['-u', '-g', '-h', '-p', '-C', '-D'], env: ['-u', '-C'], timeout: ['-s', '-k'], xargs: ['-n', '-I', '-P', '-L'], nice: ['-n'] }

// The words of a segment from its executable on: assignments and wrappers skipped.
function commandWords(segment) {
  const words = segment.map((t) => t.value)
  let i = 0
  while (i < words.length) {
    if (/^[A-Za-z_]\w*=/.test(words[i])) { i++; continue }
    const name = base(words[i])
    if (!WRAPPERS.has(name)) break
    i++
    while (i < words.length && words[i].startsWith('-')) {
      const flag = words[i++]
      if (flag === '--') break
      if (WRAPPER_VALUE[name]?.includes(flag)) i++
    }
    if (name === 'timeout' && /^\d/.test(words[i] ?? '')) i++
  }
  return words.slice(i)
}

// ---------------------------------------------------------------------------
// Destructive commands

const ROOT_TARGET = /^(\/\**|\.{1,2}\/?|~\/?|\$\{?HOME\}?\/?|\/\*|~\/\*|\*)$/
const SQL_DESTROYS = /\b(DROP\s+(TABLE|DATABASE|SCHEMA)\b|TRUNCATE\s+(TABLE\s+)?\w)/i
const DB_CLIENTS = new Set(['psql', 'mysql', 'mariadb', 'sqlite3'])
const PROTECTED_BRANCH = /^(refs\/heads\/)?(main|master)$/

function gitArgs(words) {
  let i = 1
  while (i < words.length && words[i].startsWith('-')) {
    i += ['-C', '-c', '--git-dir', '--work-tree', '--namespace'].includes(words[i]) ? 2 : 1
  }
  return { action: words[i], rest: words.slice(i + 1) }
}

// Why one segment's command is destroyed work, or undefined.
function destructiveSegment(words, depth) {
  const name = base(words[0] ?? '')
  const args = words.slice(1)

  if (['sh', 'bash', 'zsh', 'dash'].includes(name)) {
    const c = args.findIndex((a) => /^-[a-z]*c[a-z]*$/.test(a))
    if (c >= 0 && args[c + 1]) return destructiveReason(args[c + 1], depth + 1)
  }
  if (name === 'eval') return destructiveReason(args.join(' '), depth + 1)

  if (name === 'rm' && args.some((a) => /^-[^-]*[rR]/.test(a) || a === '--recursive')) {
    const target = args.find((a) => !a.startsWith('-') && ROOT_TARGET.test(a))
    if (target) return `rm -r on \`${target}\` would delete the whole project, home or file system`
  }
  if (name === 'find' && args.some((a) => a === '/' || a === '~' || a === '$HOME') && args.includes('-delete')) {
    return 'find -delete from the root or home directory'
  }
  const exec = args.findIndex((a) => a === '-exec' || a === '-execdir')
  if (name === 'find' && exec >= 0) {
    const inner = args.slice(exec + 1)
    const end = inner.findIndex((a) => a === ';' || a === '+' || a === '\\;')
    const nested = destructiveSegment(end < 0 ? inner : inner.slice(0, end), depth + 1)
    if (nested) return nested
  }
  if (DB_CLIENTS.has(name) && args.some((a) => SQL_DESTROYS.test(a))) {
    return 'a DROP or TRUNCATE statement deletes data'
  }
  const tool = name.replace(/\..*$/, '')
  if (['mkfs', 'fdisk', 'wipefs'].includes(tool) || (tool === 'diskutil' && /^(erase|zero|secureErase)/i.test(args[0] ?? ''))) {
    return `${name} erases a disk`
  }
  if (name === 'dd' && args.some((a) => /^of=\/dev\//.test(a))) return 'dd onto a device erases it'

  if (name === 'git') {
    const { action, rest } = gitArgs(words)
    const flags = rest.filter((a) => a.startsWith('-'))
    const force = flags.some((a) => a === '--force' || (/^-[^-]*f/.test(a) && !a.startsWith('--')))
    if (action === 'reset' && flags.includes('--hard')) return 'git reset --hard discards uncommitted work'
    if (action === 'clean' && force) return 'git clean -f deletes untracked files'
    if (action === 'checkout' && (force || rest.includes('.') && rest.includes('--'))) return 'git checkout over the working tree discards uncommitted work'
    if (action === 'restore' && !flags.includes('--staged') && rest.some((a) => a === '.' || a === ':/')) return 'git restore of the whole tree discards uncommitted work'
    if (action === 'stash' && ['drop', 'clear'].includes(rest[0])) return `git stash ${rest[0]} deletes stashed work`
    if (action === 'branch' && flags.some((a) => /^-[^-]*D/.test(a))) return 'git branch -D deletes a branch with unmerged commits'
    if (action === 'push') {
      if (force) return 'a force push rewrites shared history (use --force-with-lease on your own branch, and ask first)'
      if (rest.some((a) => /^\+/.test(a))) return 'a +refspec push rewrites shared history'
      if (rest.some((a) => a === '--mirror' || a === '--delete' || a === '-d')) return `git push ${rest.find((a) => ['--mirror', '--delete', '-d'].includes(a))} can delete remote branches`
      if (flags.some((a) => a.startsWith('--force-with-lease')) && rest.some((a) => PROTECTED_BRANCH.test(a.split(':').at(-1)))) return 'a force push to main or master rewrites shared history'
    }
  }
  return undefined
}

// Why the command destroys work, or undefined when it reads no such form.
export function destructiveReason(command, depth = 0) {
  if (depth > 4) return undefined
  for (const segment of segments(tokenize(command))) {
    const reason = destructiveSegment(commandWords(segment), depth)
    if (reason) return reason
  }
  // Command substitutions run too.
  for (const m of String(command).matchAll(/\$\(([^()]*)\)|`([^`]*)`/g)) {
    const reason = destructiveReason(m[1] ?? m[2], depth + 1)
    if (reason) return reason
  }
  return undefined
}

// Sensitive paths a shell command names as words.
export function sensitiveInCommand(command) {
  for (const t of tokenize(command)) {
    if (t.op) continue
    for (const word of [t.value, ...t.value.split('=').slice(1)]) {
      const what = sensitivePath(word.replace(/^[<>]+/, ''))
      if (what) return { path: word, what }
    }
  }
  return undefined
}

// ---------------------------------------------------------------------------
// The verdict for one tool call

const PATH_KEYS = ['file_path', 'path', 'notebook_path']

export function guardVerdict(tool, input) {
  if (tool === 'Bash' || tool === 'PowerShell') {
    const command = String(input?.command ?? '')
    const destroys = destructiveReason(command)
    if (destroys) return `Vernier guard: ${destroys}. Not run. If the user explicitly wants it, ask them to run it themselves.`
    const secret = sensitiveInCommand(command)
    if (secret) return `Vernier guard: \`${secret.path}\` is ${secret.what}; Vernier keeps secrets out of the conversation. Not run.`
    return undefined
  }
  for (const key of PATH_KEYS) {
    const value = input?.[key]
    if (typeof value !== 'string') continue
    const what = sensitivePath(value)
    if (what) return `Vernier guard: \`${value}\` is ${what}; Vernier keeps secrets out of the conversation. Not ${tool === 'Read' || tool === 'Grep' || tool === 'Glob' ? 'read' : 'changed'}.`
  }
  return undefined
}
