#!/usr/bin/env python3
"""[결정 #492] 대조 — 자동 납품을 4단계 안(원액 계약 뒤 · 대형 유통 앞)으로 옮긴 main 구현 X0-R 40시드.
기준 = ../2026-12-bal-ar2/raw ① 자동 납품 끔 · 견줌 = ar2 ② · ③(순서 그대로) · ../2026-12-bal-order/raw(BAL 재현 패치: 4단계 전체 앞) · 이 폴더 raw(main 구현).
쓰는 법: python3 ar492_pair.py [<raw> <ar2 raw> <order raw>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
A = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../2026-12-bal-ar2/raw')
O = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, '../2026-12-bal-order/raw')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
W = lambda g: bool(g.get('v')); S = lambda g: W(g) and g['v'].get('grade') == 'S'; BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
f = lambda xs: f'{st.mean(xs):+.2f} ({t(xs):+.1f})' if len(xs) > 1 else '—'
print('## 끔 기준 짝 차')
print('| 규모 | 갈래 | 승리 판 | S | 파산 | 판정 순자산 짝 차(억 · t) | 180개월 짝 차(억 · t) | 못 채운 달 중앙 · ≤5% 판 | 소매 납품 매출 180개월(억) | 납품한 병 | 납품 부족 병 | 위약금(억) | 계약 파기(건) |')
print('|' + '---|' * 13)
for tier in ('standard', 'micro'):
    bp = f'{A}/x0r-X0R-ar0-none-{tier}.txt'; base = load(bp)
    for lab, p in (('① 끔(기준)', bp),
                   ('② 켬 one · 순서 그대로', f'{A}/x0r-X0R-ar1one-none-{tier}.txt'), ('켬 one · 재현 패치(4단계 전체 앞)', f'{O}/x0r-X0R-ar1one-order-{tier}.txt'), ('켬 one · **main #492**', f'{R}/x0r-X0R-ar1one-main-{tier}.txt'),
                   ('③ 켬 label3 · 순서 그대로', f'{A}/x0r-X0R-ar1label3-none-{tier}.txt'), ('켬 label3 · 재현 패치', f'{O}/x0r-X0R-ar1label3-order-{tier}.txt'), ('켬 label3 · **main #492**', f'{R}/x0r-X0R-ar1label3-main-{tier}.txt')):
        a = load(p); b = p == bp
        both = [k for k in a if W(a[k]) and W(base[k])]
        dv = [(a[k]['v']['nw'] - base[k]['v']['nw']) / 1e8 for k in both]; de = [(a[k]['nwEnd'] - base[k]['nwEnd']) / 1e8 for k in a]
        ars = [g['ar'] for g in a.values() if g.get('ar') and g['ar'].get('months')]; none = [r['none'] / r['months'] * 100 for r in ars]
        rd = [g.get('rd') or {} for g in a.values()]
        print(f"| {tier} | {lab} | {sum(map(W, a.values()))} | {sum(map(S, a.values()))} | {sum(map(BK, a.values()))} | {'—' if b else f(dv)} | {'—' if b else f(de)} | "
              f"{(f'{st.median(none):.0f}% · {sum(x <= 5 for x in none)}/{len(ars)}') if ars else '—'} | {st.mean(g['retail'] for g in a.values()) / 1e8:.2f} | {st.mean(r.get('delivered', 0) for r in rd):.0f} | {st.mean(r.get('short', 0) for r in rd):.0f} | {st.mean(r.get('penalty', 0) for r in rd) / 1e8:.2f} | {st.mean(r.get('broken', 0) for r in rd):.1f} |")
print()
print('## main #492 − 재현 패치 짝 차(같은 시드)')
print('| 규모 | 범위 | 판정 순자산(억 · t) | 180개월(억 · t) | #G v · nwEnd 같은 판 |')
print('|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    for sc in ('one', 'label3'):
        m = load(f'{R}/x0r-X0R-ar1{sc}-main-{tier}.txt'); o = load(f'{O}/x0r-X0R-ar1{sc}-order-{tier}.txt')
        both = [k for k in m if W(m[k]) and W(o[k])]
        dv = [(m[k]['v']['nw'] - o[k]['v']['nw']) / 1e8 for k in both]; de = [(m[k]['nwEnd'] - o[k]['nwEnd']) / 1e8 for k in m]
        same = sum(1 for k in m if m[k].get('v') == o[k].get('v') and m[k].get('nwEnd') == o[k].get('nwEnd'))
        print(f'| {tier} | {sc} | {f(dv)} | {f(de)} | {same} / {len(m)} |')

print()
print('## S 다시 셈 — 옛 문턱(#393 표준 20억 · 마이크로 25.5억) → 새 문턱([결정 #491] 20.3억 · 26.2억 `[잠정]`) · 새 측정 없음')
print('- 문턱을 올리면 S만 줄어든다: 새 S = 옛 S 판 가운데 판정 순자산 ≥ `#G v.sTarget` + (새 − 옛). `sTarget`은 미룬 개월 × k를 이미 넣은 값이다.')
print('| 규모 | 갈래 | S 옛 문턱 | S 새 문턱 |')
print('|---|---|---|---|')
NEWD = {'standard': 0.3e8, 'micro': 0.7e8}
for tier in ('standard', 'micro'):
    for lab, p in (('① 끔(기준)', f'{A}/x0r-X0R-ar0-none-{tier}.txt'), ('② 켬 one · 순서 그대로', f'{A}/x0r-X0R-ar1one-none-{tier}.txt'), ('켬 one · main #492', f'{R}/x0r-X0R-ar1one-main-{tier}.txt'),
                   ('③ 켬 label3 · 순서 그대로', f'{A}/x0r-X0R-ar1label3-none-{tier}.txt'), ('켬 label3 · main #492', f'{R}/x0r-X0R-ar1label3-main-{tier}.txt')):
        a = load(p)
        old = [g for g in a.values() if S(g)]
        new = [g for g in old if g['v']['nw'] >= g['v']['sTarget'] + NEWD[tier]]
        print(f'| {tier} | {lab} | {len(old)} | {len(new)} |')
