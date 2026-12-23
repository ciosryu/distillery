#!/usr/bin/env python3
"""차례 2 남은 빈도 — (A) 다른 영역 eventChance(macro · taste · supply · finance) × X0-R, (B) 빠듯한 봇(X7F · D2F) × incidents.eventChance.
같은 시드 짝: A는 B0(방재 없음 · log), B는 e2 log 기록과 맞댄다.
쓰는 법: python3 ev2_pair.py [<이 측정 raw> <B0 b0> <e2 raw>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
B0 = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../2026-12-bal-b0/b0')
E2 = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, '../2026-12-bal-e2/raw')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
S = lambda g: (g.get('v') or {}).get('grade') == 'S'
BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
def vnw(g): return (g.get('v') or {}).get('nw')
print('### 0. 같은가 — 손잡이 1 · 손잡이 없음 대 기존 기록\n')
for name, ref in (('x0r-X0R-base-standard', f'{B0}/x0r-X0R-standard.txt'), ('x0r-X0R-macro1-standard', f'{B0}/x0r-X0R-standard.txt')):
    a = load(f'{R}/{name}.txt'); b = load(ref)
    print(f'- `{name}`: {sum(a[s] == b[s] for s in a)}/40 판 `#G` 글자 같음 (대조 `{os.path.relpath(ref, HERE)}`)')
def row(lab, tier, a, b):
    s0, s1 = sum(map(S, b.values())), sum(map(S, a.values()))
    k0, k1 = sum(map(BK, b.values())), sum(map(BK, a.values()))
    lost = sum(S(b[k]) and not S(a[k]) for k in a); got = sum(S(a[k]) and not S(b[k]) for k in a)
    both = [k for k in a if vnw(a[k]) is not None and vnw(b[k]) is not None]
    dv = [(vnw(a[k]) - vnw(b[k])) / 1e8 for k in both]
    de = [(a[k]['nwEnd'] - b[k]['nwEnd']) / 1e8 for k in a if 'nwEnd' in a[k] and 'nwEnd' in b[k]]
    f = lambda xs: f'{st.mean(xs):+.2f} ({t(xs):+.1f} · {len(xs)}판)' if len(xs) > 1 else '—'
    print(f'| {lab} | {tier} | {s0} → {s1} | {lost} · {got} | {k0} → {k1} | {f(dv)} | {f(de)} |')
HEAD = '| 갈래 | 규모 | S | 잃음 · 얻음 | 파산 | 판정 순자산 짝 차(억 · t · 판) | 180개월 짝 차(억 · t · 판) |\n|---|---|---|---|---|---|---|'
print('\n### A. 다른 영역 이벤트 빈도 × X0-R (기준 B0 · Normal ×1)\n'); print(HEAD)
for d, xs in (('macro', (0.7, 1.4)), ('taste', (0.8, 1.3)), ('supply', (0.5, 1.5)), ('finance', (0.5, 1.5))):
    for x in xs:
        for tier in ('standard', 'micro'):
            row(f'{d}.eventChance ×{x}', tier, load(f'{R}/x0r-X0R-{d}{x}-{tier}.txt'), load(f'{B0}/x0r-X0R-{tier}.txt'))
print('\n### B. 빠듯한 봇 × 사고 빈도 (기준 e2 `log` · ×1)\n'); print(HEAD)
for bot in ('X7F', 'D2F'):
    for x in (0.5, 1.25):
        for tier in ('standard', 'micro'):
            row(f'{bot} incidents ×{x}', tier, load(f'{R}/x0r-{bot}-inc{x}-{tier}.txt'), load(f'{E2}/x0r-{bot}-log-{tier}.txt'))
