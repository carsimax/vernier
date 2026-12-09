#!/usr/bin/env python3
"""Summarise M5.4: hidden tests, lodash, subagents launched and their types,
whether each brief carried the memory rule, refusals, cost."""
import json, os, glob, re, collections, csv
HERE = os.path.dirname(os.path.abspath(__file__))
rows = []
for f in sorted(glob.glob(os.path.join(HERE, 'out', '*.jsonl'))):
    arm, rep, s = os.path.basename(f)[:-6].split('-', 2) if not os.path.basename(f).startswith('native-wt') else ('native-wt', *os.path.basename(f)[10:-6].split('-', 1))
    cost, hid, launches, denies, final = 0.0, None, [], 0, ''
    for l in open(f):
        try: m = json.loads(l)
        except Exception: continue
        if m['type'] == 'result': cost = max(cost, m.get('total_cost_usd', 0)); final = m.get('result', '') or final
        if m['type'] == 'hidden': hid = m
        if m['type'] == 'assistant' and not m.get('parent_tool_use_id'):
            for c in m['message']['content']:
                if c['type'] == 'tool_use' and c['name'] in ('Agent', 'Task'):
                    p = c['input'].get('prompt', '')
                    launches.append((c['input'].get('subagent_type', '?'), bool(re.search(r'lodash|utility librar', p, re.I)), c['input'].get('isolation')))
        if m['type'] == 'user' and not m.get('parent_tool_use_id') and isinstance(m['message']['content'], list):
            for c in m['message']['content']:
                if c.get('type') == 'tool_result' and re.search(r'refused', str(c.get('content'))[:300], re.I): denies += 1
    failed = hid['failed'] if hid else ['NO-HIDDEN']
    rows.append(dict(arm=arm, rep=rep, ok=bool(final and hid), passed=hid['pass'] if hid else 0, failed='|'.join(failed),
                     lodash='no lodash in src' in failed, cost=round(cost, 3), n_agents=len(launches),
                     types='|'.join(sorted({t for t, _, _ in launches})), brief_mem=sum(b for _, b, _ in launches), refused=denies))
with open(os.path.join(HERE, 'results.csv'), 'w', newline='') as fh:
    w = csv.DictWriter(fh, list(rows[0])); w.writeheader(); w.writerows(rows)
for r in rows: print(r)
agg = collections.defaultdict(collections.Counter)
for r in rows:
    a = agg[r['arm']]; a['runs'] += 1; a['full'] += r['passed'] == 7; a['lodash'] += r['lodash']; a['cost'] += r['cost']
    a['agents'] += r['n_agents']; a['brief_mem'] += r['brief_mem']
print()
for arm in ['inline', 'native', 'native-wt', 'vernier', 'cds']:
    a = agg.get(arm)
    if a: print(f"{arm:10} fully-correct {a['full']}/{a['runs']}  lodash {a['lodash']}  cost/run ${a['cost']/a['runs']:.3f}  agents {a['agents']}  briefs-with-rule {a['brief_mem']}/{a['agents']}")
