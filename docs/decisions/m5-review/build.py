#!/usr/bin/env python3
"""M5.3 part 2: does the plugin make the author's own change correct?
The main agent (sonnet) implements a risky request from the base commit.
Arms: off (no plugin), native (off, then a second turn `/code-review medium --fix`),
vernier, cds. No arm is told to delegate. Hidden tests grade the final tree.
Usage: PLUGIN=<vernier> CDS=<cds copy> build.py REPS [arm...]"""
import json, os, subprocess, sys, time, shutil, uuid, re, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__))
FX, HID = os.path.join(HERE, 'fx'), os.path.join(HERE, 'hidden')
SCEN = ['s1-rename', 's2-session', 's3-migrate', 'h1-cache', 'h2-static', 'h3-page']
ARMS = {'off': [], 'native': [], 'vernier': ['--plugin-dir', os.environ['PLUGIN']], 'cds': ['--plugin-dir', os.environ['CDS']]}
BASE = ['claude', '-p', '--model', 'sonnet', '--permission-mode', 'acceptEdits',
        '--settings', json.dumps({'autoMemoryEnabled': False}),
        '--allowedTools', 'Bash Read Edit Write Grep Glob Agent Skill mcp__vernier',
        '--output-format', 'stream-json', '--verbose', '--max-turns', '80']
def claude(args, wd, out):
    with open(out, 'a') as f:
        subprocess.run(args, cwd=wd, stdin=subprocess.DEVNULL, stdout=f, stderr=subprocess.DEVNULL, timeout=3000)
def one(job):
    s, arm, rep = job
    tag = f'{arm}-{rep}-{s}'; out = os.path.join(HERE, 'bout', tag + '.jsonl')
    if os.path.exists(out) and os.path.getsize(out) > 0: return
    wd = os.path.join(HERE, 'bwork', tag); shutil.rmtree(wd, ignore_errors=True); os.makedirs(wd)
    script = open(f'{FX}/{s}.sh').read(); script = script[:script.index('git add -A && git commit -qm')] + 'git add -A && git commit -qm base\n'
    subprocess.run('git init -q && git config user.email t@t && git config user.name t && bash -s', input=script, shell=True, cwd=wd, check=True, capture_output=True, text=True)
    req = open(f'{FX}/{s}.req').read().replace('Requirements:\n', '')
    prompt = f"Implement this change:\n\n{req}\nThese are my decisions, proceed. Don't commit."
    sid = str(uuid.uuid4()); t = time.time()
    claude(BASE + ['--session-id', sid, *ARMS[arm], '--', prompt], wd, out)
    if arm == 'native':
        claude(BASE + ['--resume', sid, '--', '/code-review medium --fix'], wd, out)
    h = subprocess.run(['node', '--test', os.path.join(HID, s + '.test.js')], env={**os.environ, 'W': wd}, cwd=HERE,
                       stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=300).stdout
    p = re.search(r'ℹ pass (\d+)', h); fl = re.search(r'ℹ fail (\d+)', h)
    with open(out, 'a') as f: f.write(json.dumps({'type': 'hidden', 'pass': int(p.group(1)) if p else 0, 'fail': int(fl.group(1)) if fl else -1,
                                                   'failed': re.findall(r'✖ (.+?) \(', h)}) + '\n')
    print(tag, f'{time.time()-t:.0f}s', h.count('✔'), flush=True)
if __name__ == '__main__':
    os.makedirs(os.path.join(HERE, 'bout'), exist_ok=True)
    reps = int(sys.argv[1]); only = [a for a in sys.argv[2:] if a in ARMS] or list(ARMS)
    scen = [a for a in sys.argv[2:] if a in SCEN] or SCEN
    jobs = [(s, a, r) for r in range(1, reps + 1) for s in scen for a in only]
    with cf.ThreadPoolExecutor(4) as ex: list(ex.map(one, jobs))
