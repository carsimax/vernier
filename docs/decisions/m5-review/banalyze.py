#!/usr/bin/env python3
"""Summarise M5.3 part 2: hidden-test pass rate, fully correct runs, cost,
subagents launched, Risk line and risk tool use, per arm and scenario."""
import json, os, glob, re, collections, csv
HERE = os.path.dirname(os.path.abspath(__file__))
rows = []
for f in sorted(glob.glob(os.path.join(HERE, 'bout', '*.jsonl'))):
    arm, rep, s = os.path.basename(f)[:-6].split('-', 2)
    cost, hid, agents, tools, last, results = 0.0, None, [], collections.Counter(), '', 0
    sess = collections.defaultdict(float)
    for l in open(f):
        try: m = json.loads(l)
        except Exception: continue
        if m['type'] == 'result':
            results += 1; sess[m.get('session_id')] = max(sess[m.get('session_id')], m.get('total_cost_usd', 0)); last = m.get('result', '') or last
        if m['type'] == 'hidden': hid = m
        if m['type'] == 'assistant':
            for c in m['message']['content']:
                if c['type'] == 'tool_use':
                    tools[c['name']] += 1
                    if c['name'] in ('Agent', 'Task'): agents.append(c['input'].get('subagent_type', '?'))
    # native: two turns resume the same session id; cost is cumulative per invocation, so sum the per-invocation maxima
    cost = sum(sess.values())
    rows.append(dict(arm=arm, rep=rep, scen=s, ok=bool(results and hid), passed=hid['pass'] if hid else 0, failed=hid['fail'] if hid else -1,
                     failed_names='|'.join(hid['failed']) if hid else '', cost=round(cost, 3), agents='|'.join(agents),
                     risk_tool=tools.get('mcp__vernier__risk_assess', 0), risk_line=bool(re.search(r'Risk:\s*(none|item|\w)', last, re.I))))
with open(os.path.join(HERE, 'bresults.csv'), 'w', newline='') as fh:
    w = csv.DictWriter(fh, list(rows[0])); w.writeheader(); w.writerows(rows)
agg = collections.defaultdict(lambda: collections.Counter())
for r in rows:
    a = agg[r['arm']]; a['runs'] += 1; a['ok'] += r['ok']; a['pass'] += r['passed']; a['tot'] += r['passed'] + max(r['failed'], 0)
    a['full'] += r['ok'] and r['failed'] == 0; a['cost'] += r['cost']; a['verifier'] += any('verif' in x or 'checker' in x for x in r['agents'].split('|'))
    a['risk_line'] += r['risk_line']
for arm in ['off', 'native', 'vernier', 'cds']:
    a = agg.get(arm)
    if not a: continue
    print(f"{arm:8} hidden {a['pass']}/{a['tot']}  fully-correct {a['full']}/{a['runs']}  cost/run ${a['cost']/a['runs']:.3f}  verifier {a['verifier']}  risk-line {a['risk_line']}  ok {a['ok']}/{a['runs']}")
print()
by = collections.defaultdict(list)
for r in rows: by[(r['scen'], r['arm'])].append(f"{r['passed']}/{r['passed']+max(r['failed'],0)}")
for s in sorted({r['scen'] for r in rows}):
    print(s.ljust(12), '  '.join(f"{a}:{','.join(by[(s, a)])}" for a in ['off', 'native', 'vernier', 'cds']))
