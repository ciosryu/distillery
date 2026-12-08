#!/usr/bin/env python3
"""tp1 자동 납품 다시 재기(P-PROD-100 #1651 · MGT RETAIL_GATE #1656 뒤) — X0-R 같은 시드 짝(기준 = 같은 커밋 ① 자동 납품 끔 · 거름 없음).
갈래: ① ar0-none(기준) · ② ar1one-none · ③ ar1label3-none · ④ ar0-flow(참고) · ⑤ ar1one-flow(참고).
#G ar(XR_AR) = 못 채운 달 / 자동 납품 제품이 있던 달(분모) · rd(XR_RD) = 소매 납품 계약 기록.
쓰는 법: python3 ar_pair.py [<raw 폴더>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
W = lambda g: bool(g.get('v')); S = lambda g: W(g) and g['v'].get('grade') == 'S'; BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
f = lambda xs: f'{st.mean(xs):+.2f} ({t(xs):+.1f})' if len(xs) > 1 else '—'
md = lambda xs: f'{st.median(xs):.0f}' if xs else '—'
ARMS = (('ar0-none', '① 끔 · 거름 없음(기준)'), ('ar1one-none', '② 켬 one · 거름 없음'), ('ar1label3-none', '③ 켬 label3 · 거름 없음'),
        ('ar0-flow', '④ 끔 + flow (참고)'), ('ar1one-flow', '⑤ 켬 one + flow (참고)'))
for tier in ('standard', 'micro'):
    base = load(f'{R}/x0r-X0R-ar0-none-{tier}.txt')
    print(f'\n#### X0-R · {tier}\n')
    print('| 갈래 | 승리 판 | S | S 바뀐 판 | 파산 | 판정 순자산 짝 차(억 · t) | 180개월 짝 차(억 · t) | 못 채운 달 중앙(%) · ≤5% 판 | 소매 계약 중앙 | 납품 부족 병 중앙 | 위약금 중앙(만 원) | 계약 파기 합 |')
    print('|' + '---|' * 12)
    for arm, lab in ARMS:
        p = f'{R}/x0r-X0R-{arm}-{tier}.txt'
        if not os.path.exists(p): continue
        a = load(p)
        both = [k for k in a if k in base and W(a[k]) and W(base[k])]
        dv = [(a[k]['v']['nw'] - base[k]['v']['nw']) / 1e8 for k in both]
        de = [(a[k]['nwEnd'] - base[k]['nwEnd']) / 1e8 for k in a if k in base]
        flip = sum(S(a[k]) != S(base[k]) for k in a if k in base)
        ars = [g['ar'] for g in a.values() if g.get('ar') and g['ar'].get('months')]
        none = [r['none'] / r['months'] * 100 for r in ars]
        arc = f"{st.median(none):.0f}% · {sum(x <= 5 for x in none)}/{len(ars)}" if ars else '—'
        rds = [g.get('rd') or {} for g in a.values()]
        print(f"| {lab} | {sum(map(W, a.values()))} | {sum(map(S, a.values()))} | {flip if arm != 'ar0-none' else '—'} | {sum(map(BK, a.values()))} | {f(dv) if arm != 'ar0-none' else '—'} | {f(de) if arm != 'ar0-none' else '—'} | {arc} | "
              f"{md([r.get('contracts', 0) for r in rds])} | {md([r.get('short', 0) for r in rds])} | {md([r.get('penalty', 0) / 1e4 for r in rds])} | {sum(r.get('broken', 0) for r in rds)} |")

# 소매 납품(평균 — #G retail = 180개월 소매 납품 매출 합 · rd = XR_RD 기록)
print('\n### 소매 납품 (40시드 평균)\n')
print('| 규모 | 갈래 | 소매 납품 매출 180개월(억) · 짝 차 | 납품한 병 | 납품 부족 병 | 위약금(억) | 계약 파기(건) |')
print('|---|---|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    base = load(f'{R}/x0r-X0R-ar0-none-{tier}.txt')
    for arm, lab in ARMS:
        p = f'{R}/x0r-X0R-{arm}-{tier}.txt'
        if not os.path.exists(p): continue
        a = load(p); rd = [a[k].get('rd') or {} for k in a]
        d = '—' if arm == 'ar0-none' else f"{st.mean((a[k]['retail'] - base[k]['retail']) / 1e8 for k in a):+.2f}"
        print(f"| {tier} | {lab} | {st.mean(g['retail'] for g in a.values()) / 1e8:.2f} · {d} | {st.mean(r.get('delivered', 0) for r in rd):.0f} | {st.mean(r.get('short', 0) for r in rd):.0f} | {st.mean(r.get('penalty', 0) for r in rd) / 1e8:.2f} | {st.mean(r.get('broken', 0) for r in rd):.1f} |")
