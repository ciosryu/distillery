#!/usr/bin/env python3
"""P-BAL-18 셈 — 확인 시드 161~240 추가(Normal · 두 봇 · 표준/마이크로). 값을 다시 고르지 않고 확인만 넓힌다.
실행: 저장소 루트에서 python3 -I docs/baseline/2026-12-bal-s543/t_s543b.py"""
import json, math
B = 'docs/baseline/2026-12-bal-s543'
CUR = {'standard': 2_030_000_000, 'micro': 2_680_000_000}
PICK = {'standard': 2_070_000_000, 'micro': 2_550_000_000}  # §6 ⓐ 규칙으로 고른 값
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def raw(p): return {json.loads(l[3:])['seed']: l for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def isS(g, t, base):
    v = g.get('v')
    return bool(v) and v['nw'] >= v['sTarget'] - CUR[t] + base and (v.get('q') or 0) >= 80 and (v.get('aw') or 0) >= 0.2
BOTS = ('X0R', 'X0RD'); TIERS = ('standard', 'micro')
H = {'선택 1~80': range(1, 81), '확인 81~160': range(81, 161), '추가 161~240': range(161, 241), '확인 합 81~240': range(81, 241), '전체 1~240': range(1, 241)}
print('# P-BAL-18 셈\n\n## 0. 검산: 시드 1~160이 A raw와 바이트 같은가\n')
D = {}
for b in BOTS:
    for t in TIERS:
        n = raw(f'{B}/raw-b/x0r-{b}-normal-{t}-240.txt'); o = raw(f'{B}/raw/x0r-{b}-normal-{t}-160.txt')
        assert sorted(n) == list(range(1, 241)), (b, t)
        same = sum(n[i] == o[i] for i in range(1, 161)); print(f'- {b} {t}: {same}/160 같음'); assert same == 160
        D[b, t] = load(f'{B}/raw-b/x0r-{b}-normal-{t}-240.txt')
print('\n## 1. S 수(두 봇 평균 · /80 환산) — 「규칙으로 고른 값」 vs 「지금 값 그대로」\n')
for t in TIERS:
    print(f'### {t}\n\n| 구간 | 판 | 고른 값 {PICK[t]/1e8:.1f}억: X0R · X0RD · 평균(/80) | 지금 값 {CUR[t]/1e8:.1f}억: X0R · X0RD · 평균(/80) |\n|---|---|---|---|')
    for name, r in H.items():
        n = len(r); row = [name, str(n)]
        for base in (PICK[t], CUR[t]):
            c = [sum(isS(D[b, t][i], t, base) for i in r) for b in BOTS]
            a = sum(c) / 2 * 80 / n; row.append(f'{c[0]} · {c[1]} · **{a:.1f}**')
        print('| ' + ' | '.join(row) + ' |')
    # 이항 1sd (띠 중앙 23/80 기준, 두 봇 평균이라 판 수 2n)
    print()
    for name in ('추가 161~240', '확인 합 81~240'):
        n = len(H[name]); p = 23 / 80; sd = math.sqrt(p * (1 - p) / (2 * n)) * 80
        print(f'- {name}: 띠 20~26/80, 1sd ≈ {sd:.1f}/80')
    print()
print('## 2. 161~240 승 · 파산(참고)\n')
for b in BOTS:
    for t in TIERS:
        r = range(161, 241); d = D[b, t]
        print(f'- {b} {t}: W {sum(bool(d[i].get("v")) for i in r)}/80 · bk {sum(d[i].get("status") == "bankrupt" for i in r)}/80')
