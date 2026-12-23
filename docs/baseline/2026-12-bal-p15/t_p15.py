import json, gzip, sys, statistics as st
from collections import defaultdict
import os
H=os.path.dirname(os.path.abspath(__file__))
S=H+'/raw/'
Q=H+'/../2026-12-bal-q6/raw/'
def load(p):
    o=gzip.open(p,'rt') if p.endswith('.gz') else open(p)
    return [json.loads(x) for x in o if x.startswith('{')]
STR=['brand','hybrid','expand','site','grain']
conds={'KR':[('base',Q+'diag-KR.jsonl.gz'),('loose',S+'diag-lean-loose-KR.jsonl.gz'),('strict',S+'diag-lean-strict-KR.jsonl.gz'),
             ('8억off',S+'diag-cash8-off-KR.jsonl.gz'),('8억loose',S+'diag-cash8-loose-KR.jsonl.gz'),('8억strict',S+'diag-cash8-strict-KR.jsonl.gz')],
       '안동':[('base',Q+'diag-KR-andong.jsonl.gz'),('loose',S+'diag-lean-loose-KR-andong.jsonl.gz'),('strict',S+'diag-lean-strict-KR-andong.jsonl.gz'),
             ('8억off',S+'diag-cash8-off-KR-andong.jsonl.gz'),('8억loose',S+'diag-cash8-loose-KR-andong.jsonl.gz'),('8억strict',S+'diag-cash8-strict-KR-andong.jsonl.gz')]}
D={}
for site,cl in conds.items():
    print(f'\n### {site}')
    print('cond      | '+' | '.join(f'{s:>6}' for s in STR)+' | 전멸시드 | 시드5 생존 | 시드37 생존 | 생존판 현금−대출 중앙(억)| lean월 중앙(비grain)')
    for name,p in cl:
        g=load(p); D[(site,name)]=g
        by={(r['strategy'],r['seed']):r for r in g}
        SS=[x for x in STR if any(r['strategy']==x for r in g)]
        bk={s:(sum(by[(s,i)]['bankrupt'] for i in range(1,41)) if s in SS else '-') for s in STR}
        wiped=[i for i in range(1,41) if all(by[(s,i)]['bankrupt'] for s in SS)]
        surv=lambda i:[s for s in SS if not by[(s,i)]['bankrupt']]
        w=[(r['worth']['cash']-r['worth']['loans'])/100 for r in g if not r['bankrupt']]
        wm=st.median(w) if w else None
        lm=[r.get('leanMonths',0) for r in g if r['strategy']!='grain']
        print(f"{name:9} | "+' | '.join(f'{bk[s]:>6}' for s in STR)+f" | {wiped} | {surv(5)} | {surv(37)} | {wm and round(wm,1)} | {st.median(lm) if lm else '-'}")
# 40-seed effect KR: per-seed per-strategy transitions base->cond
print('\n### KR 40시드 전이 (base→cond): 살던 판이 죽음 / 죽던 판이 삶')
for site in ['KR','안동']:
  b={(r['strategy'],r['seed']):r['bankrupt'] for r in D[(site,'base')]}
  for name in ['loose','strict','8억off','8억loose','8억strict']:
    c={(r['strategy'],r['seed']):r['bankrupt'] for r in D[(site,name)]}
    die=sum(1 for k in b if k in c and not b[k] and c[k]); live=sum(1 for k in b if k in c and b[k] and not c[k])
    print(site,name,'살→죽',die,'죽→살',live)
# stdout: 생존판 순자산 평균(스크립트) per strategy + 1위(시가)
import re
txt={'KR':{'base':Q+'sbx-KR.txt','loose':S+'lean-loose-KR.txt','strict':S+'lean-strict-KR.txt','8억off':S+'cash8-off-KR.txt','8억loose':S+'cash8-loose-KR.txt','8억strict':S+'cash8-strict-KR.txt'},
     '안동':{'base':Q+'sbx-KR-andong.txt','loose':S+'lean-loose-KR-andong.txt','strict':S+'lean-strict-KR-andong.txt','8억off':S+'cash8-off-KR-andong.txt','8억loose':S+'cash8-loose-KR-andong.txt','8억strict':S+'cash8-strict-KR-andong.txt'}}
print('\n### 생존 판 순자산 평균(억, stdout) · 1위 분포(시가)')
for site,m in txt.items():
    for name,p in m.items():
        t=open(p).read()
        nw={mm.group(1):mm.group(2) for mm in re.finditer(r'^(\w+)\s+\| 파산 \d+/40 \| 순자산\(120m\) 평균 ([\d.]+)억',t,re.M)}
        top=re.search(r'시드별 1위 분포\(시가 평가\): (.*)',t).group(1)
        print(f"{site} {name:9} "+' · '.join(f'{k} {v}' for k,v in nw.items())+f"  | 1위: {top}")
