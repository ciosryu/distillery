# P8 METRICS 출력에서 봇별 핵심 칸만 뽑는다
import sys,re
def cells(l): return [c.strip() for c in l.strip().strip('|').split('|')]
for f in sys.argv[1:]:
    L=open(f).read().splitlines()
    out={}
    hdr=None
    for l in L:
        if l.startswith('| 정책'): hdr=cells(l); continue
        if l.startswith('|---') or not l.startswith('| ') or hdr is None: continue
        c=cells(l); name=c[0].split(' ')[0]
        d=out.setdefault(name,{})
        for h,v in zip(hdr[1:],c[1:]):
            if h.startswith('파산 (게임'): d['bk']=v
            elif h=='최대 대출 잔액 평균': d['loan']=v
            elif h.startswith('승리 (95%'): d['win']=v
            elif h.startswith('승리 달 중앙'): d['wm']=v
            elif h.startswith('관측 종료 · 적격 있음'): d['nolaunch']=v
            elif h.startswith('등급 S/A'): d['grade']=v
            elif h.startswith('순자산 평균(전 판)'): d['nw']=v
    print('==',f.split('/')[-1])
    for k,d in out.items(): print(f"  {k:5s} 파산 {d.get('bk')} | 승리 {d.get('win')} 달 {d.get('wm')} | 출고실패 {d.get('nolaunch')} | 등급 {d.get('grade')} | 순자산 평균·중앙·P10·하위20 {d.get('nw')} | 최대대출 {d.get('loan')}")
