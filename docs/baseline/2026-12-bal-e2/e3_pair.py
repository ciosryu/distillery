#!/usr/bin/env python3
"""차례 2 예비 — 사고 이벤트 빈도(INCIDENT_CHANCE) · 방재 설비 있음(XR_FACILITY=60) 짝 비교. 기준 = B0 log(같은 시드).
쓰는 법: python3 e3_pair.py [<B0 b0 폴더> <이 폴더 raw>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
B0 = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../2026-12-bal-b0/b0')
R = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, 'raw')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def S(g): return (g.get('v') or {}).get('grade') == 'S'
def vnw(g): v = g.get('v'); return v['nw'] / 1e8 if v else None
def t(xs):
    sd = st.stdev(xs) if len(xs) > 1 else 0; return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
# 기준 확인: 지금 main X0-R log = B0 (#G 줄 글자 같음?)
for tier in ('standard', 'micro'):
    a = [l for l in open(f'{B0}/x0r-X0R-{tier}.txt', encoding='utf-8') if l.startswith('#G ')]
    b = [l for l in open(f'{R}/x0r-X0R-base-{tier}.txt', encoding='utf-8') if l.startswith('#G ')]
    print(f'기준 확인 X0-R {tier}: #G {len(b)}줄 · B0와 글자 같음 {sum(x == y for x, y in zip(a, b))}/{len(a)}')
print('\n| 봇 · 규모 | 갈래 | 고장 중앙(범위) | 생산 선 달 중앙 | S | 잃음 · 얻음 | 판정 순자산 짝 차(억 · t · 낮아진 판) | 180개월 짝 차(억 · %) | 파산 | 설비 산 달 중앙(범위) |')
print('|---|---|---|---|---|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    for tag, name in (('X0', 'X0'), ('X0R', 'X0-R')):
        base = load(f'{B0}/x0r-{tag}-{tier}.txt')
        for arm, lab in (('log', 'B0(×1)'), ('ic0.5', '사고 ×0.5'), ('ic1.25', '사고 ×1.25'), ('ic1.5', '사고 ×1.5'), ('fac60', '방재 있음')):
            d = base if arm == 'log' else load(f'{R}/x0r-{tag}-{arm}-{tier}.txt')
            n = [g['bd']['n'] for g in d.values()]; dn = [g['bd']['down'] for g in d.values()]
            s = sum(S(g) for g in d.values()); bk = sum(g.get('status') == 'bankrupt' for g in d.values())
            fac = [min(((g.get('r1') or {}).get('fac') or {}).values() or [None]) for g in d.values()] if arm == 'fac60' else []
            fac = [x for x in fac if x is not None]
            fs = f'{st.median(fac)} ({min(fac)}~{max(fac)}) · {len(fac)}판' if fac else '—'
            head = f'| {name} {tier} | {lab} | {st.median(n)} ({min(n)}~{max(n)}) | {st.median(dn)} | {s} |'
            if arm == 'log': print(f'{head} — | — | — | {bk} | — |'); continue
            lost = sum(S(base[k]) and not S(d[k]) for k in d); got = sum(S(d[k]) and not S(base[k]) for k in d)
            dv = [vnw(d[k]) - vnw(base[k]) for k in d if vnw(d[k]) is not None and vnw(base[k]) is not None]
            de = [(d[k]['nwEnd'] - base[k]['nwEnd']) / 1e8 for k in d]; me = st.mean(base[k]['nwEnd'] for k in d) / 1e8
            print(f'{head} {lost} · {got} | {st.mean(dv):+.2f} ({t(dv):+.1f} · {sum(x < 0 for x in dv)}/{len(dv)}) | {st.mean(de):+.2f} ({st.mean(de) / me * 100:+.1f}%) | {bk} | {fs} |')
