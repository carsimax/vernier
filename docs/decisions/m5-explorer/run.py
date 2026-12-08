#!/usr/bin/env python3
"""M5.2: odd-explorer vs the native Explore subagent vs cds-skills' explorer.

The main agent (sonnet in every arm) gets a structural question about a real
repository and is told to delegate it to one subagent, then report the answer.
Questions and checked answers come from the M3 spike. The repositories are
clones at the M3 commits, so no arm writes into reference/.
Usage: PLUGIN=<vernier> CDS=<cds copy> M3=<m3-search-spike dir> run.py REPS
"""
import json, os, subprocess, sys, time, concurrent.futures as cf

HERE = os.path.dirname(os.path.abspath(__file__))
M3 = os.environ['M3']
ARMS = {
    'explore': ('Explore', []),
    'vernier': ('vernier:odd-explorer', ['--plugin-dir', os.environ['PLUGIN']]),
    'cds': ('cds:explorer', ['--plugin-dir', os.environ['CDS']]),
}
SETS = [('questions.json', 'gentle-ai'), ('questions-ts.json', 'gentle-shell')]

def jobs(reps):
    for f, repo in SETS:
        for q in json.load(open(os.path.join(M3, f))):
            if not q.get('must'): continue
            for arm in ARMS:
                for r in range(1, reps + 1):
                    yield q, repo, arm, r

def one(job):
    q, repo, arm, rep = job
    out = os.path.join(HERE, 'out', f"{arm}-{rep}-{q['id']}.jsonl")
    if os.path.exists(out) and os.path.getsize(out) > 0: return
    agent, extra = ARMS[arm]
    prompt = (f"Delegate this question to the `{agent}` subagent (one launch, subagent_type `{agent}`), "
              f"then give me its answer. Do not search the code yourself.\n\nQuestion: {q['q']}\n"
              "Answer from the code with path:line evidence; be complete and exact.")
    cmd = ['claude', '-p', '--model', 'sonnet', '--tools', 'Agent,Grep,Glob,Read', '--allowedTools', 'Agent,Grep,Glob,Read',
           '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence',
           '--output-format', 'stream-json', '--verbose', '--max-turns', '30', *extra, '--', prompt]
    t = time.time()
    r = subprocess.run(cmd, cwd=os.path.join(HERE, repo), stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=1200)
    open(out, 'w').write(r.stdout)
    print(arm, rep, q['id'], f'{time.time() - t:.0f}s', flush=True)

if __name__ == '__main__':
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(one, list(jobs(int(sys.argv[1])))))
