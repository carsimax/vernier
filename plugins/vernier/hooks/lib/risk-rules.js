// Risk classification rules, re-expressed from Gentle-AI's review classifier
// (reference/gentle-ai/internal/reviewtransaction/risk.go and
// risk_dangerous_sink.go, MIT). Pure functions over diff stats and text: the
// git layer lives in risk-snapshot.js.
//
// A diff stat is { path, additions, deletions, binary, modeOnly, oldMode, newMode }.
// Tiers: 'low' (shown as 'passive'), 'medium', 'high'. Size never decides a tier.

export const HIGH_RISK_ITEMS = {
  1: 'data or irreversible effects',
  2: 'security',
  3: 'contracts others consume',
  4: 'concurrency',
  5: 'delivery or environment',
  6: 'no test would catch a regression',
}

export const ESCALATION_REASON_MAX = 500
export const SCAN_BYTE_LIMIT = 8 * 1024 * 1024

const SOURCE_EXTENSIONS = new Set([
  '.c', '.cc', '.cpp', '.cs', '.go', '.h', '.hpp', '.java', '.js', '.jsx', '.kt', '.kts', '.php', '.py',
  '.rb', '.rs', '.sh', '.bash', '.zsh', '.ts', '.tsx',
])

// ---------- path helpers ----------

// Go's path.Ext: from the last dot of the final element, or ''.
export function ext(path) {
  const base = path.slice(path.lastIndexOf('/') + 1)
  const dot = base.lastIndexOf('.')
  return dot < 0 ? '' : base.slice(dot)
}

function basename(path) {
  return path.slice(path.lastIndexOf('/') + 1)
}

const lower = (s) => s.replace(/[A-Z]/g, (c) => c.toLowerCase())

