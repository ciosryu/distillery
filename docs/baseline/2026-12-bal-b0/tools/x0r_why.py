import json,sys,statistics as st
for f in sys.argv[1:]:
    rows=[json.loads(l[3:]) for l in open(f) if l.startswith('#G ')]
    v=[r['v'] for r in rows if r.get('v')]
    nwlow=sum(1 for x in v if x['grade']!='S' and x['nw']<x['sTarget'])
    qlow=sum(1 for x in v if x['grade']!='S' and x['q']<80)
    both=sum(1 for x in v if x['grade']!='S' and x['q']<80 and x['nw']<x['sTarget'])
    nws=sorted(x['nw']/1e8 for x in v); ratio=sorted(x['nw']/x['sTarget'] for x in v)
    nwe=sorted(r['nwEnd']/1e8 for r in rows)
    p10=nwe[len(nwe)//10]
    print(f"{f.split('/')[-1]:26s} A:nw<thr={nwlow} q<80={qlow} both={both} | verdictNW med={st.median(nws):.2f}억 ratio med={st.median(ratio):.2f} sTarget={sorted(set(x['sTarget'] for x in v))} q med={st.median(x['q'] for x in v):.1f} | nw180 med={st.median(nwe):.2f} P10={p10:.2f}")
