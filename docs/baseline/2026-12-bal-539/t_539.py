#!/usr/bin/env python3
"""[결정 #539] 자동 납품 묶음 재측정 요약 — README §4 읽는 법 그대로(판정 없음 · main → 제안 나란히).
실행(저장소 루트): python3 -I docs/baseline/2026-12-bal-539/t_539.py
raw/<쪽>/<갈래>-<봇>-<난이도>-<규모>.txt  — 쪽 = main · p1(권장) · p2(PROD R1 대안) · p3(MKT 대안)
갈래 = a · b · bp(b′) · c · cp(c′) — 프라임은 자동 채우기를 켜지 않음. (a)는 p1이 main과 같지 않을 때만 p2 · p3도 돈다."""
import json, os, statistics as st, sys
B = 'docs/baseline/2026-12-bal-539/raw'
FZ = 'docs/baseline/2026-12-bal-freeze/raw'
SIDES = [x for x in ('main', 'p1', 'p2', 'p3') if os.path.isdir(f'{B}/{x}')]
TIERS = ('standard', 'micro'); DIFFS = ('easy', 'normal', 'hard'); BOTS = ('X0R', 'X0RD')
FZN = {'X0R': 'X0R', 'X0RD': 'X0RD'}

def load(p):
    if not os.path.exists(p): return None
    g = {}
    for l in open(p, encoding='utf-8'):
        if l.startswith('#G '): o = json.loads(l[3:]); g[o['seed']] = o
    assert sorted(g) == list(range(1, 41)), p
    return g

def strip_ca(p):
    out = []
    for l in open(p, encoding='utf-8'):
        if l.startswith('#G '): o = json.loads(l[3:]); o.pop('ca', None); out.append('#G ' + json.dumps(o, sort_keys=True))
        else: out.append(l.rstrip('\n'))
    return out

def fz_norm(p):
    return [('#G ' + json.dumps(json.loads(l[3:]), sort_keys=True)) if l.startswith('#G ') else l.rstrip('\n') for l in open(p, encoding='utf-8')]

med = lambda xs: st.median(xs) if xs else float('nan')
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'; S = lambda g: bool(g.get('v')) and g['v'].get('grade') == 'S'

def summ(g):
    vs = [x['v'] for x in g.values() if W(x)]
    ca = [x.get('ca') or {} for x in g.values()]
    def at(m, i=0):
        return med([c['at'][str(m)][i] for c in ca if str(m) in c.get('at', {})])
    def atv(i=0):
        return med([c['at'][str(c['v'])][i] for c in ca if c.get('v') is not None and str(c['v']) in c.get('at', {})])
    return dict(win=sum(map(W, g.values())), s=sum(map(S, g.values())), bk=sum(map(BK, g.values())),
                nw=med([v['nw'] for v in vs]) / 1e8 if vs else float('nan'),
                a84=at(84), a120=at(120), av=atv(), min24=med([c['min24'][0] for c in ca if c.get('min24')]),
                z14=sum(1 for c in ca if c.get('zero14', 0) > 0), z14med=med([c.get('zero14', 0) for c in ca]),
                cmin=med([c['cashMin'][0] for c in ca if c.get('cashMin')]) / 1e8, cminm=med([c['cashMin'][1] for c in ca if c.get('cashMin')]),
                c36=med([c['cash'].get('36') for c in ca if c.get('cash', {}).get('36') is not None]) / 1e8,
                loan=med([c.get('loanMax', 0) for c in ca]) / 1e8,
                arn=med([(x.get('ar') or {}).get('none', 0) for x in g.values()]))

def fmt(vals, key, f='{:.0f}'):
    if 'main' not in vals: return '—'
    m = vals['main'][key]; parts = [f.format(m)]; ds = []
    for sd in SIDES[1:]:
        if sd in vals:
            x = vals[sd][key]; parts.append(f.format(x)); ds.append(('{:+' + f[2:]).format(x - m))
        else:
            parts.append('—')
    t = ' → '.join(parts)
    if ds: t += ' (' + ' · '.join(ds) + ')'
    return t

print(f"# #539 재측정 요약 — 쪽: {' → '.join(SIDES)} (괄호 = main 대비 차)\n")
print('## 0. 끈 쪽(main) = 동결 기준선인가 — 갈래 (a) main의 `#G`에서 `ca`를 빼면 동결 raw와 같아야 한다\n')
for t in TIERS:
    for d in DIFFS:
        for b in BOTS:
            p = f'{B}/main/a-{b}-{d}-{t}.txt'
            if not os.path.exists(p): continue
            same = strip_ca(p) == fz_norm(f'{FZ}/x0r-{FZN[b]}-{d}-{t}.txt')
            print(f"- (a) {b} {t} {d}: {'같음' if same else '**다름**'}")

