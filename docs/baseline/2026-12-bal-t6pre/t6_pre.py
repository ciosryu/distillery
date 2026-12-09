#!/usr/bin/env python3
"""차례 6 최소 측정 — 난이도 E · N · H × 판정 무리(X0-R · X0RD) × 표준 · 마이크로 × 40시드 (판정 아님 · 숫자와 읽기만).
E · H = 이 폴더 raw(main afc75cca · S 문턱 [결정 #491] 20.3 / 26.2억이 #G v.grade에 이미 들어 있음).
N = ../2026-12-bal-t5/raw(main a6ec1c45 · 옛 문턱 20 / 25.5억에서 찍힘 → 새 문턱으로 다시 셈: 옛 S 판 중 판정 순자산 ≥ v.sTarget + 0.3 / 0.7억).
쓰는 법: python3 t6_pre.py [<raw> <t5 raw>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
T5 = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../2026-12-bal-t5/raw')
NEW = {'standard': 20.3e8, 'micro': 26.2e8}; OLD = {'standard': 20.0e8, 'micro': 25.5e8}
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def S_new(g, tier, recount):
    if not W(g) or g['v'].get('grade') != 'S': return False
    return g['v']['nw'] >= g['v']['sTarget'] + (NEW[tier] - OLD[tier]) if recount else True
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
BOTS = (('X0-R', 'X0R'), ('X0RD', 'X0RD'))
def files(tier, tag):
    return {'E': (f'{R}/x0r-{tag}-easy-{tier}.txt', False), 'N': (f'{T5}/x0r-{tag}-{tier}.txt', True), 'H': (f'{R}/x0r-{tag}-hard-{tier}.txt', False)}
# 점검: 새 raw의 #G sTarget 기본값 = 새 문턱인지
for tier in ('standard', 'micro'):
    for _, tag in BOTS:
        for d in ('easy', 'hard'):
            g = load(f'{R}/x0r-{tag}-{d}-{tier}.txt')
            base = {round(x['v']['sTarget'] - 0, -6) for x in g.values() if W(x)}
            assert min(base) >= NEW[tier] - 1, (tier, tag, d, min(base))
print('## 프리셋 × 봇 × 규모 (40시드 · 180개월) — S는 같은 문턱(표준 20.3억 · 마이크로 26.2억 + 미룬 개월 × k)')
print('| 규모 | 봇 | 난이도 | 파산 | 승리 도달 | 승리 달 중앙 | S | 판정 순자산 중앙(억 · 승리 판) | 180개월 순자산 평균 · P10(억) |')
print('|---|---|---|---|---|---|---|---|---|')
res = {}
for tier in ('standard', 'micro'):
    for name, tag in BOTS:
        for d, (p, rc) in files(tier, tag).items():
            a = load(p); res[(tier, name, d)] = a
            wins = [g for g in a.values() if W(g)]
            nws = sorted(g['nwEnd'] / 1e8 for g in a.values())
            p10 = nws[max(0, math.ceil(0.1 * len(nws)) - 1)]
            print(f"| {tier} | {name} | {d} | {sum(map(BK, a.values()))} | {len(wins)} | {st.median(g['v']['month'] for g in wins) if wins else '—'} | "
                  f"{sum(S_new(g, tier, rc) for g in a.values())} | {st.median(g['v']['nw'] for g in wins) / 1e8:.2f} | {st.mean(nws):.2f} · {p10:.2f} |")
print()
print('## 순서 E ≥ N ≥ H — 같은 시드 짝 차(180개월 순자산 · 억 · t)')
print('| 규모 | 봇 | E − N | N − H | (E − N) ÷ (N − H) | S 순서 E · N · H | 판정 순자산 중앙 순서 |')
print('|---|---|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    for name, tag in BOTS:
        e, n, h = (res[(tier, name, d)] for d in 'ENH')
        en = [(e[k]['nwEnd'] - n[k]['nwEnd']) / 1e8 for k in n]; nh = [(n[k]['nwEnd'] - h[k]['nwEnd']) / 1e8 for k in n]
        sc = [sum(S_new(g, tier, d == 'N') for g in res[(tier, name, d)].values()) for d in 'ENH']
        jm = [st.median(g['v']['nw'] for g in res[(tier, name, d)].values() if W(g)) / 1e8 for d in 'ENH']
        print(f"| {tier} | {name} | {st.mean(en):+.2f} ({t(en):+.1f}) | {st.mean(nh):+.2f} ({t(nh):+.1f}) | {st.mean(en) / st.mean(nh):.2f} | "
              f"{sc[0]} · {sc[1]} · {sc[2]} ({'지킴' if sc[0] >= sc[1] >= sc[2] else '어긋남'}) | {jm[0]:.2f} · {jm[1]:.2f} · {jm[2]:.2f} ({'지킴' if jm[0] >= jm[1] >= jm[2] else '어긋남'}) |")
