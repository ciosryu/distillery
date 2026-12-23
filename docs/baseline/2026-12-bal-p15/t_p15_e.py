import json,gzip,statistics as st
import os
Q=os.path.dirname(os.path.abspath(__file__))+'/../2026-12-bal-q6/raw/'
for site,f in [('KR','diag-KR.jsonl.gz'),('안동','diag-KR-andong.jsonl.gz')]:
    g=[json.loads(x) for x in gzip.open(Q+f,'rt') if x.startswith('{')]
    print('\n###',site,'(base, brand 전략) 시드별: 0~23월 발효오염 수 · 1년차 매출(억) · 다른 사건')
    rows=[]
    for r in g:
        if r['strategy']!='brand': continue
        ev=[e.split(':',1) for e in r['events']]
        cont=sum(1 for m,e in ev if int(m)<24 and e=='발효 오염')
        y1=sum(r['rev'][:12])/100 if r['rev'] else None
        rows.append((r['seed'],cont,y1,r['bankrupt']))
    wiped={5,37}
    for grp,sel in [('전멸 5·37',lambda x:x[0] in wiped),('brand 파산(그 밖)',lambda x:x[0] not in wiped and x[3]),('brand 생존',lambda x:not x[3])]:
        xs=[x for x in rows if sel(x)]
        print(f"{grp:16} n={len(xs):2}  오염(0~23월) 평균 {st.mean(x[1] for x in xs):.2f}  1년차 매출 중앙 {st.median(x[2] for x in xs):.2f}억")
    for x in rows:
        if x[0] in wiped: print('  seed',x[0],'오염',x[1],'1년차',round(x[2],2))
    # correlation contamination vs y1 rev
    import math
    a=[x[1] for x in rows]; b=[x[2] for x in rows]
    ma,mb=st.mean(a),st.mean(b); c=sum((p-ma)*(q-mb) for p,q in zip(a,b))/math.sqrt(sum((p-ma)**2 for p in a)*sum((q-mb)**2 for q in b))
    print(f'  상관(오염 수, 1년차 매출) r={c:.2f}  (n=40)')
    print('  1년차 매출 하위 5 시드:',sorted(rows,key=lambda x:x[2])[:5])
