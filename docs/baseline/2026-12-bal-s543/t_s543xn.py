#!/usr/bin/env python3
"""R0 기전 (ㄱ) 도구 · (ㄴ) 게임 — 세 갈래, (a) 봇 기본 Normal 시드 1~40.
끔 = #539 p2 raw(R0 전, 예비 통 6) · 켬+XR_N=6 = raw-xn/ · 켬 = raw/ (A, 예비 통 8). 실행: 저장소 루트에서 python3 -I <이 파일>"""
import json, statistics as st
B = 'docs/baseline'; OFF = f'{B}/2026-12-bal-539/raw/p2'; XN = f'{B}/2026-12-bal-s543/raw-xn'; ON = f'{B}/2026-12-bal-s543/raw'
CUR = {'standard': 2_030_000_000, 'micro': 2_680_000_000}
PICK = {'standard': 2_070_000_000, 'micro': 2_550_000_000}
def load(p): return {k: v for k, v in ((json.loads(l[3:])['seed'], json.loads(l[3:])) for l in open(p, encoding='utf-8') if l.startswith('#G ')) if k <= 40}
def isS(g, t, base):
    v = g.get('v')
    return bool(v) and v['nw'] >= v['sTarget'] - CUR[t] + base and (v.get('q') or 0) >= 80 and (v.get('aw') or 0) >= 0.2
print('# R0 세 갈래 — 끔(6통) · 켬+XR_N=6 · 켬(8통), Normal 1~40\n')
print('| 봇 · 규모 | 예비 통 중앙 끔·xn6·켬 | 판정 달 −1 (xn6 vs 끔) | S 지금 값 끔 → xn6 → 켬 | 짝 nw 차 중앙 · 평균(억): ㄴ 게임 = xn6−끔 | ㄱ 도구 = 켬−xn6 | 합 = 켬−끔 |')
print('|---|---|---|---|---|---|---|')
for b in ('X0R', 'X0RD'):
    for t in ('standard', 'micro'):
        off = load(f'{OFF}/a-{b}-normal-{t}.txt'); xn = load(f'{XN}/a-xn6-{b}-normal-{t}.txt'); on = load(f'{ON}/x0r-{b}-normal-{t}-160.txt')
        assert sorted(off) == sorted(xn) == sorted(on) == list(range(1, 41)), (b, t)
        for d in (off, xn, on):
            sts = [g['v']['sTarget'] for g in d.values() if g.get('v')]; assert min(sts) >= CUR[t]
        sv = lambda d: sum(isS(d[i], t, CUR[t]) for i in d)
        xc = lambda d: st.median(len(g['xr']['casks']) for g in d.values())
        both = [i for i in off if off[i].get('v') and xn[i].get('v') and on[i].get('v')]
        dm = sum(xn[i]['v']['month'] == off[i]['v']['month'] - 1 for i in both)
        def dd(a, c):
            x = [(a[i]['v']['nw'] - c[i]['v']['nw']) / 1e8 for i in both]; return f'{st.median(x):+.2f} · {st.mean(x):+.2f}'
        print(f'| {b} {t} | {xc(off)}·{xc(xn)}·{xc(on)} | {dm}/{len(both)} | {sv(off)} → {sv(xn)} → {sv(on)} | {dd(xn, off)} | {dd(on, xn)} | {dd(on, off)} |')
