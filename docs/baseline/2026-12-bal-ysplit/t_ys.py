#!/usr/bin/env python3
"""[결정 #502] youngSplit(YOUNG_SPLIT=future) — th2 틀 그대로 · X0RD만 future 판으로 바꿔 잼. 원래: 문턱 2 준비 — D 바닥 후보별 S 문턱 다시 잡기 · 문턱 ㄴ · 방향([결정 #500] · PM 청 · 측정만 · 수치 불변).
후보 DRAIN_MIN 0.6(지금) · 0.75 · 0.8 × X0RD(정책 D) · X0-R(정책 없음 · 후보와 무관) × 두 규모 × E · N · H × 시드 1 ~ 80.
ⓐ [결정 #491] 방식: 시드 1 ~ 40(고르기)에서 Normal X0-R · X0RD S 평균이 11 ~ 12 / 40(띠 10 ~ 13 가운데)에 오는 S 순자산 문턱(sNetWorthV16)을 0.1억 격자로 찾고
   (여럿이면 지금 값에 가장 가까운 것) 시드 41 ~ 80(확인)에서 같은 문턱으로 S를 센다. S는 #G 판정 순자산 · 품질 · 인지도로 다시 셈(봇은 S 문턱을 읽지 않음).
ⓑ 같은 규칙 Normal X0RD 기준 문턱 ㄴ(Hard 표준 80판: 파산 ≤ N + 12 · 승리 ≥ 64) + 지금 값 대비 살린 판 · 새 파산. ⓒ 방향 E ≥ N ≥ H(새 문턱의 S 포함).
쓰는 법: python3 t_th2.py"""
import json, os, statistics as st
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, 'raw'); B = os.path.join(H, '..'); TH = os.path.join(B, '2026-12-bal-th2', 'raw')
def lines(p): return [l for l in open(p, encoding='utf-8') if l.startswith('#G ')]
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in lines(p)}
OLD = {'standard': 2_030_000_000, 'micro': 2_620_000_000}; SQ, SA = 80, 0.2
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def isS(g, tier, base):
    v = g.get('v')
    return bool(v) and v['nw'] >= v['sTarget'] - OLD[tier] + base and (v.get('q') or 0) >= SQ and (v.get('aw') or 0) >= SA
T6 = f'{B}/2026-12-bal-t6/raw80'; T680 = f'{B}/2026-12-bal-t6-80/raw'; DE = f'{B}/2026-12-bal-dearly/raw'; DR = f'{B}/2026-12-bal-drain/raw'
F = {('X0-R', 'standard', 'normal', '-'): f'{T6}/x0r-X0R-normal-standard-80.txt', ('X0-R', 'micro', 'normal', '-'): f'{T6}/x0r-X0R-normal-micro-80.txt',
     ('X0RD', 'standard', 'easy', '0.6'): f'{DR}/x0r-X0RD-easy-standard-80.txt', ('X0RD', 'standard', 'normal', '0.6'): f'{T680}/x0r-X0RD-normal-standard-80.txt',
     ('X0RD', 'standard', 'hard', '0.6'): f'{DE}/x0r-X0RD-hard-standard-80.txt', ('X0RD', 'micro', 'easy', '0.6'): f'{DR}/x0r-X0RD-easy-micro-80.txt',
     ('X0RD', 'micro', 'normal', '0.6'): f'{T6}/x0r-X0RD-normal-micro-80.txt', ('X0RD', 'micro', 'hard', '0.6'): f'{DR}/x0r-X0RD-hard-micro-80.txt',
     ('X0RD', 'standard', 'hard', '0.8'): f'{DE}/x0r-X0RD-hard-drain0.8-standard-80.txt'}
for tier in ('standard', 'micro'):
    for d in ('easy', 'hard'): F[('X0-R', tier, d, '-')] = f'{TH}/x0r-X0R-{d}-{tier}-80.txt'
    for d in ('easy', 'normal', 'hard'):
        F.setdefault(('X0RD', tier, d, '0.8'), f'{DR}/x0r-X0RD-{d}-{tier}-d0.8-80.txt')
        F[('X0RD', tier, d, '0.75')] = f'{TH}/x0r-X0RD-{d}-{tier}-d0.75-80.txt'
