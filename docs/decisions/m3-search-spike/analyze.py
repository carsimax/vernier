import json, glob, os, re, sys, statistics as st
from collections import defaultdict, Counter
HERE = os.path.dirname(os.path.abspath(__file__))
qs = {q['id']: q for f in ('questions.json', 'questions-ts.json') for q in json.load(open(f'{HERE}/{f}'))}
only = os.environ.get('ONLY', '')
model = sys.argv[1] if len(sys.argv) > 1 else 'haiku'
rows = []
for f in sorted(glob.glob(f'{HERE}/out/*-{model}-*.jsonl')):
    arm, _, rep, qid = os.path.basename(f)[:-6].split('-', 3)
    if only and not qid.startswith(only): continue
    msgs = [json.loads(l) for l in open(f) if l.strip()]
    tools = Counter(); result_chars = 0; ctx = []
    for m in msgs:
        if m.get('type') == 'assistant':
            u = m['message'].get('usage', {})
            ctx.append(u.get('input_tokens', 0) + u.get('cache_read_input_tokens', 0) + u.get('cache_creation_input_tokens', 0))
            for c in m['message'].get('content', []):
                if c.get('type') == 'tool_use': tools[c['name']] += 1
        if m.get('type') == 'user':
            for c in m['message'].get('content', []) if isinstance(m['message'].get('content'), list) else []:
                if c.get('type') == 'tool_result':
                    cont = c.get('content')
                    result_chars += len(cont if isinstance(cont, str) else json.dumps(cont))
    res = next((m for m in msgs if m.get('type') == 'result'), {})
    text = res.get('result', '') or ''
    q = qs[qid]
    must = q.get('must', [])
    hit = sum(1 for s in must if s in text)
    bad = [s for s in q.get('mustNot', []) if s in text]
    score = (hit / len(must) if must else None)
    if bad and score is not None: score = 0.0
    rows.append(dict(arm=arm, rep=rep, q=qid, score=score, calls=sum(tools.values()), tools=dict(tools),
                     result_kb=result_chars / 1024, grown=(max(ctx) - ctx[0]) if ctx else 0, peak=max(ctx) if ctx else 0,
                     out=res.get('usage', {}).get('output_tokens', 0), cost=res.get('total_cost_usd', 0), secs=res.get('duration_ms', 0) / 1000,
                     turns=res.get('num_turns'), text=text))
by = defaultdict(list)
for r in rows: by[(r['q'], r['arm'])].append(r)
print(f"{'question':18} {'arm':8} {'score':>6} {'calls':>5} {'resKB':>6} {'grownK':>7} {'outK':>5} {'cost$':>6} {'secs':>5}")
for q in qs:
    for arm in ('baseline', 'guided'):
        rs = by.get((q, arm), [])
        if not rs: continue
        sc = [r['score'] for r in rs if r['score'] is not None]
        m = lambda k: st.mean(r[k] for r in rs)
        print(f"{q:18} {arm:8} {(st.mean(sc) if sc else float('nan')):6.2f} {m('calls'):5.1f} {m('result_kb'):6.1f} {m('grown')/1000:7.1f} {m('out')/1000:5.1f} {m('cost'):6.3f} {m('secs'):5.0f}")
print()
for arm in ('baseline', 'guided'):
    rs = [r for r in rows if r['arm'] == arm]
    if not rs: continue
    sc = [r['score'] for r in rs if r['score'] is not None]
    tot = Counter()
    for r in rs: tot.update(r['tools'])
    print(f"{arm:8} runs={len(rs)} score={st.mean(sc):.3f} calls={st.mean(r['calls'] for r in rs):.1f} resultKB={st.mean(r['result_kb'] for r in rs):.1f} grownK={st.mean(r['grown'] for r in rs)/1000:.1f} cost=${sum(r['cost'] for r in rs):.2f} secs={st.mean(r['secs'] for r in rs):.0f} tools={dict(tot)}")
if '--text' in sys.argv:
    for r in rows:
        if r['q'] == sys.argv[-1]: print('\n=====', r['arm'], r['rep'], r['score'], '\n', r['text'][:1500])
