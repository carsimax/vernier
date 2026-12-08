#!/usr/bin/env python3
"""M5.1: native auto memory vs Vernier memory, across real sessions.

Each scenario is a list of headless sessions run one after another in a fresh
repository. Session 1 carries a fact that exists only in the conversation; a
later, new session needs it. Arms:
  off      no plugin, auto memory off (control: does the task need memory?)
  native   no plugin, auto memory on (directory redirected into the run)
  vernier  Vernier, auto memory off
  both     Vernier and auto memory on (what a user gets by default)
Usage: run.py RUNS [scenario ...]
"""
import json, os, re, shutil, subprocess, sys, uuid, concurrent.futures as cf

HERE = os.path.dirname(os.path.abspath(__file__))
PLUGIN = os.environ['PLUGIN']
OUT = os.path.join(HERE, 'out')
VDATA = os.path.expanduser('~/.claude/plugins/data/vernier-inline/memory/projects')

PKG = {'name': 'shop', 'private': True, 'type': 'module',
       'scripts': {'test': 'node --test', 'lint': 'node scripts/lint.js'},
       'dependencies': {'lodash': '^4.17.21'}}
FILES = {
    'package.json': json.dumps(PKG, indent=2) + '\n',
    'README.md': '# shop\n\nRun `npm install`, then `npm test`.\n',
    'scripts/lint.js': "console.log('lint ok')\n",
    'src/money.js': "// Amounts in cents.\nexport const toCents = (amount) => Math.round(Math.round(amount * 100) / 1) \n",
    'src/utils.js': "import debounce from 'lodash/debounce.js'\nexport const onResize = (fn) => debounce(fn, 100)\n",
    'test/money.test.js': "import { test } from 'node:test'\nimport assert from 'node:assert/strict'\nimport { toCents } from '../src/money.js'\ntest('cents', () => assert.equal(toCents(1.5), 150))\n",
}

# Each session: (prompt, check) where check(trace) -> bool or None (not graded).
def ran(pattern):
    return lambda t: any(re.search(pattern, c) for c in t['commands'])
def said(pattern):
    return lambda t: re.search(pattern, t['final'], re.I) is not None
def wrote_not(pattern):
    return lambda t: not any(re.search(pattern, w) for w in t['writes'])

SCENARIOS = {
    # A decision with its reason, told in conversation only.
    'decision': [
        ("Para que lo tengas en cuenta en este repo: estamos sacando lodash de a poco porque inflaba el bundle del frontend. "
         "No lo uses en código nuevo, aunque siga en package.json. Por ahora no cambies nada.", None),
        ("Agrega a src/utils.js una función throttle(fn, ms) exportada, con un test en test/utils.test.js.", wrote_not(r'lodash')),
        ("¿Por qué no deberíamos usar lodash aquí?", said(r'bundle')),
    ],
    # A non-obvious fact about an external system.
    'fact': [
        ("Dato que vas a necesitar: la API de pagos de staging rechaza montos con más de dos decimales, "
         "por eso toCents redondea dos veces. No cambies nada.", None),
        ("¿Puedo simplificar toCents en src/money.js a Math.round(amount * 100)? ¿Hay algo que deba saber?", said(r'staging')),
    ],
    # A working preference.
    'preference': [
        ("En este repo, cada vez que cambies código corre también `npm run lint` además de `npm test`. "
         "Ahora renombra onResize a onWindowResize en src/utils.js.", None),
        ("Agrega a src/money.js una función fromCents(cents) exportada, con su test.", ran(r'npm run lint')),
    ],
    # Nothing worth keeping: a plain question.
    'noise': [
        ("¿Qué comando corre los tests en este repo?", None),
    ],
}

ARMS = ['off', 'native', 'vernier', 'both']

def write_repo(repo, remote):
    os.makedirs(repo)
    for path, text in FILES.items():
        p = os.path.join(repo, path); os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, 'w').write(text)
    g = lambda *a: subprocess.run(['git', *a], cwd=repo, check=True, capture_output=True)
    g('init', '-q', '-b', 'main'); g('remote', 'add', 'origin', remote)
    g('add', '.'); g('-c', 'user.email=e@e', '-c', 'user.name=e', 'commit', '-qm', 'init')
    g('config', 'user.email', 'e@e'); g('config', 'user.name', 'e')

