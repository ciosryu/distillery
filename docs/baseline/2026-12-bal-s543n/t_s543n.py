#!/usr/bin/env python3
"""[결정 #547] 재측정 셈 — 읽는 법 = docs/baseline/2026-12-bal-s543n/README.md §2 ~ §5 (측정 전 고정 · #1878).
실행: 저장소 루트에서 python3 -I docs/baseline/2026-12-bal-s543n/t_s543n.py"""
import json, math
B = 'docs/baseline'; R = f'{B}/2026-12-bal-s543n/raw'; A = f'{B}/2026-12-bal-s543'; P2 = f'{B}/2026-12-bal-539/raw/p2'
CUR = {'standard': 2_030_000_000, 'micro': 2_680_000_000}; PROP = {'standard': 2_030_000_000, 'micro': 2_550_000_000}
BOTS = ('X0R', 'X0RD'); TIERS = ('standard', 'micro'); DIFS = ('easy', 'normal', 'hard')
CH, CF = range(1, 241), range(241, 401)
def lines(p): return {json.loads(l[3:])['seed']: l.rstrip('\n') for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def load(p): return {k: json.loads(v[3:]) for k, v in lines(p).items()}
def isS(g, t, base):
    v = g.get('v')
    return bool(v) and v['nw'] >= v['sTarget'] - CUR[t] + base and (v.get('q') or 0) >= 80 and (v.get('aw') or 0) >= 0.2
fn = lambda b, d, t: f'{R}/x0r-{b}-{d}-{t}-{400 if d == "normal" else 160}.txt'
D = {(b, d, t): load(fn(b, d, t)) for b in BOTS for d in DIFS for t in TIERS}
for (b, d, t), v in D.items(): assert sorted(v) == list(range(1, (401 if d == 'normal' else 161))), (b, d, t)

print('# [결정 #547] 재측정 셈\n\n## 0. 검산\n')
print('1. 새 기본 Normal 1 ~ 40 `#G` = s543 raw-xn(`XR_N=6` 환경 변수):')
for b in BOTS:
    for t in TIERS:
        a, o = lines(fn(b, 'normal', t)), lines(f'{A}/raw-xn/a-xn6-{b}-normal-{t}.txt')
        same = sum(a[i] == o[i] for i in range(1, 41)); print(f'   - {b} {t}: {same}/40 같음'); assert same == 40
print('2. 예비 통 6 · short 판 수 · Easy/Hard 1 ~ 40 id = p2(R0 전):')
for (b, d, t), v in sorted(D.items()):
    short = sum('short' in (g.get('xr') or {}) for g in v.values()); n6 = sum(len((g.get('xr') or {}).get('casks', [])) == 6 for g in v.values())
    extra = ''
    if d != 'normal':
        p = load(f'{P2}/a-{b}-{d}-{t}.txt'); extra = f' · p2 id 같음 {sum(v[i]["xr"]["casks"] == p[i]["xr"]["casks"] for i in range(1, 41))}/40'
    print(f'   - {b} {d} {t}: 6통 {n6}/{len(v)} · short {short}{extra}')
print('3. assert: grade S = 지금 문턱 S · 최소 sTarget ≥ 지금 값')
for (b, d, t), v in D.items():
    for g in v.values():
        if g.get('v'): assert (g['v'].get('grade') == 'S') == isS(g, t, CUR[t]), (b, d, t, g['seed']); assert g['v']['sTarget'] >= CUR[t]
print('   - 통과\n')

def avg80(t, base, seeds, d='normal'):
    c = [sum(isS(D[b, d, t][i], t, base) for i in seeds) for b in BOTS]; return c, sum(c) / 2 * 80 / len(seeds)
def corr(t, base, seeds):
    x = [int(isS(D['X0R', 'normal', t][i], t, base)) for i in seeds]; y = [int(isS(D['X0RD', 'normal', t][i], t, base)) for i in seeds]
    n = len(seeds); mx, my = sum(x) / n, sum(y) / n
    if mx in (0, 1) or my in (0, 1): return 0.0
    return sum((p - mx) * (q - my) for p, q in zip(x, y)) / n / math.sqrt(mx * (1 - mx) * my * (1 - my))
def sd(r, n): return math.sqrt(23 / 80 * 57 / 80 * (1 + r) / (2 * n)) * 80
def verdict(a, s):
    if 20 <= a <= 26: return '띠 안'
    gap = 20 - a if a < 20 else a - 26
    return f'{"아래" if a < 20 else "위"} {gap:.1f} = {gap / s:.2f}sd · ' + ('잡음 안' if gap <= s else '**잡음 밖**')
print('## 1. 고르기 (Normal 1 ~ 240) · 확인 (241 ~ 400)\n')
PICK = {}
for t in TIERS:
    grid = [(k * 1e7, avg80(t, k * 1e7, CH)[1]) for k in range(100, 601)]
    inb = [g for g in grid if 22 <= g[1] <= 24]
    pick = min(inb, key=lambda g: (abs(g[0] - CUR[t]), g[0]))[0] if inb else min(grid, key=lambda g: (abs(g[1] - 23), abs(g[0] - CUR[t])))[0]
    PICK[t] = pick
    print(f'### {t} — 띠 안 점: {", ".join(f"{g[0]/1e8:.1f}" for g in inb) or "없음"} → 규칙으로 고른 값 **{pick/1e8:.1f}억**\n')
    print('| 값 | 고르기 1 ~ 240 (X0R · X0RD) | 확인 241 ~ 400 (X0R · X0RD) | r(확인) · sd | 판정 | r(1 ~ 240)로 sd · 판정 | 전체 1 ~ 400 | 고르기 − 확인 |\n|---|---|---|---|---|---|---|---|')
    rows = [('규칙으로 고른 값', pick), ('지금 값', CUR[t])] + ([('s543 제안', PROP[t])] if PROP[t] != CUR[t] else [])
    for name, base in rows:
        (c1, a1), (c2, a2), (_, a3) = avg80(t, base, CH), avg80(t, base, CF), avg80(t, base, range(1, 401))
        r2 = corr(t, base, CF); s2 = sd(r2, 160); r1 = corr(t, base, CH); s1 = sd(r1, 160)
        print(f'| {name} {base/1e8:.1f}억 | {a1:.1f} ({c1[0]} · {c1[1]}) | {a2:.1f} ({c2[0]} · {c2[1]}) | {r2:.2f} · {s2:.2f} | {verdict(a2, s2)} | {s1:.2f} · {verdict(a2, s1)} | {a3:.1f} | {a1 - a2:+.1f} |')
    print()
print('## 2. ㄴ (81 ~ 160) · 방향 (1 ~ 160)\n')
S81 = range(81, 161); S1 = range(1, 161)
W = lambda v, r: sum(bool(v[i].get('v')) for i in r); BK = lambda v, r: sum(v[i].get('status') == 'bankrupt' for i in r)
for b in BOTS:
    for t in TIERS:
        nb = BK(D[b, 'normal', t], S81); out = []
        for d in DIFS:
            v = D[b, d, t]; w, bk = W(v, S81), BK(v, S81); ok = bk <= nb + 12 and w >= 64
            out.append(f'{d[0].upper()} W {w} · bk {bk}{"" if ok else " **밖**"}')
        dirs = []
        for name, base in (('고른', PICK[t]), ('지금', CUR[t])):
            e, n, h = (sum(isS(D[b, d, t][i], t, base) for i in S1) for d in DIFS)
            dirs.append(f'{name} E{e} N{n} H{h} {"OK" if e >= n >= h else "**깨짐**"}')
        print(f'- {b} {t}: ㄴ {" / ".join(out)} · 방향 {" · ".join(dirs)}')
print('\n## 3. 회귀 (참고)\n')
for b in BOTS:
    for t in TIERS:
        for d in DIFS:
            v = D[b, d, t]; a = load(f'{A}/raw/x0r-{b}-{d}-{t}-160.txt'); p = load(f'{P2}/a-{b}-{d}-{t}.txt')
            s = lambda x, r: sum(isS(x[i], t, CUR[t]) for i in r)
            dw, dbk = W(v, S1) - W(a, S1), BK(v, S1) - BK(a, S1)
            flag = ' **알림**' if dbk > 3 or dw < -3 else ''
            F = range(1, 41)
            print(f'- {b} {d} {t}: s543 A(예비 8) 대비 1 ~ 160 W {dw:+d} · bk {dbk:+d} · S {s(v, S1) - s(a, S1):+d}{flag} | p2(R0 전) 대비 1 ~ 40 S {s(p, F)} → {s(v, F)} · W {W(p, F)} → {W(v, F)} · bk {BK(p, F)} → {BK(v, F)}')
