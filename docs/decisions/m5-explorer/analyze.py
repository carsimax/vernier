#!/usr/bin/env python3
"""Scores M5.2 runs: correctness by the M3 `must` strings in the final answer,
whether the named subagent ran, cost, and what the subagent handed back."""
import glob, json, os, statistics as st, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
M3 = os.environ['M3']
qs = {q['id']: q for f in ('questions.json', 'questions-ts.json') for q in json.load(open(os.path.join(M3, f)))}
WANT = {'explore': 'Explore', 'vernier': 'vernier:odd-explorer', 'cds': 'cds:explorer'}

rows = []
for f in sorted(glob.glob(os.path.join(HERE, 'out', '*.jsonl'))):
    arm, rep, qid = os.path.basename(f)[:-6].split('-', 2)
    msgs = [json.loads(l) for l in open(f) if l.strip()]
    launched, handoff, self_search = [], 0, 0
    for m in msgs:
        if m.get('parent_tool_use_id'): continue  # subagent's own messages
        if m.get('type') == 'assistant':
            for c in m['message'].get('content', []):
                if c.get('type') == 'tool_use':
                    if c['name'] == 'Agent': launched.append(c['input'].get('subagent_type'))
                    elif c['name'] in ('Grep', 'Glob', 'Read'): self_search += 1
        if m.get('type') == 'user' and isinstance(m['message'].get('content'), list):
            for c in m['message']['content']:
                if c.get('type') == 'tool_result':
                    cont = c.get('content')
                    text = cont if isinstance(cont, str) else ' '.join(x.get('text', '') for x in cont or [] if isinstance(x, dict))
                    if 'agentId' in text or len(text) > 0: handoff = max(handoff, len(text))
    results = [m for m in msgs if m.get('type') == 'result']
    res = results[-1] if results else {}
    text = res.get('result') or ''
    must = qs[qid]['must']
    score = sum(s in text for s in must) / len(must) if res else None
    rows.append(dict(arm=arm, q=qid, score=score, ok_agent=WANT[arm] in launched, launched=launched,
                     self_search=self_search, handoff=handoff, cost=max((m.get('total_cost_usd') or 0) for m in results) if results else 0,
                     secs=sum((m.get('duration_ms') or 0) for m in results) / 1000, error=not res))

by = defaultdict(list)
for r in rows: by[r['arm']].append(r)
print(f"{'arm':8}{'runs':>5}{'score':>7}{'full':>6}{'agentOK':>8}{'selfSrch':>9}{'handoffKB':>10}{'$/run':>7}{'secs':>6}{'err':>5}")
for arm in WANT:
    rs = by.get(arm, [])
    if not rs: continue
    sc = [r['score'] for r in rs if r['score'] is not None]
    print(f"{arm:8}{len(rs):>5}{st.mean(sc):>7.3f}{sum(s == 1 for s in sc):>6}{sum(r['ok_agent'] for r in rs):>8}"
          f"{st.mean(r['self_search'] for r in rs):>9.1f}{st.mean(r['handoff'] for r in rs) / 1024:>10.1f}"
          f"{st.mean(r['cost'] for r in rs):>7.3f}{st.mean(r['secs'] for r in rs):>6.0f}{sum(r['error'] for r in rs):>5}")
if '--per-q' in sys.argv:
    per = defaultdict(dict)
    for r in rows: per[r['q']].setdefault(r['arm'], []).append(r['score'])
    for q, a in per.items(): print(q, {k: [round(x or 0, 2) for x in v] for k, v in a.items()})
