#!/usr/bin/env python3
"""오너 물음 ⑦ 근거 — 자동 납품 틱 순서 바꿈(로컬 2줄 패치 · 커밋 안 함 · 게임 코드 아님) X0-R 40시드.
기준 = ../2026-12-bal-ar2/raw ① 자동 납품 끔. 견줌 = 같은 폴더 ② one · ③ label3(순서 그대로).
쓰는 법: python3 order_pair.py [<raw 폴더> <ar2 raw 폴더>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
A = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../2026-12-bal-ar2/raw')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
W = lambda g: bool(g.get('v')); S = lambda g: W(g) and g['v'].get('grade') == 'S'; BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
f = lambda xs: f'{st.mean(xs):+.2f} ({t(xs):+.1f})' if len(xs) > 1 else '—'
print('| 규모 | 갈래 | 승리 판 | S | 파산 | 판정 순자산 짝 차(억 · t) | 180개월 짝 차(억 · t) | 못 채운 달 중앙 · ≤5% 판 | 소매 납품 매출 180개월(억) | 납품한 병 | 납품 부족 병 | 위약금(억) | 계약 파기(건) |')
print('|' + '---|' * 13)
for tier in ('standard', 'micro'):
    base = load(f'{A}/x0r-X0R-ar0-none-{tier}.txt')
    for lab, p in (('① 끔(기준)', f'{A}/x0r-X0R-ar0-none-{tier}.txt'), ('② 켬 one · 순서 그대로', f'{A}/x0r-X0R-ar1one-none-{tier}.txt'), ('켬 one · **순서 바꿈**', f'{R}/x0r-X0R-ar1one-order-{tier}.txt'),
                   ('③ 켬 label3 · 순서 그대로', f'{A}/x0r-X0R-ar1label3-none-{tier}.txt'), ('켬 label3 · **순서 바꿈**', f'{R}/x0r-X0R-ar1label3-order-{tier}.txt')):
        a = load(p); b = a is base or p.endswith('ar0-none-' + tier + '.txt')
        both = [k for k in a if W(a[k]) and W(base[k])]
        dv = [(a[k]['v']['nw'] - base[k]['v']['nw']) / 1e8 for k in both]; de = [(a[k]['nwEnd'] - base[k]['nwEnd']) / 1e8 for k in a]
        ars = [g['ar'] for g in a.values() if g.get('ar') and g['ar'].get('months')]; none = [r['none'] / r['months'] * 100 for r in ars]
        rd = [g.get('rd') or {} for g in a.values()]
        print(f"| {tier} | {lab} | {sum(map(W, a.values()))} | {sum(map(S, a.values()))} | {sum(map(BK, a.values()))} | {'—' if b else f(dv)} | {'—' if b else f(de)} | "
              f"{(f'{st.median(none):.0f}% · {sum(x <= 5 for x in none)}/{len(ars)}') if ars else '—'} | {st.mean(g['retail'] for g in a.values()) / 1e8:.2f} | {st.mean(r.get('delivered', 0) for r in rd):.0f} | {st.mean(r.get('short', 0) for r in rd):.0f} | {st.mean(r.get('penalty', 0) for r in rd) / 1e8:.2f} | {st.mean(r.get('broken', 0) for r in rd):.1f} |")
