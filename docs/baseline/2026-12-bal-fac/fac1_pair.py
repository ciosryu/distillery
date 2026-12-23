#!/usr/bin/env python3
"""방재 설비 하나씩(XR_FACILITY=60:<id>) 대 B0(없음) · 4종(fac60) — X0-R 같은 시드 짝.
쓰는 법: python3 fac1_pair.py [<B0 b0 폴더> <e2 raw 폴더> <이 측정 raw 폴더>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
B0 = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../2026-12-bal-b0/b0')
E2 = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../2026-12-bal-e2/raw')
R = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, 'raw')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
S = lambda g: (g.get('v') or {}).get('grade') == 'S'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
print('| 규모 | 갈래(값 · 월 유지비) | 산 달 중앙(범위) | 증류기 정지 달(고장 · 폭설 · 지진) 중앙 · 합 | S | 잃음 · 얻음 | 판정 순자산 짝 차(억 · t · 낮아진 판) | 180개월 짝 차(억 · t · 낮아진 판) |')
print('|---|---|---|---|---|---|---|---|')
ARMS = [('none', '없음(B0)'), ('storm', '침수(0.6억 · 20만)'), ('snow', '폭설(0.4억 · 10만)'), ('heating', '한파(0.35억 · 30만)'), ('dehumid', '곰팡이(0.45억 · 40만)'), ('all', '4종(1.8억 · 100만)')]
for tier in ('standard', 'micro'):
    base = load(f'{B0}/x0r-X0R-{tier}.txt')
    for arm, lab in ARMS:
        d = base if arm == 'none' else load(f'{E2}/x0r-X0R-fac60-{tier}.txt') if arm == 'all' else load(f'{R}/x0r-X0R-fac-{arm}-{tier}.txt')
        dn = [g['bd']['down'] for g in d.values()]; s = sum(S(g) for g in d.values())
        fm = [min((((g.get('r1') or {}).get('fac')) or {}).values() or [999]) for g in d.values()]; fm = [x for x in fm if x != 999]
        fs = f'{st.median(fm)} ({min(fm)}~{max(fm)})' if fm else '—'
        head = f'| {tier} | {lab} | {fs} | {st.median(dn)} · {sum(dn)} | {s} |'
        if arm == 'none': print(f'{head} — | — | — |'); continue
        lost = sum(S(base[k]) and not S(d[k]) for k in d); got = sum(S(d[k]) and not S(base[k]) for k in d)
        dv = [(d[k]['v']['nw'] - base[k]['v']['nw']) / 1e8 for k in d]; de = [(d[k]['nwEnd'] - base[k]['nwEnd']) / 1e8 for k in d]
        print(f'{head} {lost} · {got} | {st.mean(dv):+.2f} ({t(dv):+.1f} · {sum(x < 0 for x in dv)}/40) | {st.mean(de):+.2f} ({t(de):+.1f} · {sum(x < 0 for x in de)}/40) |')
