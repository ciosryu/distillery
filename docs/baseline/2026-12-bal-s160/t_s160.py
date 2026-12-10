#!/usr/bin/env python3
"""[결정 #507] · #508 셈 (BAL · 읽는 법 = README §2 · th2 t_th2.py 셈을 160판으로).
ⓐ S 문턱: 고르기 1 ~ 80 Normal — X0-R · X0RD S 평균 22 ~ 24 / 80, 0.1억 격자, 여럿이면 지금 값에 가장 가까운 것,
   없으면 평균 23에 가장 가까운 점(같으면 지금 값 쪽). 확인 81 ~ 160 평균 20 ~ 26 / 80 = 띠 안.
ⓑ 문턱 ㄴ: 판정 봇 × 규모마다, 같은 시드 짝 Normal 대비 — 판정은 81 ~ 160(80판: 파산 ≤ N + 12 · 승리 ≥ 64) · 1판 이내면 경계.
ⓒ 방향 E ≥ N ≥ H — 160판 · S는 ⓐ 문턱으로.
실행: python3 docs/baseline/2026-12-bal-s160/t_s160.py (저장소 루트에서)"""
import json, math, statistics as st
B = 'docs/baseline'; R = f'{B}/2026-12-bal-s160/raw'
OLD = {'standard': 2_030_000_000, 'micro': 2_620_000_000}; SQ, SA = 80, 0.2
S1, S2, ALL = range(1, 81), range(81, 161), range(1, 161)
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def lines(p): return {json.loads(l[3:])['seed']: l.strip() for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def isS(g, tier, base):
    v = g.get('v')
    return bool(v) and v['nw'] >= v['sTarget'] - OLD[tier] + base and (v.get('q') or 0) >= SQ and (v.get('aw') or 0) >= SA
def cnt(d, tier, base, seeds): return sum(isS(d[i], tier, base) for i in seeds)
BOTS = {'X0-R': 'X0R', 'X0RD': 'X0RD'}
D = {(b, t, d): load(f'{R}/x0r-{f}-{d}-{t}-160.txt') for b, f in BOTS.items() for t in ('standard', 'micro') for d in ('easy', 'normal', 'hard')}
for k, v in D.items(): assert sorted(v) == list(ALL), k

print('## 0. 재현 — 시드 1 ~ 80 #G가 앞 기록과 같은가\n')
T6 = f'{B}/2026-12-bal-t6/raw80'; TH = f'{B}/2026-12-bal-th2/raw'
REF = {('X0-R', t, 'normal'): f'{T6}/x0r-X0R-normal-{t}-80.txt' for t in ('standard', 'micro')}
for t in ('standard', 'micro'):
    for d in ('easy', 'hard'): REF[('X0-R', t, d)] = f'{TH}/x0r-X0R-{d}-{t}-80.txt'
    for d in ('easy', 'normal', 'hard'): REF[('X0RD', t, d)] = f'{TH}/x0r-X0RD-{d}-{t}-d0.75-80.txt'
for k, p in sorted(REF.items()):
    b, t, d = k; a = lines(f'{R}/x0r-{BOTS[b]}-{d}-{t}-160.txt'); o = lines(p)
    print(f'- {b} {t} {d}: {sum(a[s] == o[s] for s in o)}/{len(o)} 같음 ({p.split("/baseline/")[1]})')

print('\n## ⓐ S 문턱 — 고르기 1 ~ 80 · 확인 81 ~ 160 (S / 80, Normal)\n')
print('| 규모 | 고른 S 문턱(억) | 지금 대비 | 고르기 X0-R · X0RD · 평균 | 확인 X0-R · X0RD · 평균 | 확인 띠 20 ~ 26 | 확인 평균 sd(이항) | 지금 값으로 1 ~ 80 · 81 ~ 160 평균 |'); print('|---|---|---|---|---|---|---|---|')
BASE = {}
for t in ('standard', 'micro'):
    xr, xd = D[('X0-R', t, 'normal')], D[('X0RD', t, 'normal')]
    grid = [b * 10_000_000 for b in range(100, 501)]
    m1 = {base: (cnt(xr, t, base, S1) + cnt(xd, t, base, S1)) / 2 for base in grid}
    cands = [b for b in grid if 22 <= m1[b] <= 24]
    rule = '띠 안'
    if cands: base = min(cands, key=lambda x: (abs(x - OLD[t]), x))
    else: base = min(grid, key=lambda x: (abs(m1[x] - 23), abs(x - OLD[t]), x)); rule = '띠 안 점 없음 → 23에 가장 가까운 점'
    BASE[t] = base
    a1, b1 = cnt(xr, t, base, S1), cnt(xd, t, base, S1); a2, b2 = cnt(xr, t, base, S2), cnt(xd, t, base, S2)
    m2 = (a2 + b2) / 2
    sd = math.sqrt(80 * (a2 / 80) * (1 - a2 / 80) + 80 * (b2 / 80) * (1 - b2 / 80)) / 2
    band = '안' if 20 <= m2 <= 26 else ('**밖(위)**' if m2 > 26 else '**밖(아래)**')
    o1 = (cnt(xr, t, OLD[t], S1) + cnt(xd, t, OLD[t], S1)) / 2; o2 = (cnt(xr, t, OLD[t], S2) + cnt(xd, t, OLD[t], S2)) / 2
    rng = f' ({min(cands) / 1e8:.1f} ~ {max(cands) / 1e8:.1f})' if cands else ''
    print(f'| {t} | {base / 1e8:.1f}{rng} · {rule} | {(base - OLD[t]) / 1e8:+.1f} | {a1} · {b1} · {(a1 + b1) / 2:.1f} | {a2} · {b2} · {m2:.1f} | {band} | {sd:.1f} | {o1:.1f} · {o2:.1f} |')

def ln(n): return n // 40 * 6, n // 40 * 32
print('\n## ⓑ 문턱 ㄴ — 같은 시드 짝 Normal 대비 · 판정 = 81 ~ 160\n')
print('| 봇 | 규모 | 81 ~ 160 Hard 파산 · 승리 | Normal 파산 | 문턱(≤ · ≥) | 판정 | 1 ~ 160 Hard 파산 · 승리 (N) | 40판 조각 Hard 파산 |'); print('|---|---|---|---|---|---|---|---|')
for b in ('X0RD', 'X0-R'):
    for t in ('standard', 'micro'):
        h, n = D[(b, t, 'hard')], D[(b, t, 'normal')]
        bk = sum(BK(h[i]) for i in S2); w = sum(W(h[i]) for i in S2); nb = sum(BK(n[i]) for i in S2)
        lim, wl = nb + 12, 64
        inside = bk <= lim and w >= wl; edge = abs(bk - lim) <= 1 or abs(w - wl) <= 1
        verdict = ('경계 — ' if edge else '') + ('안' if inside else '**밖**')
        bka = sum(BK(h[i]) for i in ALL); wa = sum(W(h[i]) for i in ALL); nba = sum(BK(n[i]) for i in ALL)
        q = ' · '.join(str(sum(BK(h[i]) for i in range(k, k + 40))) for k in (1, 41, 81, 121))
        print(f'| {b} | {t} | {bk} · {w} | {nb} | ≤ {lim} · ≥ {wl} | {verdict} | {bka} · {wa} ({nba}) | {q} |')

print('\n## ⓒ 방향 E ≥ N ≥ H — 160판 · S는 ⓐ 문턱\n')
print('| 봇 | 규모 | S 문턱(억) | S E · N · H | 파산 E · N · H | 판정 순자산 중앙 E · N · H(억) | 180개월 평균 E · N · H(억) | 방향 |'); print('|---|---|---|---|---|---|---|---|')
for b in ('X0RD', 'X0-R'):
    for t in ('standard', 'micro'):
        g = {d: D[(b, t, d)] for d in ('easy', 'normal', 'hard')}; base = BASE[t]
        s = [cnt(g[d], t, base, ALL) for d in g]; bk = [sum(BK(g[d][i]) for i in ALL) for d in g]
        md = [st.median(g[d][i]['v']['nw'] for i in ALL if W(g[d][i])) / 1e8 for d in g]
        mn = [st.mean(g[d][i]['nwEnd'] for i in ALL) / 1e8 for d in g]
        bad = [n for n, x, rev in (('S', s, 0), ('파산', bk, 1), ('판정 중앙', md, 0), ('180개월', mn, 0)) if not ((x[0] <= x[1] <= x[2]) if rev else (x[0] >= x[1] >= x[2]))]
        print(f"| {b} | {t} | {base / 1e8:.1f} | {s[0]} · {s[1]} · {s[2]} | {bk[0]} · {bk[1]} · {bk[2]} | {md[0]:.2f} · {md[1]:.2f} · {md[2]:.2f} | {mn[0]:.2f} · {mn[1]:.2f} · {mn[2]:.2f} | {'지킴' if not bad else '**어김** (' + ', '.join(bad) + ')'} |")
