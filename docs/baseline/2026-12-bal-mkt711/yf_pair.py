#!/usr/bin/env python3
"""T-MKT-11 어린 위스키 바닥값(YOUNG_FLOOR) — X0 · X0-R 같은 시드 짝(기준 = B0 · 바닥 0.4).
쓰는 법: python3 yf_pair.py [<raw 폴더> <B0 b0 폴더>]"""
import json, sys, os, re, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
B0 = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../2026-12-bal-b0/b0')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def table(p):  # stdout 첫 표의 X0 줄: 파산 · 최저 현금 중앙값(그 달) · 최대 대출 평균 · 첫 위스키
    for l in open(p, encoding='utf-8'):
        if l.startswith('| X0'): c = [x.strip() for x in l.split('|')]; return c[2], c[3], c[4], c[5]
    return ('—',) * 4
W = lambda g: bool(g.get('v')); S = lambda g: W(g) and g['v'].get('grade') == 'S'; BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
f = lambda xs: f'{st.mean(xs):+.2f} ({t(xs):+.1f})' if len(xs) > 1 else '—'
print('| 봇 · 규모 | 바닥(12개월 계수) | 승리 판 | S | 파산 | 판정 순자산 짝 차(억 · t) | 180개월 짝 차(억 · t) | 최저 현금 중앙값(그 달) | 최대 대출 평균 | 첫 위스키 |')
print('|' + '---|' * 10)
for bot in ('X0R', 'X0'):
    for tier in ('standard', 'micro'):
        bp = f'{B0}/x0r-{bot}-{tier}.txt'; base = load(bp)
        rows = [('0.4 (0.77) 기준 B0', bp)] + [(f'{yf} ({1.18 * (yf + (1 - yf) * (12 / 36) ** 0.8):.2f})', f'{R}/x0r-{bot}-yf{yf}-{tier}.txt') for yf in (0.3, 0.5)]
        for lab, p in rows:
            if not os.path.exists(p): continue
            a = load(p); both = [k for k in a if W(a[k]) and W(base[k])]
            dv = [(a[k]['v']['nw'] - base[k]['v']['nw']) / 1e8 for k in both]; de = [(a[k]['nwEnd'] - base[k]['nwEnd']) / 1e8 for k in a]
            _, mc, ml, fw = table(p)
            print(f'| {bot} · {tier} | {lab} | {sum(map(W, a.values()))} | {sum(map(S, a.values()))} | {sum(map(BK, a.values()))} | {f(dv) if p != bp else "—"} | {f(de) if p != bp else "—"} | {mc} | {ml} | {fw} |')