OFF = dict(F)
import sys
if '--off' not in sys.argv:
    for k in list(F):
        if k[0] == 'X0RD': F[k] = f"{R}/x0r-X0RD-{k[2]}-{k[1]}-d{k[3]}-fut-80.txt"
miss = [k for k, p in F.items() if not os.path.exists(p)]
if miss: print('빠진 파일:', miss)
D = {k: load(p) for k, p in F.items() if os.path.exists(p)}
S1, S2, SA_ = range(1, 41), range(41, 81), range(1, 81)
VS = ('0.6', '0.75', '0.8'); DN = {'easy': 'Easy', 'normal': 'Normal', 'hard': 'Hard'}
cnt = lambda a, tier, base, ss: sum(isS(a[i], tier, base) for i in ss)
print('## ⓐ S 문턱 다시 잡기 — 고르기 1 ~ 40 · 확인 41 ~ 80 (S / 40)')
print('| 규모 | DRAIN_MIN | 고른 S 문턱(억) | 지금 대비 | 1 ~ 40 X0-R · X0RD · 평균 | 41 ~ 80 X0-R · X0RD · 평균(확인) | 지금 문턱(20.3 · 26.2억)일 때 1 ~ 40 평균 |'); print('|---|---|---|---|---|---|---|')
BASE = {}
for tier in ('standard', 'micro'):
    xr = D[('X0-R', tier, 'normal', '-')]
    for v in VS:
        xd = D.get(('X0RD', tier, 'normal', v))
        if not xd: continue
        cands = []
        for b in range(100, 501):
            base = b * 10_000_000
            m = (cnt(xr, tier, base, S1) + cnt(xd, tier, base, S1)) / 2
            if 11 <= m <= 12: cands.append(base)
        if not cands: print(f'| {tier} | {v} | 띠 가운데 없음 | | | | |'); continue
        base = min(cands, key=lambda x: (abs(x - OLD[tier]), x)); BASE[(tier, v)] = base
        a1, b1 = cnt(xr, tier, base, S1), cnt(xd, tier, base, S1); a2, b2 = cnt(xr, tier, base, S2), cnt(xd, tier, base, S2)
        o1 = (cnt(xr, tier, OLD[tier], S1) + cnt(xd, tier, OLD[tier], S1)) / 2
        print(f'| {tier} | {v} | {base / 1e8:.1f} ({min(cands) / 1e8:.1f} ~ {max(cands) / 1e8:.1f}) | {(base - OLD[tier]) / 1e8:+.1f} | {a1} · {b1} · {(a1 + b1) / 2:.1f} | {a2} · {b2} · {(a2 + b2) / 2:.1f} | {o1:.1f} |')
