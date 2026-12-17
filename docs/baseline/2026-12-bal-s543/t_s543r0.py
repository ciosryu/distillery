#!/usr/bin/env python3
"""R0 기전 — 사람 설정 (b) XR_HUMANSET=85 · (c) XR_HUMANSET=1, Normal 시드 1~40.
켬 = 30436588(raw-r0/) · 끔 = #539 p2 raw(R0 들어가기 전 · 토큰=코드 확인 §6.0). 실행: 저장소 루트에서 python3 -I <이 파일>"""
import json, statistics as st
B = 'docs/baseline'; ON = f'{B}/2026-12-bal-s543/raw-r0'; OFF = f'{B}/2026-12-bal-539/raw/p2'
CUR = {'standard': 2_030_000_000, 'micro': 2_680_000_000}
PICK = {'standard': 2_070_000_000, 'micro': 2_550_000_000}
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def isS(g, t, base):
    v = g.get('v')
    return bool(v) and v['nw'] >= v['sTarget'] - CUR[t] + base and (v.get('q') or 0) >= 80 and (v.get('aw') or 0) >= 0.2
JOBS = [('b', 'X0R', 'standard'), ('b', 'X0R', 'micro'), ('b', 'X0RD', 'standard'), ('b', 'X0RD', 'micro'), ('c', 'X0R', 'standard'), ('c', 'X0R', 'micro')]
print('# R0 켬/끔 — 사람 설정 (b) · (c), Normal 1~40\n')
print('| 설정 · 봇 · 규모 | 끔 S (지금 값) | 켬 S (지금 값) | 켬 S (고른 값) | W 끔→켬 | 파산 끔→켬 | 판정 달 −1 | fe −1 | 짝 nw 차 중앙 · 평균(억) | 예비 통 수 중앙 끔→켬 |')
print('|---|---|---|---|---|---|---|---|---|---|')
for br, b, t in JOBS:
    f = f'{br}-{b}-normal-{t}.txt'; on, off = load(f'{ON}/{f}'), load(f'{OFF}/{f}')
    assert sorted(on) == sorted(off) == list(range(1, 41)), f
    for d in (on, off):
        sts = [g['v']['sTarget'] for g in d.values() if g.get('v')]
        if sts: assert min(sts) >= CUR[t], (f, min(sts))
    sO = sum(isS(off[i], t, CUR[t]) for i in on); sN = sum(isS(on[i], t, CUR[t]) for i in on); sP = sum(isS(on[i], t, PICK[t]) for i in on)
    W = lambda d: sum(bool(g.get('v')) for g in d.values()); BK = lambda d: sum(g.get('status') == 'bankrupt' for g in d.values())
    both = [i for i in on if on[i].get('v') and off[i].get('v')]
    dm = sum(on[i]['v']['month'] == off[i]['v']['month'] - 1 for i in both)
    df = sum((on[i]['v'].get('fe') is not None and off[i]['v'].get('fe') is not None and on[i]['v']['fe'] == off[i]['v']['fe'] - 1) for i in both)
    dn = [(on[i]['v']['nw'] - off[i]['v']['nw']) / 1e8 for i in both]
    xc = lambda d: st.median(len(g['xr']['casks']) for g in d.values())
    print(f'| ({br}) {b} {t} | {sO} | {sN} | {sP} | {W(off)}→{W(on)} | {BK(off)}→{BK(on)} | {dm}/{len(both)} | {df}/{len(both)} | {st.median(dn):+.2f} · {st.mean(dn):+.2f} | {xc(off)}→{xc(on)} |')
