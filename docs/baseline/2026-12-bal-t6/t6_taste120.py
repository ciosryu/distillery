#!/usr/bin/env python3
"""차례 6 취향 굳히기(PM 청 · 읽는 법 미리 고정): 표준 X0-R × 취향 Easy · Hard + Normal × 시드 1 ~ 120.
판정: 확인 시드 41 ~ 120(80판)만으로 Easy − Normal이 |t| ≥ 2로 음이면 「섬」, 아니면 「안 섬(효과 작음)」.
시드 1 ~ 80은 raw80과 #G 줄이 같아야 한다(재현). 1 ~ 40은 고른 시드라 판정에 쓰지 않고 보고만.
쓰는 법: python3 t6_taste120.py"""
import json, os, statistics as st, math, hashlib
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, 'raw120'); R80 = os.path.join(H, 'raw80')
def lines(p): return [l for l in open(p, encoding='utf-8') if l.startswith('#G ')]
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in lines(p)}
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
D = {}
print('## 재현 · 해시')
for k in ('normal', 'tasteE', 'tasteH'):
    p = f'{R}/x0r-X0R-{k}-standard-120.txt'; D[k] = load(p); o = load(f'{R80}/x0r-X0R-{k}-standard-80.txt')
    same = all(json.dumps(D[k][s], sort_keys=True) == json.dumps(o[s], sort_keys=True) for s in o)
    print(f"- {k}: 시드 1 ~ 80 = raw80 {'같음' if same else '다름'} · 파산 {sum(g.get('status') == 'bankrupt' for g in D[k].values())} · #G sha256 `{hashlib.sha256(''.join(lines(p)).encode()).hexdigest()[:16]}`")
print()
print('| 짝 | 시드 | 짝 차(억 · t) | 양수 판 | 읽기 |'); print('|---|---|---|---|---|')
N, E, Hd = D['normal'], D['tasteE'], D['tasteH']
for nm, A, B in (('Easy − N', E, N), ('Hard − N', Hd, N), ('Hard − Easy(보고)', Hd, E)):
    for lab, ss in (('81 ~ 120', range(81, 121)), ('41 ~ 120(판정)', range(41, 121)), ('1 ~ 120(보고)', range(1, 121))):
        d = [(A[s]['nwEnd'] - B[s]['nwEnd']) / 1e8 for s in ss]; m, tt = st.mean(d), t(d); rd = '—'
        if lab.startswith('41') and nm == 'Easy − N': rd = '**섬**' if (m < 0 and abs(tt) >= 2) else '**안 섬(효과 작음)**'
        print(f'| {nm} | {lab} | {m:+.2f} ({tt:+.2f}) | {sum(x > 0 for x in d)} / {len(d)} | {rd} |')
