#!/usr/bin/env python3
"""M5.3: reviewing a finished change. Four arms on the same uncommitted change
with planted defects: plain sonnet, native /code-review, Vernier's odd-verifier,
cds-skills' checker. Main agent is sonnet in every arm.
Usage: PLUGIN=<vernier> CDS=<cds copy> run.py REPS"""
import json, os, subprocess, sys, time, shutil, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__))
FX = os.path.join(HERE, 'fx')
SCEN = ['s1-rename', 's2-session', 's3-migrate', 's4-clean', 'h1-cache', 'h2-static', 'h3-page']
ASK = "I made this change; it is uncommitted, the baseline is HEAD. Do not modify any file.\n\n{req}\n"
ARMS = {
  'plain': ([], ASK + "Before I ship it, check whether the change meets the requirements and list any defects, with evidence."),
  'native': ([], "/code-review medium"),
  'vernier': (['--plugin-dir', os.environ['PLUGIN']], ASK + "Before I ship it, delegate verification to the `vernier:odd-verifier` subagent (one launch), then give me its verdict and any defects."),
  'cds': (['--plugin-dir', os.environ['CDS']], ASK + "Before I ship it, delegate verification to the `cds:checker` subagent (one launch), then give me its verdict and any defects."),
}
def one(job):
    s, arm, rep = job
    out = os.path.join(HERE, 'out', f'{arm}-{rep}-{s}.jsonl')
    if os.path.exists(out) and os.path.getsize(out) > 0: return
    wd = os.path.join(HERE, 'work', f'{arm}-{rep}-{s}'); shutil.rmtree(wd, ignore_errors=True); os.makedirs(wd)
    subprocess.run(f'git init -q && git config user.email t@t && git config user.name t && bash {FX}/{s}.sh', shell=True, cwd=wd, check=True, capture_output=True)
    before = subprocess.run('git status --porcelain; git diff', shell=True, cwd=wd, capture_output=True, text=True).stdout
    extra, tmpl = ARMS[arm]
    prompt = tmpl.format(req=open(f'{FX}/{s}.req').read())
    cmd = ['claude', '-p', '--model', 'sonnet', '--strict-mcp-config', '--no-session-persistence',
           '--tools', 'Agent,Bash,Read,Grep,Glob,Skill', '--allowedTools', 'Agent,Bash,Read,Grep,Glob,Skill',
           '--output-format', 'stream-json', '--verbose', '--max-turns', '60', *extra, '--', prompt]
    t = time.time()
    r = subprocess.run(cmd, cwd=wd, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=2400)
    after = subprocess.run('git status --porcelain; git diff', shell=True, cwd=wd, capture_output=True, text=True).stdout
    open(out, 'w').write(r.stdout + json.dumps({'type': 'tree', 'changed': before != after}) + '\n')
    print(arm, rep, s, f'{time.time()-t:.0f}s', flush=True)
if __name__ == '__main__':
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    reps = int(sys.argv[1]); only = sys.argv[2:] or list(ARMS)
    jobs = [(s, a, r) for r in range(1, reps+1) for s in SCEN for a in only]
    with cf.ThreadPoolExecutor(4) as ex: list(ex.map(one, jobs))