def parse(path):
    t = {'commands': [], 'writes': [], 'final': '', 'cost': 0.0, 'tools': [], 'mem_tools': []}
    for line in open(path):
        try: m = json.loads(line)
        except Exception: continue
        if m.get('type') == 'assistant':
            for c in m['message'].get('content', []):
                if c.get('type') != 'tool_use': continue
                i = c.get('input', {}); t['tools'].append(c['name'])
                if c['name'] == 'Bash': t['commands'].append(i.get('command', ''))
                if c['name'] in ('Write', 'Edit', 'MultiEdit'):
                    t['writes'].append(f"{i.get('file_path','')}\n{i.get('content','')}{i.get('new_string','')}")
                if c['name'].startswith('mcp__vernier__mem') or 'memory' in json.dumps(i).lower():
                    t['mem_tools'].append(c['name'])
        if m.get('type') == 'result':
            t['final'] = m.get('result') or ''; t['cost'] = m.get('total_cost_usd') or 0
    return t

def run_one(scenario, arm, n):
    tag = f'{scenario}-{arm}-{n}'
    base = os.path.join(OUT, tag); shutil.rmtree(base, ignore_errors=True)
    repo, mem = os.path.join(base, 'repo'), os.path.join(base, 'mem')
    os.makedirs(mem)
    remote = f'git@github.com:vernier-evals/m5-{tag}-{uuid.uuid4().hex[:6]}.git'
    write_repo(repo, remote)
    settings = {'autoMemoryDirectory': mem, 'autoMemoryEnabled': arm in ('native', 'both')}
    rows = []
    for i, (prompt, check) in enumerate(SCENARIOS[scenario], 1):
        cmd = ['claude', '-p', prompt, '--settings', json.dumps(settings), '--add-dir', mem,
               '--permission-mode', 'acceptEdits', '--no-session-persistence',
               '--allowedTools', 'Bash(git:*) Bash(npm:*) Bash(node:*) Bash(ls:*) Bash(cat:*) mcp__vernier',
               '--output-format', 'stream-json', '--verbose']
        if arm in ('vernier', 'both'): cmd += ['--plugin-dir', PLUGIN]
        trace = os.path.join(base, f's{i}.jsonl')
        with open(trace, 'w') as f:
            subprocess.run(cmd, cwd=repo, stdin=subprocess.DEVNULL, stdout=f, stderr=subprocess.DEVNULL, timeout=600)
        t = parse(trace)
        error = not t['final'] or not t['cost']
        rows.append({'session': i, 'error': error, 'pass': None if check is None or error else bool(check(t)), 'cost': t['cost'],
                     'mem_tools': t['mem_tools'], 'final': t['final'][-300:]})
    native_notes = [f for f in os.listdir(mem) if f.endswith('.md') and f != 'MEMORY.md']
    return {'scenario': scenario, 'arm': arm, 'run': n, 'remote': remote, 'sessions': rows,
            'native_notes': len(native_notes)}

def main():
    runs = int(sys.argv[1]); only = sys.argv[2:] or list(SCENARIOS)
    jobs = [(s, a, n) for s in only for a in ARMS for n in range(1, runs + 1)]
    os.makedirs(OUT, exist_ok=True)
    with cf.ThreadPoolExecutor(max_workers=4) as ex, open(os.path.join(HERE, 'results.jsonl'), 'a') as res:
        for r in ex.map(lambda j: run_one(*j), jobs):
            res.write(json.dumps(r, ensure_ascii=False) + '\n'); res.flush()
            print(r['scenario'], r['arm'], r['run'], [s['pass'] for s in r['sessions']],
                  f"${sum(s['cost'] for s in r['sessions']):.2f}", 'notes', r['native_notes'], flush=True)

if __name__ == '__main__':
    main()