const tokens = (s, isSep) => {
  const out = []
  let cur = ''
  for (const ch of s) {
    if (isSep(ch)) {
      if (cur) out.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur) out.push(cur)
  return out
}

export function isGeneratedGoldenPath(path) {
  const normalized = '/' + path.replace(/^\.\//, '')
  return normalized.includes('/testdata/golden/') && normalized.endsWith('.golden')
}

export function isTestRiskPath(path) {
  const segments = lower(path).split('/')
  for (const segment of segments.slice(0, -1)) {
    if (segment === '__tests__' || segment === 'testdata') return true
  }
  const name = lower(basename(path))
  return (
    name.endsWith('_test.go') ||
    name.includes('.test.') ||
    name.includes('.spec.') ||
    (name.startsWith('test_') && name.endsWith('.py')) ||
    name.endsWith('_test.py')
  )
}

export function isConfigurationReviewPath(path) {
  const base = basename(path).toLowerCase()
  if (base === '.env' || base.startsWith('.env.')) return true
  if (['go.mod', 'go.sum', 'package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'dockerfile', 'makefile'].includes(base)) {
    return true
  }
  return ['.json', '.yaml', '.yml', '.toml', '.ini', '.env'].includes(ext(path).toLowerCase())
}

function hasExcludedRiskSegment(path) {
  return path.split('/').some((s) => ['docs', 'testdata', 'fixture', 'fixtures', '__fixtures__'].includes(lower(s)))
}

function isInspectableStat(stat) {
  return stat.additions + stat.deletions !== 0 && !stat.binary && !stat.modeOnly && !isGeneratedGoldenPath(stat.path)
}

function isSemanticRiskEligible(stat) {
  if (!isInspectableStat(stat) || hasExcludedRiskSegment(stat.path)) return false
  if (lower(basename(stat.path)).startsWith('readme')) return false
  if (SOURCE_EXTENSIONS.has(lower(ext(stat.path)))) return true
  return isConfigurationReviewPath(stat.path)
}

export function isContentScanEligible(stat) {
  if (!isInspectableStat(stat) || hasExcludedRiskSegment(stat.path)) return false
  const e = lower(ext(stat.path))
  if (SOURCE_EXTENSIONS.has(e) || e === '.txt') return true
  return isConfigurationReviewPath(stat.path)
}

function stripSemanticPathExtension(segment) {
  const e = ext(segment)
  if (SOURCE_EXTENSIONS.has(lower(e)) || isConfigurationReviewPath(segment)) return segment.slice(0, segment.length - e.length)
  return segment
}

function isServiceTokenReviewPath(path) {
  return path.split('/').some((segment) => {
    const t = tokens(lower(stripSemanticPathExtension(segment)), (c) => c === '-' || c === '_')
    for (let i = 0; i + 1 < t.length; i++) if (t[i] === 'service' && t[i + 1] === 'token') return true
    return false
  })
}

function isShellReviewPath(path) {
  const e = lower(ext(path))
  if (e === '.sh' || e === '.bash' || e === '.zsh') return true
  if (e === '.yml' || e === '.yaml') return path.startsWith('.github/workflows/')
  return false
}

export function executableModeChanged(oldMode, newMode) {
  if (!oldMode || !newMode) return false
  const a = parseInt(oldMode, 8)
  const b = parseInt(newMode, 8)
  if (Number.isNaN(a) || Number.isNaN(b)) return false
  return (a & 0o111) !== (b & 0o111)
}

export function hotPathRiskSignals(path) {
  if (isTestRiskPath(path)) return []
  const signals = []
  for (const token of tokens(path.toLowerCase(), (c) => '/\\.-_'.includes(c))) {
    if (token === 'auth') signals.push('auth')
    else if (token === 'security' || token === 'webhook') signals.push('security')
    else if (token === 'payments') signals.push('payments')
  }
  return [...new Set(signals)].sort()
}

// ---------- passive documents ----------

function isOperationalMarkdownPath(path) {
  const l = lower(path)
  const segments = l.split('/')
  const base = basename(l)
  if (['agents.md', 'claude.md', 'gemini.md', 'kimi.md', 'skill.md', 'copilot-instructions.md'].includes(base)) return true
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i]
    if (['.agent', '.agents', '.claude', '.codex', '.cursor', '.opencode', 'openspec', 'runtime'].includes(segment)) return true
    if (i === 1 && segments[0] === 'internal' && ['runtime', 'assets', 'templates'].includes(segment)) return true
    const name = segment.slice(0, segment.length - ext(segment).length)
    for (const t of tokens(name, (c) => !((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')))) {
      if (['agent', 'agents', 'skill', 'skills', 'prompt', 'prompts', 'instruction', 'instructions', 'orchestrator', 'orchestrators', 'workflow', 'workflows'].includes(t)) {
        return true
      }
    }
  }
  return false
}

export function isPassiveImageExtension(path) {
  return ['.png', '.jpg', '.jpeg', '.gif'].includes(ext(path).toLowerCase())
}

function isPassiveDocumentExtension(path) {
  const e = ext(path).toLowerCase()
  if (e === '.md') return !isOperationalMarkdownPath(path)
  return ['.mdx', '.rst', '.adoc', '.png', '.jpg', '.jpeg', '.gif'].includes(e)
}

const INSTRUCTION_WORDS = ['agent', 'agents', 'command', 'commands', 'prompt', 'prompts', 'rule', 'rules', 'runtime', 'runtimes', 'skill', 'skills', 'workflow', 'workflows']

function isPassiveContentCandidatePath(path) {
  if (!isPassiveDocumentExtension(path) || isConfigurationReviewPath(path)) return false
  if (path.toLowerCase().startsWith('internal/assets/')) return false
  const base = basename(path).toLowerCase()
  if (['agents.md', 'claude.md', 'gemini.md', 'kimi.md', 'soul.md', 'tools.md', 'skill.md', 'copilot-instructions.md'].includes(base)) return false
  const stem = base.slice(0, base.length - ext(base).length)
  if (tokens(stem, (c) => '-_. '.includes(c)).some((t) => INSTRUCTION_WORDS.includes(t))) return false
  const dirs = ['.github', '.claude', '.codex', '.cursor', '.gemini', '.kiro', '.kilo', '.opencode', '.windsurf', ...INSTRUCTION_WORDS]
  return !path.toLowerCase().split('/').some((s) => dirs.includes(s))
}

const isRegularNonExecutableMode = (mode) => mode === '' || mode === undefined || mode === '000000' || mode === '100644'

export function isPassiveContentCandidateStat(stat) {
  if (stat.binary && !isPassiveImageExtension(stat.path)) return false
  if (stat.modeOnly || !isPassiveContentCandidatePath(stat.path)) return false
  return isRegularNonExecutableMode(stat.oldMode) && isRegularNonExecutableMode(stat.newMode)
}

// Image signatures, read from text that git output decoded as UTF-8: each
// invalid byte became U+FFFD, so PNG opens with U+FFFD then "PNG", and JPEG
// with three U+FFFD. This is weaker than upstream's byte check.
function hasPassiveImageSignature(text) {
  return text.startsWith('�PNG\r\n\u001a\n') || text.startsWith('���') || text.startsWith('GIF87a') || text.startsWith('GIF89a')
}

// Whether a document's own content proves it inert. `text` is the blob as
// UTF-8 text; a NUL or an undecodable byte (U+FFFD) fails closed.
export function isPassiveDocumentContent(path, text) {
  if (isPassiveImageExtension(path)) return hasPassiveImageSignature(text)
  if (text.includes('\u0000') || text.includes('�')) return false
  if (text.replace(/^﻿/, '').startsWith('#!')) return false
  if (ext(path).toLowerCase() === '.mdx') return isStaticMDXDocument(text)
  return true
}

function isStaticMDXDocument(text) {
  let fence = ''
  for (const raw of text.split('\n')) {
    const trimmed = raw.replace(/^﻿/, '').trim()
    if (fence) {
      if (trimmed.startsWith(fence)) fence = ''
      continue
    }
    if (trimmed.startsWith('```')) {
      fence = '```'
      continue
    }
    if (trimmed.startsWith('~~~')) {
      fence = '~~~'
      continue
    }
    const prose = trimLeadingBlockComments(stripCodeSpans(trimmed))
    if (startsKeyword(prose, 'import') || startsKeyword(prose, 'export') || /[{}]/.test(prose) || prose.includes('<')) return false
  }
  return true
}

function trimLeadingBlockComments(value) {
  while (value.startsWith('/*')) {
    const end = value.indexOf('*/', 2)
    if (end < 0) break
    value = value.slice(end + 2).trim()
  }
  return value
}

function startsKeyword(value, keyword) {
  if (!value.startsWith(keyword)) return false
  if (value.length === keyword.length) return true
  return !/[A-Za-z0-9_$]/.test(value[keyword.length])
}

function escapedBacktick(value, index) {
  let n = 0
  for (index--; index >= 0 && value[index] === '\\'; index--) n++
  return n % 2 === 1
}

function exactBacktickRunIndex(value, marker) {
  for (let offset = 0; offset < value.length; ) {
    const index = value.indexOf(marker, offset)
    if (index < 0) return -1
    const before = index > 0 && value[index - 1] === '`'
    const after = index + marker.length < value.length && value[index + marker.length] === '`'
    if (!before && !after && !escapedBacktick(value, index)) return index
    offset = index + 1
  }
  return -1
}

function stripCodeSpans(value) {
  let visible = ''
  while (value.length > 0) {
    const start = value.indexOf('`')
    if (start < 0) {
      visible += value
      break
    }
    if (escapedBacktick(value, start)) {
      visible += value.slice(0, start + 1)
      value = value.slice(start + 1)
      continue
    }
    visible += value.slice(0, start)
    let run = 1
    while (start + run < value.length && value[start + run] === '`') run++
    const marker = value.slice(start, start + run)
    const remainder = value.slice(start + run)
    const end = exactBacktickRunIndex(remainder, marker)
    if (end < 0) {
      visible += value.slice(start)
      break
    }
    value = remainder.slice(end + run)
  }
  return visible.trim()
}

// ---------- added-line content rules ----------

const PROCESS_SPAWN =
  /((^|[^A-Za-z0-9_.])(subprocess|child_process|execute_process|exec)([^A-Za-z0-9_]|$))|(execSync\(|getRuntime\(\)\.exec\(|ProcessBuilder|os\.system\(|os\.exec[lv]p?e?\(|posix_spawn|proc_open\(|shell_exec\(|passthru\(|popen\(|Process\.Start\()/i

function commentSyntax(path) {
  const base = lower(basename(path))
  if (['dockerfile', 'makefile', 'cmakelists.txt', '.env'].includes(base) || base.startsWith('.env.') || (base.startsWith('requirements') && base.endsWith('.txt'))) {
    return 'hash'
  }
  const e = lower(ext(path))
  if (['.sh', '.bash', '.zsh', '.py', '.rb', '.pl', '.pm', '.r', '.ps1', '.psm1', '.yaml', '.yml', '.toml', '.ini', '.conf', '.cfg', '.cmake', '.mk', '.tf', '.nix'].includes(e)) return 'hash'
  if (['.sql', '.lua', '.hs', '.adb', '.ads'].includes(e)) return 'dash'
  if (['.c', '.cc', '.cpp', '.h', '.hpp', '.cs', '.go', '.java', '.js', '.jsx', '.kt', '.kts', '.php', '.rs', '.swift', '.ts', '.tsx', '.scala', '.dart'].includes(e)) return 'slash'
  return ''
}

export function isCommentOnlySourceLine(path, line) {
  const t = line.trim()
  switch (commentSyntax(path)) {
    case 'hash':
      return t.startsWith('#')
    case 'dash':
      return t.startsWith('--')
    case 'slash': {
      if (t.startsWith('//')) return true
      if (t.startsWith('/*')) {
        const closing = t.indexOf('*/', 2)
        return closing < 0 || t.slice(closing + 2).trim() === ''
      }
      if (t.startsWith('*/')) return t.slice(2).trim() === ''
      return t === '*' || t.startsWith('* ') || t.startsWith('*\t')
    }
    default:
      return false
  }
}

export function isProcessSpawnLine(path, line) {
  return !isCommentOnlySourceLine(path, line) && PROCESS_SPAWN.test(line)
}

const sink = (name, extensions, expression) => ({ name, extensions: extensions.split(' '), expression })

const SINKS = [
  sink('TLS Go', '.go', /\bInsecureSkipVerify\s*:\s*true\b/),
  sink('TLS JS', '.js .jsx .ts .tsx', /\brejectUnauthorized\s*:\s*false\b|\bNODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0\b/),
  sink('TLS Python', '.py', /\bverify\s*=\s*False\b|\bCERT_NONE\b|\bcheck_hostname\s*=\s*False\b/),
  sink('TLS Rust', '.rs', /\.danger_accept_invalid_certs\s*\(\s*true\s*\)/),
  sink('TLS Ruby', '.rb', /OpenSSL::SSL::VERIFY_NONE\b/),
  sink('TLS PHP', '.php', /\bCURLOPT_SSL_VERIFYPEER\s*=>\s*(?:false|0)\b/),
  sink('TLS C sharp', '.cs', /ServerCertificateValidationCallback\s*\+=?\s*(?:\([^)]*\)|\w+)\s*=>\s*true\b/),
  sink('TLS shell', '.sh .bash .zsh', /\bcurl\s+(?:[^;|]*\s)?(?:--insecure|-k)(?:\s|$)/),
  sink('TLS Java trust all', '.java .kt .kts', /\bcheckServerTrusted\s*\([^)]*\)\s*\{\s*\}|\bHostnameVerifier\b[^;\n]*\([^)]*\)\s*->\s*true\b/),
  sink('pickle', '.py', /\bpickle\.loads?\s*\(/),
  sink('unsafe YAML Python', '.py', /\byaml\.(?:unsafe_load|load)\s*\(/),
  sink('marshal Python', '.py', /\bmarshal\.loads?\s*\(/),
  sink('Java object stream', '.java .kt .kts', /\bObjectInputStream\s*\(/),
  sink('C sharp formatter', '.cs', /\bBinaryFormatter\s*\(/),
  sink('PHP unserialize', '.php', /(?:^|[^\w.])unserialize\s*\(/),
  sink('Ruby marshal', '.rb', /\bMarshal\.load\s*\(/),
  sink('Ruby YAML', '.rb', /\bYAML\.load\s*\(/),
  sink('C sharp type names', '.cs', /\bTypeNameHandling\s*(?:=|:)\s*TypeNameHandling\.(?:All|Auto)\b/),
  sink('node serialize', '.js .jsx .ts .tsx', /\b(?:serialize|nodeSerialize)\.unserialize\s*\(/),
  sink('eval', '.js .jsx .ts .tsx .py .php .rb', /(?:^|[^\w.])eval\s*\(/),
  sink('Function constructor', '.js .jsx .ts .tsx', /\bnew\s+Function\s*\(/),
  sink('node VM', '.js .jsx .ts .tsx', /\bvm\.runInNewContext\s*\(/),
  sink('PHP create_function', '.php', /\bcreate_function\s*\(/),
  sink('Ruby string eval', '.rb', /\b(?:instance_eval|class_eval)\s*\(\s*["'`]/),
  sink('Python shell', '.py', /\bsubprocess\.(?:run|Popen|call|check_call|check_output)\s*\(\s*(?:[A-Za-z_]\w*|f["']|["'][^"']*["']\s*\+)[^;\n]*\bshell\s*=\s*True\b/),
  sink('Python system composition', '.py', /\bos\.system\s*\(\s*(?:f["']|[^)\n]*(?:\+\s*[A-Za-z_]\w*|[A-Za-z_]\w*\s*\+|%\s*[A-Za-z_]\w*|\.format\s*\(\s*[A-Za-z_]\w*))/),
  sink('PHP shell variable', '.php', /\b(?:system|exec|shell_exec|passthru)\s*\(\s*\$\w+|`[^`]*\$\w+[^`]*`/),
  sink('Ruby interpolated shell', '.rb', /`[^`]*#\{[^}]+\}[^`]*`|%x[({][^)}]*#\{[^}]+\}/),
  sink('composed sh -c', '.go .java .kt .kts .js .jsx .ts .tsx .py .rb .rs .cs', /(?:["'](?:sh|bash)["']\s*,\s*["']-c["']\s*,\s*(?:\w+|["'][^"']*["']\s*\+|f["']|`))/),
  sink('weak credential hash', '.go .java .kt .kts .js .jsx .ts .tsx .py .php .rb .rs .cs', /\b(?:hashlib\.)?(?:md5|sha1)(?:\.Sum)?\s*\(\s*\$?\w*(?:password|passwd|secret|token)\w*\b|\bcreateHash\s*\(\s*['"](?:md5|sha1)['"]\s*\)\s*\.update\s*\(\s*\w*(?:password|passwd|secret|token)\w*\b|\bMessageDigest\.getInstance\s*\(\s*['"](?:MD5|SHA-1)['"]\s*\)\.digest\s*\(\s*\w*(?:password|passwd|secret|token)\w*\b/i),
  sink('credentialed wildcard CORS', '.go .java .kt .kts .js .jsx .ts .tsx .py .php .rb .rs .cs', /Access-Control-Allow-Origin[^;\n]*\*[^;\n]*;[^\n]*Access-Control-Allow-Credentials[^\n]*true/i),
  sink('world writable API', '.go .js .jsx .ts .tsx .py .php .rb .rs .cs', /\b(?:chmod|Chmod|mkdir|WriteFile)\s*\([^\n]*\b(?:0o777|0777|0666)\b|\bumask\s*\(\s*0\s*\)/i),
  sink('world writable shell', '.sh .bash .zsh', /\bchmod\s+(?:-R\s+)?(?:777\b|o\+w\b)/),
  sink('JWT Python bypass', '.py', /\bjwt\.decode\s*\([^\n]*(?:\bverify\s*=\s*False\b|["']verify_signature["']\s*:\s*False\b|\balgorithms\s*=\s*\[\s*["']none["']\s*\])/),
  sink('JWT Go unverified', '.go', /\b(?:jwt|\w+)\.ParseUnverified\s*\(/),
  sink('JWT Java unsecured', '.java .kt .kts', /\.parseUnsecuredClaims\s*\(/),
  sink('CSRF Python', '.py', /@csrf_exempt\b|\bWTF_CSRF_ENABLED\s*=\s*False\b/),
  sink('CSRF Spring', '.java .kt .kts', /\.csrf\s*\(\s*\)\.disable\s*\(/),
  sink('CSRF Rails', '.rb', /\bskip_before_action\s+:verify_authenticity_token\b/),
  sink('CSRF config', '.js .jsx .ts .tsx .php .rb', /\bcsrf\s*:\s*false\b|\bcsrf\s*=>\s*false\b/),
  sink('CSRF C sharp', '.cs', /\[IgnoreAntiforgeryToken\]/),
  sink('XXE Python', '.py', /\bresolve_entities\s*=\s*True\b/),
  sink('XXE Java', '.java .kt .kts', /\bXMLInputFactory\.IS_SUPPORTING_EXTERNAL_ENTITIES\s*,\s*true\b|\.setExpandEntityReferences\s*\(\s*true\s*\)/),
  sink('XXE PHP', '.php', /\bLIBXML_NOENT\b/),
  sink('XXE C sharp', '.cs', /\bDtdProcessing\.Parse\b/),
]

function hasUnsafeYAMLLoad(line) {
  const call = /\byaml\.load\s*\(/g
  let m
  while ((m = call.exec(line))) {
    const start = m.index + m[0].length
    let depth = 1
    let end = line.length
    for (let i = start; i < line.length; i++) {
      if (line[i] === '(') depth++
      else if (line[i] === ')' && --depth === 0) {
        end = i
        break
      }
    }
    if (!/\bLoader\s*=\s*(?:yaml\.)?C?SafeLoader\b/.test(line.slice(start, end))) return true
  }
  return false
}

export function isDangerousSinkLine(path, line) {
  if (isTestRiskPath(path) || isCommentOnlySourceLine(path, line)) return false
  const e = ext(path).toLowerCase()
  for (const entry of SINKS) {
    if (!entry.extensions.includes(e) || !entry.expression.test(line)) continue
    if (entry.name === 'unsafe YAML Python') {
      if (line.includes('yaml.unsafe_load(') || hasUnsafeYAMLLoad(line)) return true
      continue
    }
    return true
  }
  return false
}

// ---------- reasons and tier ----------

export function canonicalReasons(reasons) {
  const key = (r) => [r.code, r.signal ?? '', r.path ?? '', r.oldMode ?? '', r.newMode ?? '']
  const sorted = [...reasons].sort((a, b) => {
    const ka = key(a)
    const kb = key(b)
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1
    return 0
  })
  const seen = new Set()
  return sorted.filter((r) => {
    const k = r.code + '\u0000' + (r.signal ?? '')
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

const FALLBACK_CODES = new Set(['non_executable_only', 'configuration_change', 'executable_change', 'empty_content'])

export function removeFallbackReasons(reasons) {
  return reasons.filter((r) => !FALLBACK_CODES.has(r.code))
}

function fallbackReason(stats, activeContent) {
  for (const stat of stats) {
    if (isGeneratedGoldenPath(stat.path)) continue
    if (isConfigurationReviewPath(stat.path)) return { code: 'configuration_change', path: stat.path }
    if (activeContent.has(stat.path) || !isPassiveContentCandidateStat(stat)) {
      if (!stat.binary && !stat.modeOnly && stat.additions + stat.deletions === 0) return { code: 'empty_content', path: stat.path }
      return { code: 'executable_change', path: stat.path }
    }
  }
  return { code: 'non_executable_only' }
}

// Reasons a path's name and mode give (upstream deriveSnapshotRiskReasons).
// Vernier has no RDD authority files, so upstream's large-authority rule is
// not ported.
export function pathReasons(stats, activeContent = new Set()) {
  const out = []
  for (const stat of stats) {
    if (isSemanticRiskEligible(stat)) {
      if (isServiceTokenReviewPath(stat.path) && !isTestRiskPath(stat.path)) out.push({ code: 'service_token', signal: 'auth', path: stat.path })
      if (isShellReviewPath(stat.path)) out.push({ code: 'shell_source', signal: 'shell_process', path: stat.path })
    }
    if (executableModeChanged(stat.oldMode, stat.newMode)) {
      out.push({ code: 'executable_mode', signal: 'permissions', path: stat.path, oldMode: stat.oldMode, newMode: stat.newMode })
    }
    if (!isGeneratedGoldenPath(stat.path)) {
      for (const signal of hotPathRiskSignals(stat.path)) out.push({ code: 'hot_path', signal, path: stat.path })
    }
  }
  if (out.length === 0) out.push(fallbackReason(stats, activeContent))
  return canonicalReasons(out)
}

export function countChangedLines(stats) {
  let total = 0
  for (const stat of stats) {
    if (isGeneratedGoldenPath(stat.path) || stat.binary || stat.modeOnly) continue
    total += stat.additions + stat.deletions
  }
  return total
}

// The tier from all reasons, plus whether every authored path is proven passive.
export function classify(stats, reasons, activeContent) {
  if (reasons.some((r) => r.signal)) return 'high'
  let onlyPassive = true
  let touchesConfiguration = false
  for (const stat of stats) {
    if (isGeneratedGoldenPath(stat.path)) continue
    onlyPassive = onlyPassive && !activeContent.has(stat.path) && isPassiveContentCandidateStat(stat)
    touchesConfiguration = touchesConfiguration || isConfigurationReviewPath(stat.path)
  }
  return onlyPassive && !touchesConfiguration ? 'low' : 'medium'
}

// Upstream fails closed when a tier is not explained by its own reasons.
export function tierFromReasons(reasons) {
  if (reasons.some((r) => r.signal)) return 'high'
  if (reasons.length === 1 && reasons[0].code === 'non_executable_only') return 'low'
  return 'medium'
}

export const publicRisk = (tier) => (tier === 'low' ? 'passive' : tier)

export function publicReasons(reasons) {
  return reasons.map((r) => {
    const detail = []
    if (r.signal) detail.push('signal: ' + r.signal)
    if (r.oldMode || r.newMode) detail.push(`mode ${r.oldMode ?? ''} -> ${r.newMode ?? ''}`)
    const out = { code: r.code }
    if (r.path) out.path = r.path
    if (detail.length) out.detail = detail.join('; ')
    return out
  })
}

// Validates an agent escalation; returns { item, reason } or { error }.
export function parseEscalation(item, reason) {
  const hasItem = item !== undefined && item !== null && item !== ''
  const hasReason = typeof reason === 'string' && reason.trim() !== ''
  if (!hasItem && !hasReason) return null
  if (hasItem !== hasReason) return { error: 'escalate_item and escalate_reason must be given together.' }
  const n = Number(item)
  if (!Number.isInteger(n) || n < 1 || n > 6) return { error: 'escalate_item must be an integer from 1 to 6 naming a high-risk item.' }
  if (reason.length > ESCALATION_REASON_MAX) return { error: `escalate_reason must be at most ${ESCALATION_REASON_MAX} characters.` }
  return { item: n, reason: reason.trim() }
}

// Raises passive or medium to high and records why; never lowers a tier.
export function escalate(risk, reasons, escalation) {
  if (!escalation) return { risk, reasons }
  return {
    risk: 'high',
    reasons: [...reasons, { code: 'agent_escalation', detail: `item ${escalation.item} (${HIGH_RISK_ITEMS[escalation.item]}): ${escalation.reason}` }],
  }
}
