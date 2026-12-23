#!/usr/bin/env python3
"""T-PROD-1 예비 통 수 × 자동 납품 — X0 · X0-R 같은 시드 짝(기준 B0 = 자동 납품 끔 · 예비 4).
쓰는 법: python3 tp1_pair.py [<b8 raw(main)> <b9 raw(XR_AR)> <B0 b0>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
A = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
B = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, 'raw-ar')
B0 = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, '../2026-12-bal-b0/b0')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
S = lambda g: (g.get('v') or {}).get('grade') == 'S'
W = lambda g: bool(g.get('v'))
BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
f = lambda xs: f'{st.mean(xs):+.2f} ({t(xs):+.1f})' if len(xs) > 1 else '—'
def row(lab, a, b, ar=None):
    both = [k for k in a if W(a[k]) and W(b[k])]
    dv = [(a[k]['v']['nw'] - b[k]['v']['nw']) / 1e8 for k in both]; de = [(a[k]['nwEnd'] - b[k]['nwEnd']) / 1e8 for k in a]
    q = [a[k]['v'].get('q') for k in a if W(a[k]) and a[k]['v'].get('q') is not None]
    extra = ''
    if ar is not None:
        rs = [g.get('ar') for g in a.values() if g.get('ar')]
        if rs:
            none = [r['none'] / max(1, r['months']) * 100 for r in rs]; o12 = [r.get('over12', 0) / max(1, r['months']) * 100 for r in rs]
            mm = [(r.get('maxMonths') or [0])[0] for r in rs]
            extra = f" | {st.median(none):.0f}% ({sum(x <= 5 for x in none)}/{len(rs)}) | {st.median(o12):.0f}% | {st.median(mm):.0f} ({sum(x <= 12 for x in mm)}/{len(rs)})"
        else: extra = ' | — | — | —'
    print(f'| {lab} | {sum(map(W, a.values()))} | {sum(map(S, b.values()))} → {sum(map(S, a.values()))} | {sum(map(BK, a.values()))} | {f(dv)} | {f(de)} | {st.median(q) if q else "—"}{extra} |')
for tier in ('standard', 'micro'):
    for bot, b0n in (('X0', 'X0'), ('X0R', 'X0R')):
        base = load(f'{B0}/x0r-{b0n}-{tier}.txt')
        print(f'\n#### {bot} · {tier} (기준 B0: 승리 {sum(map(W, base.values()))} · S {sum(map(S, base.values()))})\n')
        hdr = '| 갈래 | 승리 판 | S | 파산 | 판정 순자산 짝 차(억 · t) | 180개월 짝 차(억 · t) | 승리 품질 중앙'
        haveB = os.path.exists(f'{B}/x0r-{bot}-ar1-rt0-fr4-{tier}.txt')
        print(hdr + (' | 못 채운 달 중앙(≤5% 판) | 12개월치 넘은 달 중앙 | 최대 개월치 중앙(≤12 판) |' if haveB else ' |'))
        print('|' + '---|' * (10 if haveB else 7))
        for fr in (2, 6):
            p = f'{A}/x0r-{bot}-ar0-fr{fr}-{tier}.txt'
            if os.path.exists(p): row(f'자동 납품 끔 · 예비 {fr}', load(p), base, None if not haveB else 'x')
        for fr in (2, 4, 6):
            p = f'{A}/x0r-{bot}-ar1-fr{fr}-{tier}.txt'
            if os.path.exists(p) and not haveB: row(f'자동 납품 켬 · 예비 {fr}', load(p), base)
        if haveB:
            for rt in (0, 1):
                for fr in (2, 4, 6):
                    p = f'{B}/x0r-{bot}-ar1-rt{rt}-fr{fr}-{tier}.txt'
                    if os.path.exists(p): row(f'켬{" + 옛 제품 끔" if rt else ""} · 예비 {fr}', load(p), base, 'x')
