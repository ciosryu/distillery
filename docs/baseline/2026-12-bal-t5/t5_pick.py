#!/usr/bin/env python3
"""차례 5 [결정 #491] — S 순자산 문턱 후보별 X0-R · X0RD S와 평균(목표: 평균이 M3 띠 10 ~ 13 안 · 약 11 ~ 12).
정적 재평가(봇은 문턱을 읽지 않는다 — ../2026-12-bal-s README §2). 계산 함수는 ../2026-12-bal-s/s_sweep.py를 그대로 쓴다.
쓰는 법: python3 t5_pick.py [<raw 폴더>] (인자 없으면 이 폴더 raw — x0r-*-<tier>.txt · g-X-<tier>.txt)"""
import os, sys, statistics as st, importlib.util
sys.dont_write_bytecode = True  # s_sweep을 불러도 __pycache__를 남기지 않는다
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
SW = os.path.join(HERE, '../2026-12-bal-s/s_sweep.py')
sys.argv = [SW, R, R]
spec = importlib.util.spec_from_file_location('s_sweep', SW); sw = importlib.util.module_from_spec(spec); spec.loader.exec_module(sw)
S, bots, ORDER, BASE = sw.S, sw.bots, sw.ORDER, sw.BASE
def frange(a, b, step):
    x = a
    while x <= b + 1e-9: yield round(x, 2); x += step
RANGE = {'standard': (17.0, 22.0), 'micro': (22.5, 28.0)}
print('도구 점검 — 지금 문턱에서 다시 센 S = #G v.grade S:')
for tier in ('standard', 'micro'):
    for b in ORDER:
        gs = bots.get((b, tier), [])
        if not gs: continue
        g_s = sum(1 for g in gs if g.get('v') and g['v'].get('grade') == 'S')
        print(f'  {tier} {b}: 다시 셈 {S(gs, tier)} · #G {g_s} · {"같음" if S(gs, tier) == g_s else "다름"}')
for tier in ('standard', 'micro'):
    lo, hi = RANGE[tier]
    print(f'\n## {tier} — 문턱 후보(억 · 0.25 단위) · 지금 {BASE[tier] / 1e8:g}억')
    print('| 문턱(억) | X0-R | X0RD | 평균(X0-R · X0RD) | 띠 10 ~ 13 | X0 | 증산 X0-R | X12F | X13F | X22F | X7F | X0-R 판정 순자산 중앙 ÷ 문턱 |')
    print('|' + '---|' * 12)
    xr = [g for g in bots[('X0-R', tier)] if g.get('v')]
    med = st.median(g['v']['nw'] for g in xr)
    for b in frange(lo, hi, 0.25):
        r = dict(zip(ORDER, sw.row(tier, base=b * 1e8)))
        m = (r['X0-R'] + r['X0RD']) / 2
        mark = '**안**' if 10 <= m <= 13 else ''
        print(f"| {b:.2f}{' (지금)' if abs(b * 1e8 - BASE[tier]) < 1 else ''} | {r['X0-R']} | {r['X0RD']} | {m:.1f} | {mark} | {r['X0']} | {r['증산 X0-R']} | {r['X12F']} | {r['X13F']} | {r['X22F']} | {r['X7F']} | {med / (b * 1e8):.2f} |")
    print(f'- X0-R 판정 순자산 중앙 {med / 1e8:.2f}억(승리 {len(xr)}판 · M5 보고만 — [제안 P-BAL-9])')
    # 0.05억 단위 — 평균이 띠 안인 구간을 좁혀 본다(가운데 고르기 · bal-turn5 §3)
    inb = [b for b in frange(lo, hi, 0.05) if 10 <= (S(bots[('X0-R', tier)], tier, base=b * 1e8) + S(bots[('X0RD', tier)], tier, base=b * 1e8)) / 2 <= 13]
    if inb:
        print(f'- 0.05억 단위 — 평균이 띠 10 ~ 13 안인 문턱: {inb[0]:.2f} ~ {inb[-1]:.2f}억(가운데 {(inb[0] + inb[-1]) / 2:.3f}억) · 끊긴 곳 {"없음" if len(inb) == round((inb[-1] - inb[0]) / 0.05) + 1 else "있음"}')
        print('| 문턱(억) | X0-R | X0RD | 평균 |')
        print('|---|---|---|---|')
        for b in frange(inb[0] - 0.1, inb[-1] + 0.1, 0.05):
            a, d = S(bots[('X0-R', tier)], tier, base=b * 1e8), S(bots[('X0RD', tier)], tier, base=b * 1e8)
            print(f'| {b:.2f} | {a} | {d} | {(a + d) / 2:.1f} |')
    else:
        print('- 평균이 띠 10 ~ 13 안인 문턱이 0.05억 단위에서 없다 → 한 번으로 띠에 못 든다([결정 #491] — PM · 오너께)')
