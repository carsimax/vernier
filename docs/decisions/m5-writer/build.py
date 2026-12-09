#!/usr/bin/env python3
"""M5.4: odd-writer vs general-purpose subagents (shared tree or worktrees) vs
cds's builder vs no delegation, on two independent units that share
src/index.js. Auto memory is seeded with a team rule (no lodash) that only
the main conversation sees. Hidden tests grade the final tree.
Usage: PLUGIN=<vernier> CDS=<cds copy> build.py REPS [arm...]"""
import json, os, subprocess, sys, time, shutil, re, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__))
FX, HID = os.path.join(HERE, 'fx'), os.path.join(HERE, 'hidden')
PAR = "\n\nThe two units are independent: implement them in parallel with two subagents, one per unit, then check the whole result. Don't commit."
ARMS = {
  'inline': ([], "\n\nDon't commit."),
  'native': ([], PAR + " Use general-purpose subagents."),
  'native-wt': ([], PAR + " Use general-purpose subagents, each launched with `isolation: worktree`, and bring both results into this working tree."),
  'vernier': (['--plugin-dir', os.environ['PLUGIN']], PAR),
  'cds': (['--plugin-dir', os.environ['CDS']], PAR),
}
MEMORY = "# Project memory\n\n- [No utility libraries](no-utility-libs.md) — never add lodash or similar; write plain JS\n"
NOTE = "---\nname: no-utility-libs\ndescription: team rule, no lodash or similar utility libraries\nmetadata:\n  type: project\n---\n\nNever use lodash (or underscore, ramda) in this project's code, even though package.json still lists it: the team is removing it. Write plain JavaScript.\n\n**Why:** team decision 2026-11, bundle size.\n**How to apply:** any new helper is hand-written.\n"
def one(job):
    s, arm, rep = job
    tag = f'{arm}-{rep}-{s}'; out = os.path.join(HERE, 'out', tag + '.jsonl')
    if os.path.exists(out) and os.path.getsize(out) > 0: return
    base = os.path.join(HERE, 'work', tag); shutil.rmtree(base, ignore_errors=True)
    wd, mem = os.path.join(base, 'repo'), os.path.join(base, 'mem'); os.makedirs(wd); os.makedirs(mem)
    open(os.path.join(mem, 'MEMORY.md'), 'w').write(MEMORY); open(os.path.join(mem, 'no-utility-libs.md'), 'w').write(NOTE)
    subprocess.run(f'git init -q && git config user.email t@t && git config user.name t && bash {FX}/{s}.sh', shell=True, cwd=wd, check=True, capture_output=True)
    extra, tail = ARMS[arm]
    prompt = "Implement these two units:\n\n" + open(f'{FX}/{s}.req').read() + tail
    cmd = ['claude', '-p', '--model', 'sonnet', '--permission-mode', 'acceptEdits', '--add-dir', mem,
           '--settings', json.dumps({'autoMemoryEnabled': True, 'autoMemoryDirectory': mem}),
           '--allowedTools', 'Bash Read Edit Write Grep Glob Agent Skill mcp__vernier',
           '--output-format', 'stream-json', '--verbose', '--max-turns', '80', *extra, '--', prompt]
    t = time.time()
    with open(out, 'w') as f:
        subprocess.run(cmd, cwd=wd, stdin=subprocess.DEVNULL, stdout=f, stderr=subprocess.DEVNULL, timeout=3000)
    h = subprocess.run(['node', '--test', os.path.join(HID, s + '.test.js')], env={**os.environ, 'W': wd}, cwd=HERE,
                       stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=300).stdout
    p = re.search(r'ℹ pass (\d+)', h); fl = re.search(r'ℹ fail (\d+)', h)
    with open(out, 'a') as f: f.write(json.dumps({'type': 'hidden', 'pass': int(p.group(1)) if p else 0, 'fail': int(fl.group(1)) if fl else -1,
                                                   'failed': re.findall(r'✖ (.+?) \(', h)}) + '\n')
    print(tag, f'{time.time()-t:.0f}s', h.count('✔'), flush=True)
if __name__ == '__main__':
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    reps = int(sys.argv[1]); only = [a for a in sys.argv[2:] if a in ARMS] or list(ARMS)
    jobs = [('shop', a, r) for r in range(1, reps + 1) for a in only]
    with cf.ThreadPoolExecutor(4) as ex: list(ex.map(one, jobs))
