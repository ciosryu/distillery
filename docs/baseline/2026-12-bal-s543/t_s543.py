#!/usr/bin/env python3
"""[결정 #543] S 띠 재측정 A 셈 (BAL · 읽는 법 = README §3 · §4 — s160 t_s160.py 셈에 MGT 대조 반영).
지금 문턱 = GRADE.sNetWorthV16(표준 20.3억 · 마이크로 26.8억 — #516 · #517). 실행: 저장소 루트에서 python3 -I docs/baseline/2026-12-bal-s543/t_s543.py"""
import json, math, statistics as st, os
B = 'docs/baseline'; R = f'{B}/2026-12-bal-s543/raw'
CUR = {'standard': 2_030_000_000, 'micro': 2_680_000_000}; SQ, SA = 80, 0.2
S1, S2, ALL, F40 = range(1, 81), range(81, 161), range(1, 161), range(1, 41)
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def isS(g, tier, base):
    v = g.get('v')
    return bool(v) and v['nw'] >= v['sTarget'] - CUR[tier] + base and (v.get('q') or 0) >= SQ and (v.get('aw') or 0) >= SA
def cnt(d, tier, base, seeds): return sum(isS(d[i], tier, base) for i in seeds)
BOTS = {'X0-R': 'X0R', 'X0RD': 'X0RD'}; DIFS = ('easy', 'normal', 'hard'); TIERS = ('standard', 'micro')
D = {(b, t, d): load(f'{R}/x0r-{f}-{d}-{t}-160.txt') for b, f in BOTS.items() for t in TIERS for d in DIFS}
for k, v in D.items(): assert sorted(v) == list(ALL), k

print('# s543 A — S 띠 재측정 셈\n\n## 0. 검산 (MGT 대조 · README §2)\n')
for (b, t, d), v in sorted(D.items()):
    st0 = min(x['v']['sTarget'] for x in v.values() if W(x)); assert st0 >= CUR[t], (b, t, d, st0)
    mism = sum((x['v']['grade'] == 'S') != isS(x, t, CUR[t]) for x in v.values() if W(x))
    assert mism == 0, (b, t, d, mism)
print('- 모든 job에서 지금 문턱으로 다시 센 S = `#G` grade S (불일치 0) · 최소 sTarget ≥ 지금 문턱. 미룸 0인 판의 sTarget:')
for t in TIERS:
    z = sorted({x['v']['sTarget'] for (b, tt, d), v in D.items() if tt == t for x in v.values() if W(x)})
    print(f'  - {t}: 최소 {z[0] / 1e8:.2f}억 (지금 문턱 {CUR[t] / 1e8:.1f}억)')

print('\n## 1. 회귀 알림 — 시드 1 ~ 40 · 동결 raw · #539 p2 raw 대비 (README §4)\n')
FZ = f'{B}/2026-12-bal-freeze/raw'; P2 = f'{B}/2026-12-bal-539/raw/p2'
print('| 봇 · 규모 · 난이도 | 승리 동결 → 새 | 파산 동결 → 새 | S(지금 문턱) 동결 → 새 | 알림 | p2(R0 없음) → 새: 승리 · 파산 · S |'); print('|---|---|---|---|---|---|')
for b, f in BOTS.items():
    for t in TIERS:
        for d in DIFS:
            n = D[(b, t, d)]; fz = load(f'{FZ}/x0r-{f}-{d}-{t}.txt')
            w0, w1 = sum(W(fz[i]) for i in F40), sum(W(n[i]) for i in F40); k0, k1 = sum(BK(fz[i]) for i in F40), sum(BK(n[i]) for i in F40)
            s0 = sum(1 for i in F40 if W(fz[i]) and fz[i]['v']['grade'] == 'S'); s1 = cnt(n, t, CUR[t], F40)
            al = '**알림**' if (w1 - w0 <= -3 or k1 - k0 >= 3) else '—'
            pp = f'{P2}/a-{f}-{d}-{t}.txt'
            if os.path.exists(pp):
                p = load(pp); pw, pk = sum(W(p[i]) for i in F40), sum(BK(p[i]) for i in F40); ps = sum(1 for i in F40 if W(p[i]) and p[i]['v']['grade'] == 'S')
                same = sum(json.dumps(p[i], sort_keys=True) == json.dumps(n[i], sort_keys=True) for i in F40)
                pr = f'{pw} → {w1} · {pk} → {k1} · {ps} → {s1} (바이트 같은 판 {same}/40)'
            else: pr = '—'
            print(f'| {b} {t} {d} | {w0} → {w1} | {k0} → {k1} | {s0} → {s1} | {al} | {pr} |')

