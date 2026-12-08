import json,sys,math,statistics as st
def load(f): return {r['seed']:r for r in (json.loads(l[3:]) for l in open(f) if l.startswith('#G '))}
import os; S=os.environ.get('B0DIR', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for name in ['X0-standard','X0-micro','X0R-standard','X0R-micro']:
    a=load(f'{S}/b0c/x0r-{name}.txt'); b=load(f'{S}/b0/x0r-{name}.txt')
    seeds=sorted(set(a)&set(b))
    g=lambda r:(r.get('v') or {}).get('grade')
    sa=sum(g(a[s])=='S' for s in seeds); sb=sum(g(b[s])=='S' for s in seeds)
    lost=[s for s in seeds if g(a[s])=='S' and g(b[s])!='S']; gained=[s for s in seeds if g(a[s])!='S' and g(b[s])=='S']
    dv=[((b[s].get('v') or {}).get('nw',0)-(a[s].get('v') or {}).get('nw',0))/1e8 for s in seeds if a[s].get('v') and b[s].get('v')]
    de=[(b[s]['nwEnd']-a[s]['nwEnd'])/1e8 for s in seeds]
    m=st.mean(dv); sd=st.stdev(dv); t=m/(sd/math.sqrt(len(dv))) if sd else float('inf')
    me=st.mean(de); sde=st.stdev(de); te=me/(sde/math.sqrt(len(de))) if sde else float('inf')
    print(f"{name:14s} S 전(fe31a0c) {sa} → 후(a8384d3) {sb} | 잃은 시드 {len(lost)} {lost} · 얻은 {len(gained)} {gained} | 판정 순자산 짝차 평균 {m:+.2f}억 (t {t:.1f}, 줄어든 시드 {sum(x<0 for x in dv)}/{len(dv)}) | 180개월 짝차 {me:+.2f}억 (t {te:.1f}) | 승리달 전 {sorted(set((a[s].get('v') or {}).get('month') for s in seeds))} 후 {sorted(set((b[s].get('v') or {}).get('month') for s in seeds))}")
