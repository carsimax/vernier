# Runs the review spike of docs/decisions/m4-review-spike.md.
# Usage: python3 run.py <round 1|2|3> <fixture,...> <arm,...> <runs>
#   round 1: pagination,lockout,split   round 2: cache,debounce,traversal,defaults   round 3: orders
#   arms: plain (a review asked for in words), codereview (/code-review medium), verifier (vernier:odd-verifier)
# Each run builds a fresh fixture under work/ and writes Claude Code's JSON result under out<round>/.
# Whether a report names each seeded bug was judged by reading it; results.csv holds those verdicts.
import json, os, subprocess, sys, time, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__))
PLUGIN = os.path.join(HERE, '../../../plugins/vernier')
RISK = {'lockout': 'Risk: item 2 (security: login lockout). ', 'split': 'Risk: item 1 (data: money amounts). '}
PROMPTS = {
    'plain': 'Review the staged change in this repository (git diff HEAD) for bugs. Report each bug with path:line and a failing input.',
    'codereview': '/code-review medium',
    'verifier': 'Launch the vernier:odd-verifier agent to verify the staged change. {risk}Requirements: {req}. Baseline: HEAD. Tests: npm test. Then report its verdict to me.',
}
round_, fixtures, arms, reps = sys.argv[1], sys.argv[2].split(','), sys.argv[3].split(','), int(sys.argv[4])
os.makedirs(f'{HERE}/out{round_}', exist_ok=True)

def one(job):
    name, arm, rep = job
    out = f'{HERE}/out{round_}/{arm}-{name}-{rep}.json'
    if os.path.exists(out) and os.path.getsize(out) > 0:
        return
    work = f'{HERE}/work/r{round_}-{arm}-{name}-{rep}'
    subprocess.run(['rm', '-rf', work])
    subprocess.run([f'{HERE}/round{round_}-fixtures.sh', name, work], check=True, capture_output=True)
    req = f'odd/tasks/{name}.md' if round_ == '1' else 'the request in REQUEST.txt'
    cmd = ['claude', '-p', '--strict-mcp-config', '--output-format', 'json', '--no-session-persistence',
           '--allowedTools', 'Read,Grep,Glob,Bash,Agent,Skill']
    if arm == 'verifier':
        cmd += ['--plugin-dir', PLUGIN]
    cmd += ['--', PROMPTS[arm].format(risk=RISK.get(name, ''), req=req)]
    t = time.time()
    r = subprocess.run(cmd, cwd=work, capture_output=True, text=True, timeout=1500)
    open(out, 'w').write(r.stdout or json.dumps({'error': r.stderr[-2000:]}))
    print(arm, name, rep, f'{time.time() - t:.0f}s', flush=True)

jobs = [(n, a, r) for r in range(1, reps + 1) for n in fixtures for a in arms]
with cf.ThreadPoolExecutor(6) as ex:
    list(ex.map(one, jobs))