print('\n## ⓐ S 문턱 — 고르기 1 ~ 80 · 확인 81 ~ 160 (S / 80, Normal)\n')
print('| 규모 | 고른 S 문턱(억) | 지금 대비 | 고르기 X0-R · X0RD · 평균 | 확인 X0-R · X0RD · 평균 | 확인 띠 20 ~ 26 | 확인 평균 sd(이항) | 고르기−확인 차 | 지금 값으로 1 ~ 80 · 81 ~ 160 평균 |'); print('|---|---|---|---|---|---|---|---|---|')
BASE = {}
for t in TIERS:
    xr, xd = D[('X0-R', t, 'normal')], D[('X0RD', t, 'normal')]
    grid = [b * 10_000_000 for b in range(100, 601)]
    m1 = {base: (cnt(xr, t, base, S1) + cnt(xd, t, base, S1)) / 2 for base in grid}
    cands = [b for b in grid if 22 <= m1[b] <= 24]; rule = '띠 안'
    if cands: base = min(cands, key=lambda x: (abs(x - CUR[t]), x))
    else: base = min(grid, key=lambda x: (abs(m1[x] - 23), abs(x - CUR[t]), x)); rule = '띠 안 점 없음 → 23에 가장 가까운 점'
    BASE[t] = base
    a1, b1 = cnt(xr, t, base, S1), cnt(xd, t, base, S1); a2, b2 = cnt(xr, t, base, S2), cnt(xd, t, base, S2)
    m2 = (a2 + b2) / 2; mm1 = (a1 + b1) / 2
    sd = math.sqrt(80 * (a2 / 80) * (1 - a2 / 80) + 80 * (b2 / 80) * (1 - b2 / 80)) / 2
    band = '안' if 20 <= m2 <= 26 else ('**밖(위)**' if m2 > 26 else '**밖(아래)**')
    o1 = (cnt(xr, t, CUR[t], S1) + cnt(xd, t, CUR[t], S1)) / 2; o2 = (cnt(xr, t, CUR[t], S2) + cnt(xd, t, CUR[t], S2)) / 2
    rng = f' ({min(cands) / 1e8:.1f} ~ {max(cands) / 1e8:.1f})' if cands else ''
    gap = mm1 - m2; gflag = ' **3판 넘음 → 161 ~ 240 [제안]**' if abs(gap) > 3 else ''
    print(f'| {t} | {base / 1e8:.1f}{rng} · {rule} | {(base - CUR[t]) / 1e8:+.1f} | {a1} · {b1} · {mm1:.1f} | {a2} · {b2} · {m2:.1f} | {band} | {sd:.1f} | {gap:+.1f}{gflag} | {o1:.1f} · {o2:.1f} |')

print('\n## ⓑ 문턱 ㄴ — 같은 시드 짝 Normal 대비 · 판정 = 81 ~ 160\n')
print('| 봇 | 규모 | 81 ~ 160 Hard 파산 · 승리 | Normal 파산 | 문턱(≤ · ≥) | 판정 | 1 ~ 160 Hard 파산 · 승리 (N) | 40판 조각 Hard 파산 |'); print('|---|---|---|---|---|---|---|---|')
for b in ('X0RD', 'X0-R'):
    for t in TIERS:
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
    for t in TIERS:
        g = {d: D[(b, t, d)] for d in DIFS}; base = BASE[t]
        s = [cnt(g[d], t, base, ALL) for d in g]; bk = [sum(BK(g[d][i]) for i in ALL) for d in g]
        md = [st.median(g[d][i]['v']['nw'] for i in ALL if W(g[d][i])) / 1e8 for d in g]
        mn = [st.mean(g[d][i]['nwEnd'] for i in ALL) / 1e8 for d in g]
        bad = [n for n, x, rev in (('S', s, 0), ('파산', bk, 1), ('판정 중앙', md, 0), ('180개월', mn, 0)) if not ((x[0] <= x[1] <= x[2]) if rev else (x[0] >= x[1] >= x[2]))]
        print(f"| {b} | {t} | {base / 1e8:.1f} | {s[0]} · {s[1]} · {s[2]} | {bk[0]} · {bk[1]} · {bk[2]} | {md[0]:.2f} · {md[1]:.2f} · {md[2]:.2f} | {mn[0]:.2f} · {mn[1]:.2f} · {mn[2]:.2f} | {'지킴' if not bad else '**어김** (' + ', '.join(bad) + ')'} |")

print('\n## ⓓ 봇 판 숙성고 (판정 아님) — Normal · 시드 1 ~ 40 · 동결 대비\n')
def med(v):
    v = [x for x in v if x is not None]; return st.median(v) if v else None
print('| 봇 · 규모 | 2~4년 통 85~150 최솟값 중앙 (539 main (a) → 새) | 1~4년 통 0인 달 있는 판 |'); print('|---|---|---|')
for b, f in BOTS.items():
    for t in TIERS:
        n = D[(b, t, 'normal')]; o = load(f'{B}/2026-12-bal-539/raw/main/a-{f}-normal-{t}.txt')
        g = lambda d: med([(d[i]['ca']['min24'][0] if isinstance(d[i]['ca'].get('min24'), list) else d[i]['ca'].get('min24')) for i in F40 if not BK(d[i])])
        z = lambda d: sum(1 for i in F40 if (d[i]['ca'].get('zero14') or 0) > 0)
        print(f'| {b} {t} | {g(o)} → {g(n)} | {z(o)} → {z(n)} |')
