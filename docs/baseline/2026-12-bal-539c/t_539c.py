#!/usr/bin/env python3
"""확인 시드 41 ~ 80 · P-BAL-17 요약 (BAL · 읽는 법 = README §4). 실행: 저장소 루트에서 python3 -I docs/baseline/2026-12-bal-539c/t_539c.py
raw는 80시드로 돌렸다 — 시드 1 ~ 40은 539 raw와 맞대는 재현 검사에만, 표는 41 ~ 80만 쓴다."""
import json, os, statistics as st
B = 'docs/baseline/2026-12-bal-539c/raw'; R539 = 'docs/baseline/2026-12-bal-539/raw'
C = range(41, 81)
def L(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def Lr(p): return {json.loads(l[3:])['seed']: l.strip() for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def med(v):
    v = [x for x in v if x is not None]; return st.median(v) if v else None
def f(p, seeds=C):
    d = L(p); g = [d[s] for s in seeds]
    w = sum(1 for x in g if x.get('v')); s = sum(1 for x in g if x.get('v') and x['v']['grade'] == 'S'); b = sum(1 for x in g if x.get('status') == 'bankrupt')
    m = med([(x['ca']['min24'][0] if isinstance(x['ca'].get('min24'), list) else x['ca'].get('min24')) for x in g if x.get('status') != 'bankrupt'])
    z = sum(1 for x in g if (x['ca'].get('zero14') or 0) > 0)
    nw = med([x['v']['nw'] / 1e8 for x in g if x.get('v')])
    return dict(W=w, S=s, bk=b, min24=m, z14=z, nw=nw)
print('# 확인 시드 41 ~ 80 · P-BAL-17 요약\n\n## 0. 재현 — 시드 1 ~ 40이 539 raw와 같은가(시드 독립 검사)\n')
for fn in sorted(os.listdir(B)):
    if not fn.endswith('.txt') or fn == 'META.txt': continue
    br, side, bot, d, t = fn[:-4].split('-'); ref = f'{R539}/{side}/{br}-{bot}-{d}-{t}.txt'
    a = Lr(f'{B}/{fn}'); assert sorted(a) == list(range(1, 81)), fn
    if os.path.exists(ref):
        o = Lr(ref); print(f'- {fn}: {sum(a[s] == o[s] for s in o)}/{len(o)} 같음')
    else: print(f'- {fn}: 맞댈 539 raw 없음(새 쪽)')
fmt = lambda v: '—' if v is None else (f'{v:.2f}' if isinstance(v, float) and v != int(v) else f'{v:g}')
print('\n## 1. 확인 (b) — 시드 41 ~ 80 · main → p2 (괄호 = 같은 칸 시드 1 ~ 40)\n')
print('| 봇 · 규모 | 1~4년 통 0인 달 있는 판 | 파산 | 판정 순자산 중앙(억) | 2~4년 통 85~150 최솟값 중앙 | S |'); print('|---|---|---|---|---|---|')
for bot in ('X0R', 'X0RD'):
    for t in ('standard', 'micro'):
        m = f(f'{B}/b-main-{bot}-normal-{t}.txt'); p = f(f'{B}/b-p2-{bot}-normal-{t}.txt')
        m0 = f(f'{B}/b-main-{bot}-normal-{t}.txt', range(1, 41)); p0 = f(f'{B}/b-p2-{bot}-normal-{t}.txt', range(1, 41))
        c = lambda k: f'{fmt(m[k])} → {fmt(p[k])} ({fmt(m0[k])} → {fmt(p0[k])})'
        print(f'| {bot} {t} Normal | {c("z14")} | {c("bk")} | {c("nw")} | {c("min24")} | {c("S")} |')
print('\n## 2. P-BAL-17 (a) — 시드 41 ~ 80 · S · 승리 · 파산 (main → p74만 → r1k10만 → p2)\n')
print('| 봇 · 칸 | S | 승리 | 파산 | 판정 순자산 중앙(억) | p2 − main S 중 p74만 몫 |'); print('|---|---|---|---|---|---|')
for bot in ('X0R', 'X0RD'):
    for d, t in (('normal', 'micro'), ('hard', 'standard')):
        sides = ['main', 'p74'] + (['r1k10'] if bot == 'X0RD' else []) + ['p2']
        r = {sd: f(f'{B}/a-{sd}-{bot}-{d}-{t}.txt') for sd in sides}
        j = lambda k: ' → '.join(fmt(r[sd][k]) for sd in sides)
        dp2 = r['p2']['S'] - r['main']['S']; d74 = r['p74']['S'] - r['main']['S']
        print(f'| {bot} {t} {d} | {j("S")} | {j("W")} | {j("bk")} | {j("nw")} | p2 {dp2:+d} · p74만 {d74:+d} |')
print('\n## 3. 알림 문턱 — 승리 −3 이상 · 파산 +3 이상 (main 대비, 41 ~ 80)\n')
hit = []
for fn in sorted(os.listdir(B)):
    if not fn.startswith('a-') or '-main-' in fn or not fn.endswith('.txt'): continue
    _, side, bot, d, t = fn[:-4].split('-'); r = f(f'{B}/{fn}'); m = f(f'{B}/a-main-{bot}-{d}-{t}.txt')
    if r['W'] - m['W'] <= -3 or r['bk'] - m['bk'] >= 3: hit.append(f'{fn}: 승리 {m["W"]} → {r["W"]} · 파산 {m["bk"]} → {r["bk"]}')
for bot in ('X0R', 'X0RD'):
    for t in ('standard', 'micro'):
        m = f(f'{B}/b-main-{bot}-normal-{t}.txt'); r = f(f'{B}/b-p2-{bot}-normal-{t}.txt')
        if r['W'] - m['W'] <= -3 or r['bk'] - m['bk'] >= 3: hit.append(f'b-p2 {bot} {t}: 승리 {m["W"]} → {r["W"]} · 파산 {m["bk"]} → {r["bk"]}')
print('\n'.join(f'- {h}' for h in hit) if hit else '- 없음')
