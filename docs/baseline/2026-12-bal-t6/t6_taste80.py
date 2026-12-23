#!/usr/bin/env python3
"""차례 6 취향 80시드 확인(PM 청 · 읽는 법 미리 고정): 마이크로 X0-R · X0RD(PM 범위) + 표준 X0-R(MGT 권고 · 보탬) × 취향 Easy · Hard + Normal × 시드 1 ~ 80. Hard − Easy 짝도 보고(판정 줄 아님).
(가) 80판 짝 차에서 Hard > Normal이 |t| ≥ 2로 서면 「취향 Hard 방향 거꾸로」 = #494 (C) 흠. (나) 안 서면 「취향 = 효과 작음 · 방향 없음」 → ③ 효과 없음 표시.
시드 1 ~ 40(고른 시드 · 본 측정과 같아야) · 41 ~ 80(확인 시드)도 따로.
쓰는 법: python3 t6_taste80.py"""
import json, os, statistics as st, math
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, 'raw80')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
print('| 규모 | 봇 | 취향 | 시드 | 짝 차(억 · t) | 양수 판 | 읽기 |')
print('|---|---|---|---|---|---|---|')
verdict = []
for tier, name, tag in (('micro', 'X0-R', 'X0R'), ('micro', 'X0RD', 'X0RD'), ('standard', 'X0-R', 'X0R')):
    if not os.path.exists(f'{R}/x0r-{tag}-normal-{tier}-80.txt'): continue
    N = load(f'{R}/x0r-{tag}-normal-{tier}-80.txt'); E = load(f'{R}/x0r-{tag}-tasteE-{tier}-80.txt')
    for k, lab in (('tasteE', 'Easy − N'), ('tasteH', 'Hard − N'), ('HE', 'Hard − Easy(보고)')):
        A = load(f'{R}/x0r-{tag}-tasteH-{tier}-80.txt') if k == 'HE' else load(f'{R}/x0r-{tag}-{k}-{tier}-80.txt')
        if k == 'HE': N_ = N; N = E
        for sl, ss in (('1 ~ 40', range(1, 41)), ('41 ~ 80', range(41, 81)), ('1 ~ 80', range(1, 81))):
            d = [(A[s]['nwEnd'] - N[s]['nwEnd']) / 1e8 for s in ss]; m, tt = st.mean(d), t(d)
            rd = '—'
            if sl == '1 ~ 80':
                if k == 'HE': rd = '보고'
                elif k == 'tasteH': rd = '**(가) 거꾸로 섬**' if (m > 0 and abs(tt) >= 2) else '(나) 서지 않음'
                else: rd = '거꾸로 섬(Easy < Normal)' if (m < 0 and abs(tt) >= 2) else '서지 않음 / 지킴'
                verdict.append(f'{tier} {name} {lab}: {rd}')
            print(f'| {tier} | {name} | {lab} | {sl} | {m:+.2f} ({tt:+.1f}) | {sum(x > 0 for x in d)} / {len(d)} | {rd} |')
        if k == 'HE': N = N_
print()
print('- ' + '\n- '.join(verdict))
