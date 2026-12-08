# k 예비 측정 짝 비교 — 기준(k=1) = ../2026-12-bal-b0의 b0/x0r-* · b0d/perseedX-*, 비교 = raw/의 x0r-*-k<k>.txt · p8-X7F-*-k<k>.txt
# 쓰는 법: python3 pairk.py  (인자를 주면 그 폴더를 비교로 쓴다)
import json,sys,math,os,statistics as st
H=os.path.dirname(os.path.abspath(__file__)); D=os.path.join(os.path.dirname(H),'2026-12-bal-b0'); K=sys.argv[1] if len(sys.argv)>1 else os.path.join(H,'raw')
def load(f): return {r['seed']:r for r in (json.loads(l[3:]) for l in open(f) if l.startswith('#G '))}
def t(xs):
    sd=st.stdev(xs); return st.mean(xs)/(sd/math.sqrt(len(xs))) if sd else float('inf')
for k in ['1.5','2']:
  for bot in ['X0','X0R']:
    for tier in ['standard','micro']:
      a=load(f'{D}/b0/x0r-{bot}-{tier}.txt'); b=load(f'{K}/x0r-{bot}-{tier}-k{k}.txt')
      g=lambda r:(r.get('v') or {}).get('grade')
      sa=sum(g(a[s])=='S' for s in a); sb=sum(g(b[s])=='S' for s in b)
      lost=sum(1 for s in a if g(a[s])=='S' and g(b[s])!='S'); gain=sum(1 for s in a if g(a[s])!='S' and g(b[s])=='S')
      bk=lambda R:sum(1 for r in R.values() if r.get('status')=='bankrupt')
      d=[(b[s]['nwEnd']-a[s]['nwEnd'])/1e8 for s in a]; dv=[(b[s]['v']['nw']-a[s]['v']['nw'])/1e8 for s in a if a[s].get('v') and b[s].get('v')]
      print(f"k{k} {bot:4s} {tier:8s} S {sa}→{sb} (잃음 {lost} · 얻음 {gain}) | 파산 {bk(a)}→{bk(b)} | 판정 순자산 짝차 {st.mean(dv):+.2f}억 t {t(dv):.1f} | 180 짝차 {st.mean(d):+.2f}억 ({st.mean(d)/st.mean([a[s]['nwEnd']/1e8 for s in a])*100:+.1f}%) t {t(d):.1f} · 줄어든 시드 {sum(x<0 for x in d)}/40")
  for tier in ['standard','micro']:
    def per(f):
      txt=open(f).read().split('| 정책 | 시드별 판 끝 순자산')[1]
      for line in txt.splitlines()[2:]:
        if line.startswith('| X7F'): return [float(x) for x in line.split('|')[2].split(' · ')]
    a=per(f'{D}/b0d/perseedX-{tier}.txt'); b=per(f'{K}/p8-X7F-{tier}-k{k}.txt')
    d=[y-x for x,y in zip(a,b)]
    print(f"k{k} X7F  {tier:8s} 180 짝차 {st.mean(d):+.2f}억 t {t(d):.1f} · 늘어난 시드 {sum(x>0 for x in d)}/40")
