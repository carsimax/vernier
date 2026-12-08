import json, subprocess, sys, os, concurrent.futures as cf, time
# Usage: [ROOT=<repo>] [QS=questions-ts.json] python3 run.py <baseline|guided> <haiku|sonnet> <rep>
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('ROOT', os.path.join(HERE, '../../../reference/gentle-ai'))
qs = json.load(open(f"{HERE}/{os.environ.get('QS', 'questions.json')}"))
arm, model, rep = sys.argv[1], sys.argv[2], sys.argv[3]
guid = open(f'{HERE}/guidance.md').read()
os.makedirs(f'{HERE}/out', exist_ok=True)
def one(q):
    out = f'{HERE}/out/{arm}-{model}-{rep}-{q["id"]}.jsonl'
    if os.path.exists(out) and os.path.getsize(out) > 0: return
    cmd = ['claude', '-p', '--model', model, '--tools', 'Grep,Glob,Read', '--allowedTools', 'Grep,Glob,Read',
           '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence',
           '--output-format', 'stream-json', '--verbose', '--max-turns', '60']
    if arm == 'guided': cmd += ['--append-system-prompt', guid]
    cmd += ['--', q['q'] + '\nAnswer from the code with path:line evidence; be complete and exact.']
    t = time.time()
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=900)
    open(out, 'w').write(r.stdout)
    print(arm, model, rep, q['id'], f'{time.time()-t:.0f}s', flush=True)
with cf.ThreadPoolExecutor(5) as ex: list(ex.map(one, qs))