print()
print('## ⓑ 문턱 ㄴ — Hard 표준 80판 · 같은 규칙 Normal X0RD 기준')
print('| 규모 | DRAIN_MIN | Hard 파산 · 승리 | 같은 규칙 Normal 파산 | 문턱 ㄴ | 지금 값 대비 살린 판 · 새 파산 | 반쪽 파산(1 ~ 40 · 41 ~ 80) |'); print('|---|---|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    o = D[('X0RD', tier, 'hard', '0.6')]
    for v in VS:
        h = D.get(('X0RD', tier, 'hard', v)); n = D.get(('X0RD', tier, 'normal', v))
        if not (h and n): continue
        bk = sum(BK(h[i]) for i in SA_); w = sum(W(h[i]) for i in SA_); nb = sum(BK(n[i]) for i in SA_); lim = nb + 12
        ob = {i for i in SA_ if BK(o[i])}; cb = {i for i in SA_ if BK(h[i])}
        print(f"| {tier} | {v} | {bk} · {w} | {nb} | {'넘음' if bk <= lim and w >= 64 else '**못 넘음**'} (≤ {lim} · ≥ 64) | {'—' if v == '0.6' else f'{len(ob - cb)} · {len(cb - ob)}'} | {sum(BK(h[i]) for i in S1)} · {sum(BK(h[i]) for i in S2)} |")
print()
print('## ⓒ 방향 E ≥ N ≥ H — 80판 · S는 그 후보에서 고른 문턱으로')
print('| 봇 | 규모 | DRAIN_MIN | S 문턱(억) | S E · N · H | 파산 E · N · H | 판정 순자산 중앙 E · N · H(억) | 180개월 평균 E · N · H(억) | 방향 |'); print('|---|---|---|---|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    for bot, vs in (('X0RD', VS), ('X0-R', VS)):
        for v in vs:
            if (tier, v) not in BASE: continue
            key = (lambda d: ('X0RD', tier, d, v)) if bot == 'X0RD' else (lambda d: ('X0-R', tier, d, '-'))
            g = {d: D.get(key(d)) for d in ('easy', 'normal', 'hard')}
            if not all(g.values()): continue
            base = BASE[(tier, v)]
            s = [cnt(g[d], tier, base, SA_) for d in ('easy', 'normal', 'hard')]; b = [sum(BK(g[d][i]) for i in SA_) for d in ('easy', 'normal', 'hard')]
            md = [st.median(g[d][i]['v']['nw'] for i in SA_ if W(g[d][i])) / 1e8 for d in ('easy', 'normal', 'hard')]
            mn = [st.mean(g[d][i]['nwEnd'] for i in SA_) / 1e8 for d in ('easy', 'normal', 'hard')]
            ok = s[0] >= s[1] >= s[2] and b[0] <= b[1] <= b[2] and md[0] >= md[1] >= md[2] and mn[0] >= mn[1] >= mn[2]
            print(f"| {bot} | {tier} | {v} | {base / 1e8:.1f} | {s[0]} · {s[1]} · {s[2]} | {b[0]} · {b[1]} · {b[2]} | {md[0]:.2f} · {md[1]:.2f} · {md[2]:.2f} | {mn[0]:.2f} · {mn[1]:.2f} · {mn[2]:.2f} | {'지킴' if ok else '**어김**'} |")

print()
print('## ⓓ future 대 off — 같은 X0RD 칸 · 80판 · S는 지금 문턱(20.3 · 26.2억)')
print('| 규모 | 난이도 | DRAIN_MIN | S off → fut | 파산 off → fut | 승리 off → fut | 판정 순자산 중앙 off → fut(억) | 180개월 평균 off → fut(억) | 판 단위: S 얻음 · 잃음 |'); print('|---|---|---|---|---|---|---|---|---|')
DO = {k: load(p) for k, p in OFF.items() if k[0] == 'X0RD' and os.path.exists(p)}
for tier in ('standard', 'micro'):
    for d in ('easy', 'normal', 'hard'):
        for v in VS:
            k = ('X0RD', tier, d, v)
            if k not in DO or k not in D: continue
            o, f = DO[k], D[k]; base = OLD[tier]
            so = cnt(o, tier, base, SA_); sf = cnt(f, tier, base, SA_)
            gain = sum(1 for i in SA_ if isS(f[i], tier, base) and not isS(o[i], tier, base)); lose = sum(1 for i in SA_ if isS(o[i], tier, base) and not isS(f[i], tier, base))
            md = lambda a: st.median(a[i]['v']['nw'] for i in SA_ if W(a[i])) / 1e8
            mn = lambda a: st.mean(a[i]['nwEnd'] for i in SA_) / 1e8
            print(f"| {tier} | {DN[d]} | {v} | {so} → {sf} | {sum(BK(o[i]) for i in SA_)} → {sum(BK(f[i]) for i in SA_)} | {sum(W(o[i]) for i in SA_)} → {sum(W(f[i]) for i in SA_)} | {md(o):.2f} → {md(f):.2f} | {mn(o):.2f} → {mn(f):.2f} | {gain} · {lose} |")
