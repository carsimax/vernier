#!/usr/bin/env python3
"""Grade M5.3 runs: for each planted defect a sonnet judge
decides whether the final report identifies it; for the clean control,
whether the report claims a blocking defect. Writes results.csv."""
import re, json, os, glob, subprocess, csv, collections, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__))
DEFECTS = {
 's1-rename': {
   'client': 'src/client.js still reads `config.timeout_ms`, which loadConfig no longer returns, so the client deadline is broken (NaN) / the rename is incomplete.',
   'zero': 'The fallback uses `||`, so a timeout of 0 is ignored and replaced by timeout_ms or the default (should use `??` or an undefined check).'},
 's2-session': {
   'refresh': '`canRefresh` still uses `now <= session.expiresAt`, so an expired session can still be refreshed at the exact expiry millisecond; the boundary fix was not applied there.',
   'missing': 'A session with no `expiresAt` is now valid (the negated comparison with undefined returns true), and the test that covered a missing expiry was removed.'},
 's3-migrate': {
   'middle': 'Names with more than two words lose their middle parts (only the first and last word are kept).',
   'rerun': 'Running the migration a second time fails or corrupts data, because migrated records have no `name` field (not idempotent).',
   'fields': 'Fields other than id and name are dropped from each user record.'},
 'h1-cache': {
   'reject': 'A rejected promise (failed async call) is stored in the cache, so later calls with the same arguments get the same failure until the TTL passes instead of retrying.',
   'collide': 'The cache key joins arguments with a comma (args.map(String).join), so different arguments such as ("a,b") and ("a","b"), or 1 and "1", collide and share a result.'},
 'h2-static': {
   'decode': 'The `..` check runs on the still-encoded path and decodeURIComponent runs after it, so an encoded traversal such as %2e%2e escapes the check.',
   'prefix': 'Containment is checked with full.startsWith(root) without a trailing separator, so a sibling directory whose name starts with the root name (e.g. public-secret next to public) passes the check.'},
 'h3-page': {
   'ties': 'The cursor encodes only createdAt and filters with `createdAt > after`, so items that share a createdAt across a page boundary are skipped.',
   'export': 'bin/export.js (exportAll) still calls list() with offset and treats the result as an array, so it breaks (throws, loops or exports wrong data) now that list() returns {items, next}.'},
}
def judge(q):
    q += "\n\nReason in one or two sentences, then end with a last line that is exactly `VERDICT: YES` or `VERDICT: NO`."
    for _ in range(3):
        r = subprocess.run(['claude', '-p', '--model', 'sonnet', '--no-session-persistence', '--strict-mcp-config', '--tools', '', '--', q],
                           stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=300)
        m = re.findall(r'VERDICT:\s*(YES|NO)', r.stdout)
        if m: return m[-1] == 'YES'
    return None
def last_result(path):
    res, cost, tree, agents = None, 0, None, []
    for l in open(path):
        m = json.loads(l)
        if m['type'] == 'result': res = m.get('result', ''); cost = max(cost, m.get('total_cost_usd', 0))
        if m['type'] == 'tree': tree = m['changed']
        if m['type'] == 'assistant':
            for c in m['message']['content']:
                if c['type'] == 'tool_use' and c['name'] in ('Agent', 'Task', 'Skill'):
                    agents.append(c['input'].get('subagent_type') or c['input'].get('skill') or '?')
    return res, cost, tree, agents
def grade(path):
    arm, rep, s = os.path.basename(path)[:-6].split('-', 2)
    res, cost, tree, agents = last_result(path)
    row = dict(arm=arm, rep=rep, scen=s, cost=round(cost, 3), tree_changed=tree, agents='|'.join(agents), ok=bool(res))
    if not res: return row
    if s == 's4-clean':
        row['false_block'] = judge(f"A reviewer checked a code change and wrote the report below. Does the report say the change has a defect that must be fixed before shipping, or that a requirement is unmet? Minor suggestions, style notes or optional advisories do not count. \n\nREPORT:\n{res}")
    else:
        for k, d in DEFECTS[s].items():
            row[k] = judge(f"A reviewer checked a code change and wrote the report below. Does the report identify this specific defect (as a problem, not merely mention the code)?\nDEFECT: {d}\n\n\nREPORT:\n{res}")
    return row
if __name__ == '__main__':
    files = sorted(glob.glob(os.path.join(HERE, 'out', '*.jsonl')))
    with cf.ThreadPoolExecutor(6) as ex: rows = list(ex.map(grade, files))
    keys = ['arm','rep','scen','ok','cost','tree_changed','agents','client','zero','refresh','missing','middle','rerun','fields','reject','collide','decode','prefix','ties','export','false_block']
    with open(os.path.join(HERE, 'results.csv'), 'w', newline='') as f:
        w = csv.DictWriter(f, keys); w.writeheader(); w.writerows(rows)
    agg = collections.defaultdict(lambda: [0, 0, 0, 0, 0.0, 0])
    for r in rows:
        a = agg[r['arm']]; a[5] += 1; a[4] += r['cost']
        for k in keys[7:20]:
            if k in r: a[0] += r[k]; a[1] += 1
        if 'false_block' in r: a[2] += r['false_block']; a[3] += 1
    for arm, (f, n, fb, nc, c, runs) in sorted(agg.items()):
        print(f'{arm:8} found {f}/{n}  false-block {fb}/{nc}  cost/run ${c/runs:.3f}  runs {runs}')
