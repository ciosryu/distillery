# M6 보고 — 시드별 180개월 게임 순자산 1위(비교군: R1 X0 · R2 X0-R · R5 X13F · R6 X22F · R7 X7F · R8 D1F · D2F)
# R1 · R2는 b0/x0r-*.txt의 #G nwEnd, 나머지는 b0d/perseed-*.txt(PERSEED=1 표). 파산 판은 꼴찌(bal-plan §2 순위 기준)
import json,os,re,sys,collections
D=os.environ.get('B0DIR', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for tier in ['standard','micro']:
    nw={}; dead={}
    for k,f in [('X0','x0r-X0'),('X0-R','x0r-X0R')]:
        rows=[json.loads(l[3:]) for l in open(f'{D}/b0/{f}-{tier}.txt') if l.startswith('#G ')]
        rows.sort(key=lambda r:r['seed'])
        nw[k]=[r['nwEnd'] for r in rows]; dead[k]=[r.get('status')=='bankrupt' for r in rows]
    for pf in ['perseed','perseedX']:  # perseed = DV 묶음(D1F · D2F) · perseedX = X13F · X22F · X7F (DV=1이면 D 묶음만 돈다)
      t=open(f'{D}/b0d/{pf}-{tier}.txt').read()
      sec=t.split('| 정책 | 시드별 판 끝 순자산')[1]
      for line in sec.splitlines()[2:]:
        if not line.startswith('| '): break
        c=[x.strip() for x in line.strip('|').split('|')]
        nw[c[0].split(' ')[0]]=[float(x)*1e8 for x in c[1].split(' · ')]
    # 파산 여부: P8 표에는 시드별 파산 칸이 없다 → 파산한 달의 순자산으로 둔다(대부분 음수 · 낮음). 이 근사는 README에 적는다
    n=len(nw['X0']); win=collections.Counter()
    for i in range(n):
        best=max(nw, key=lambda k:(not dead.get(k,[False]*n)[i], nw[k][i]))
        win[best]+=1
    print(tier, dict(win.most_common()), '| 시드 수', n, '| 봇', list(nw))
