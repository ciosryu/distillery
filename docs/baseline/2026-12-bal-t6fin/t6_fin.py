#!/usr/bin/env python3
"""차례 6 금융 분해 — X0RD 표준 금융만 Hard(13 / 40)를 손잡이 하나씩(KNOB_CAND) · + 금융만 Hard × X0-R 표준 · 40시드 (판정 아님).
쓰는 법: python3 t6_fin.py [<raw> <t6pre 폴더>]"""
import json, os, sys, statistics as st, math
H = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, 'raw')
P = sys.argv[2] if len(sys.argv) > 2 else os.path.join(H, '../2026-12-bal-t6pre')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
N = load(f'{P}/../2026-12-bal-t5/raw/x0r-X0RD-standard.txt'); F = load(f'{P}/split/x0r-X0RD-hfinance-standard.txt')
fb = {k for k, g in F.items() if BK(g)}; nb = sum(map(BK, N.values()))
print('## X0RD 표준 — 금융 손잡이 하나씩 Hard(나머지 금융 손잡이 · 다른 영역 Normal) · 40시드')
print('| 손잡이(Hard 값) | 파산 | 승리 도달 | 파산 달 | 180개월 순자산 짝 차(Normal 대비 · 억 · t) | 금융만 Hard 파산 판과 겹침 |')
print('|---|---|---|---|---|---|')
rows = [('Normal', N)] + [(f'{k} ({v})', load(f'{R}/x0r-X0RD-fin-{k}-standard.txt')) for k, v in
        (('loanLimit', 0.85), ('loanRate', 1.25), ('loanGrace', 0.5), ('laborMul', 1.1), ('wageDrift', '×2'), ('eventChance', 1.5))] + [('금융만 Hard(전부)', F)]
sm = 0; un = set()
for name, a in rows:
    bk = sorted(g.get('endMonth') for g in a.values() if BK(g)); bs = {k for k, g in a.items() if BK(g)}
    dd = [(a[k]['nwEnd'] - N[k]['nwEnd']) / 1e8 for k in N]
    single = name not in ('Normal', '금융만 Hard(전부)')
    if single: sm += len(bk) - nb; un |= bs
    print(f"| {name} | {len(bk)} | {sum(map(W, a.values()))} | {bk if bk else '—'} | {'—' if name == 'Normal' else f'{st.mean(dd):+.2f} ({t(dd):+.1f})'} | {f'{len(bs & fb)} / {len(bs)}' if single else '—'} |")
print(f'- 손잡이 단독 파산 증가분의 합(Normal {nb} 기준) = {sm:+d} · 단독 파산 판 합집합 {len(un)}판 · 금융만 Hard = {len(fb)}판(증가 {len(fb) - nb:+d}) → 차이 {len(fb) - nb - sm:+d}')
print()
X = load(f'{R}/x0r-X0R-hfinance-standard.txt'); XH = load(f'{P}/raw/x0r-X0R-hard-standard.txt'); XN = load(f'{P}/../2026-12-bal-t5/raw/x0r-X0R-standard.txt')
print('## X0-R 표준 — 금융만 Hard')
print('| 갈래 | 파산 | 파산 시드 · 달 | 승리 도달 | 180개월 짝 차(Normal 대비 · 억 · t) |')
print('|---|---|---|---|---|')
for name, a in (('Normal', XN), ('금융만 Hard', X), ('Hard 전체', XH)):
    bk = sorted((k, g.get('endMonth')) for k, g in a.items() if BK(g)); dd = [(a[k]['nwEnd'] - XN[k]['nwEnd']) / 1e8 for k in XN]
    print(f"| {name} | {len(bk)} | {bk if bk else '—'} | {sum(map(W, a.values()))} | {'—' if name == 'Normal' else f'{st.mean(dd):+.2f} ({t(dd):+.1f})'} |")
print()
C = os.path.join(H, 'check')
print('## 확인 3잡(X0RD 표준 · DIFF=custom:222223 + KNOB_CAND) — 묶음별')
print('| 갈래 | 파산 | 파산 달 | 승리 도달 | 180개월 짝 차(Normal 대비 · 억 · t) | sha256(파일 전체) |')
print('|---|---|---|---|---|---|')
import hashlib
for name, f in (('fin-all(금융 10개 Hard = 금융만 Hard와 같아야)', 'fin-all'), ('loans3(한도 · 금리 · 거치만 Hard)', 'fin-loans3'), ('labor2(인건비 · 임금 상승만 Hard)', 'fin-labor2')):
    p = f'{C}/x0r-X0RD-{f}-standard.txt'; a = load(p); bk = sorted(g.get('endMonth') for g in a.values() if BK(g))
    dd = [(a[k]['nwEnd'] - N[k]['nwEnd']) / 1e8 for k in N]
    print(f"| {name} | {len(bk)} | {bk if bk else '—'} | {sum(map(W, a.values()))} | {st.mean(dd):+.2f} ({t(dd):+.1f}) | `{hashlib.sha256(open(p, 'rb').read()).hexdigest()[:16]}…` |")