for br, title in (('a', '(a) 봇 그대로 — 회귀'), ('b', '(b) 85개월부터 사람 설정 — 이어받은 사람'), ('bp', "(b′) (b)에서 자동 채우기만 켜지 않음 — R0 효과는 (b)와 (b′)의 차"), ('c', '(c) 1개월부터 사람 설정 — 새 판 사람'), ('cp', "(c′) (c)에서 자동 채우기만 켜지 않음 — 새 판 R0 효과는 (c)와 (c′)의 차")):
    print(f'\n## {title}\n')
    print('| 봇 · 규모 · 난이도 | 승리 | S | 파산 | 판정 순자산 중앙(억) | 2~4년 통 84개월 | 120개월 | 판정 달 | **2~4년 통 85~150 최솟값** | 1~4년 통 0인 달 있는 판 | 최저 현금 중앙(억) · 달 | 36개월 현금(억) | 대출 최대(억) |')
    print('|---|---|---|---|---|---|---|---|---|---|---|---|---|')
    for t in TIERS:
        for d in DIFFS:
            for b in BOTS:
                vals = {}
                for sd in SIDES:
                    g = load(f'{B}/{sd}/{br}-{b}-{d}-{t}.txt')
                    if g: vals[sd] = summ(g)
                if not vals: continue
                print(f"| {b} {t} {d} | {fmt(vals,'win')} | {fmt(vals,'s')} | {fmt(vals,'bk')} | {fmt(vals,'nw','{:.2f}')} | {fmt(vals,'a84','{:.1f}')} | {fmt(vals,'a120','{:.1f}')} | {fmt(vals,'av','{:.1f}')} | **{fmt(vals,'min24','{:.1f}')}** | {fmt(vals,'z14')} | {fmt(vals,'cmin','{:.2f}')} · {fmt(vals,'cminm')} | {fmt(vals,'c36','{:.2f}')} | {fmt(vals,'loan','{:.2f}')} |")

print('\n## (a) 제안 쪽이 main과 바이트 같은가 (`ca` 포함 전체)\n')
for sd in SIDES[1:]:
    fs = sorted(f for f in os.listdir(f'{B}/{sd}') if f.startswith('a-') and f.endswith('.txt'))
    if not fs: print(f'- {sd}: (a) 돌리지 않음'); continue
    diff = [f for f in fs if open(f'{B}/{sd}/{f}', encoding='utf-8').read() != open(f'{B}/main/{f}', encoding='utf-8').read()]
    print(f"- {sd}: (a) {len(fs)}개 중 다름 {len(diff)}개" + (' — ' + ', '.join(diff) if diff else ''))

print('\n## 방향 E ≥ N ≥ H · 붕괴 문턱 ㄴ(Hard 파산 ≤ Normal + 6 · 승리 ≥ 32) — (a) · (b)의 각 쪽\n')
for br in ('a', 'b'):
    for sd in SIDES:
        for b in BOTS:
            for t in TIERS:
                gs = [load(f'{B}/{sd}/{br}-{b}-{d}-{t}.txt') for d in DIFFS]
                if not all(gs): continue
                bk = [sum(map(BK, g.values())) for g in gs]; s = [sum(map(S, g.values())) for g in gs]; hw = sum(map(W, gs[2].values()))
                ok = bk[0] <= bk[1] <= bk[2] and s[0] >= s[1] >= s[2]; col = bk[2] <= bk[1] + 6 and hw >= 32
                print(f"- ({br}) {sd} {b} {t}: 파산 {'·'.join(map(str, bk))} · S {'·'.join(map(str, s))} → 방향 {'지킴' if ok else '**어김**'} · ㄴ {'안' if col else '**밖**'}")

print('\n## R0 켬 · 끔 한 표 — 같은 쪽 안에서 자동 통입 켬 → 끔 (이어받은 판 b → b′ · 새 판 c → c′)\n')
print('| 쪽 · 봇 · 규모 | 갈래 | 승리 | 파산 | 판정 순자산 중앙(억) | 2~4년 통 120개월 | **2~4년 통 85~150 최솟값** | 1~4년 통 0인 달 있는 판 |')
print('|---|---|---|---|---|---|---|---|')
for on, off, nm in (('b', 'bp', '이어받은 판 b → b′'), ('c', 'cp', '새 판 c → c′')):
    for sd in SIDES:
        for t in TIERS:
            for b in BOTS:
                g1 = load(f'{B}/{sd}/{on}-{b}-normal-{t}.txt'); g2 = load(f'{B}/{sd}/{off}-{b}-normal-{t}.txt')
                if not (g1 and g2): continue
                x, y = summ(g1), summ(g2)
                c = lambda k, f='{:.0f}': f"{f.format(x[k])} → {f.format(y[k])}"
                print(f"| {sd} {b} {t} Normal | {nm} | {c('win')} | {c('bk')} | {c('nw','{:.2f}')} | {c('a120','{:.1f}')} | **{c('min24','{:.1f}')}** | {c('z14')} |")
