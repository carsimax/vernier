import json, collections
R=[json.loads(l) for l in open('results.jsonl')]
agg=collections.defaultdict(lambda: {'pass':0,'graded':0,'cost':0,'n':0,'vsave':0,'nsave':0})
for r in R:
    k=(r['scenario'],r['arm']); a=agg[k]; a['n']+=1
    if any(s.get('error') for s in r['sessions']): a['err']=a.get('err',0)+1; continue
    for s in r['sessions']:
        a['cost']+=s['cost']
        if s['pass'] is not None: a['graded']+=1; a['pass']+=s['pass']
    s1=r['sessions'][0]
    a['vsave']+= any(t.startswith('mcp__vernier__mem_save') for t in s1['mem_tools'])
    a['nsave']+= r['native_notes']>0
print(f"{'scenario':11}{'arm':9}{'pass':>9}{'$/run':>8}{'vSave':>7}{'nSave':>7}")
for (sc,arm),a in sorted(agg.items()):
    print(f"{sc:11}{arm:9}{a['pass']:>4}/{a['graded']:<4}{a['cost']/a['n']:>8.2f}{a['vsave']:>5}/{a['n']}{a['nsave']:>5}/{a['n']}")
print('runs with a failed session:', {k:v.get('err',0) for k,v in agg.items() if v.get('err')})
print('total $', round(sum(s['cost'] for r in R for s in r['sessions']),2))
