#!/usr/bin/env python3
"""P-BAL-11 대안 수입 갈래 — DV 묶음 D0F · D2F · D11F · D12F · D13F, 판정 봇 X0-R 같은 시드 짝(40시드 × 180개월).
본론 = D2F(비지터 센터 안 지음 · 대신하지 않음) 대 D0F. 「대안 시도」 = D11F(소주 3) · D12F(+B2B 25% · 60개월) · D13F(소주 4 + B2B).
쓰는 법: python3 dv_pair.py [<raw 폴더>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
POLS = ('D0F', 'D2F', 'D11F', 'D12F', 'D13F')
TIERS = ('standard', 'micro')
def load(pol, tier): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(f'{R}/dv-{pol}-{tier}.txt', encoding='utf-8') if l.startswith('#G ')}
def table(pol, tier):  # stdout 첫 표의 그 정책 줄: 최저 현금 중앙값(그 달) · 최대 대출 평균
    for l in open(f'{R}/dv-{pol}-{tier}.txt', encoding='utf-8'):
        if l.startswith(f'| {pol} '): c = [x.strip() for x in l.split('|')]; return c[3], c[4]
    return ('—',) * 2
W = lambda g: bool(g.get('v')); S = lambda g: W(g) and g['v'].get('grade') == 'S'; BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
f = lambda xs: f'{st.mean(xs):+.2f} ({t(xs):+.1f})' if len(xs) > 1 else '—'
def binom_cdf(k, n, p): return sum(math.comb(n, i) * p ** i * (1 - p) ** (n - i) for i in range(k + 1))
def cp(k, n, a=0.05):  # Clopper-Pearson 95% — 이분법
    def solve(fn):
        lo, hi = 0.0, 1.0
        for _ in range(60):
            mid = (lo + hi) / 2
            if fn(mid): hi = mid
            else: lo = mid
        return (lo + hi) / 2
    lo = 0.0 if k == 0 else solve(lambda p: 1 - binom_cdf(k - 1, n, p) >= a / 2)
    hi = 1.0 if k == n else solve(lambda p: binom_cdf(k, n, p) <= a / 2)
    return lo, hi
def mcnemar(b, c):  # 정확 양측
    n = b + c
    if n == 0: return 1.0
    return min(1.0, 2 * sum(math.comb(n, i) for i in range(min(b, c) + 1)) / 2 ** n)
D = {(p, tr): load(p, tr) for p in POLS for tr in TIERS}

print('PAIR')
print('| 규모 | 갈래 | 승리 판 | S | 파산(95% CI) | 파산 달 중앙 | 판정 순자산 짝 차 vs D0F(억 · t · 둘 다 승리) | 180개월 순자산 짝 차 vs D0F(억 · t · 40판) | 180개월 순자산 평균 | 최저 현금 중앙값(그 달) | 최대 대출 평균 |')
print('|' + '---|' * 11)
for tr in TIERS:
    base = D[('D0F', tr)]
    for p in POLS:
        a = D[(p, tr)]; b = p == 'D0F'
        both = [k for k in a if W(a[k]) and W(base[k])]
        dv = [(a[k]['v']['nw'] - base[k]['v']['nw']) / 1e8 for k in both]; de = [(a[k]['nwEnd'] - base[k]['nwEnd']) / 1e8 for k in a]
        nb = sum(map(BK, a.values())); lo, hi = cp(nb, len(a))
        bm = [g.get('endMonth') for g in a.values() if BK(g)]
        mc, ml = table(p, tr)
        print(f"| {tr} | {p} | {sum(map(W, a.values()))} | {sum(map(S, a.values()))} | {nb} / {len(a)} ({lo*100:.0f} ~ {hi*100:.0f}%) | {st.median(bm) if bm else '—'} | {'—' if b else f(dv) + f' · n {len(both)}'} | {'—' if b else f(de)} | {st.mean(g['nwEnd'] for g in a.values()) / 1e8:.2f}억 | {mc} | {ml} |")
print()
print('CONTRAST')
print('| 규모 | 비교 | 파산 갈림(앞만 · 뒤만) · McNemar p | S 갈림(앞만 · 뒤만) | 판정 순자산 짝 차(억 · t · 둘 다 승리) | 180개월 순자산 짝 차(억 · t · 40판) |')
print('|' + '---|' * 6)
for tr in TIERS:
    for x, y, lab in (('D2F', 'D0F', '본론: D2F − D0F(비지터 센터 안 지음)'), ('D11F', 'D2F', 'D11F − D2F(소주 3으로 대신)'), ('D12F', 'D11F', 'D12F − D11F(B2B 몫)'), ('D13F', 'D12F', 'D13F − D12F(소주 4)')):
        a, b = D[(x, tr)], D[(y, tr)]
        ba = sum(1 for k in a if BK(a[k]) and not BK(b[k])); bb = sum(1 for k in a if BK(b[k]) and not BK(a[k]))
        sa = sum(1 for k in a if S(a[k]) and not S(b[k])); sb = sum(1 for k in a if S(b[k]) and not S(a[k]))
        both = [k for k in a if W(a[k]) and W(b[k])]
        dv = [(a[k]['v']['nw'] - b[k]['v']['nw']) / 1e8 for k in both]; de = [(a[k]['nwEnd'] - b[k]['nwEnd']) / 1e8 for k in a]
        print(f"| {tr} | {lab} | {ba} · {bb} · p {mcnemar(ba, bb):.2g} | {sa} · {sb} | {f(dv)} · n {len(both)} | {f(de)} |")
print()
print('SOJU')
print('| 규모 | 갈래 | 소주 매출 1 · 2 · 3 · 5년(억 · 평균) | 소주 생산 1년(LPA) | 판매 ÷ 수요 병(1 ~ 5년) | 출고가 ÷ 권장가(1 · 3 · 5년 · 병 가중) | 36개월 탱크(LPA) · 병 재고 | B2B 실현 몫(1 ~ 5년) | 현물 단가 ÷ 원가 |')
print('|' + '---|' * 9)
for tr in TIERS:
    for p in POLS:
        a = list(D[(p, tr)].values()); n = len(a)
        def col(yr, i): return sum(g['soju']['y'].get(str(yr), [0] * 11)[i] for g in a)
        rev = ' · '.join(f'{col(y, 0) / n / 1e8:.2f}' for y in (1, 2, 3, 5))
        sd = sum(col(y, 1) for y in range(1, 6)) / max(1, sum(col(y, 8) for y in range(1, 6)))
        pr = ' · '.join(f'{col(y, 9) / col(y, 10):.2f}' if col(y, 10) else '—' for y in (1, 3, 5))
        tank = st.mean(g['soju']['stock'].get('36', [0, 0])[1] for g in a); bot = st.mean(g['soju']['stock'].get('36', [0, 0])[0] for g in a)
        b2 = sum(col(y, 4) for y in range(1, 6)); mp = sum(col(y, 5) for y in range(1, 6)); c = sum(col(y, 6) for y in range(1, 6)); r = sum(col(y, 7) for y in range(1, 6))
        yrs = [col(y, 4) / col(y, 5) for y in range(1, 6) if col(y, 5)]
        sh = f'{b2 / mp:.3f} ({min(yrs):.3f} ~ {max(yrs):.3f})' if b2 else '—'
        print(f"| {tr} | {p} | {rev} | {col(1, 2) / n:,.0f} | {sd:.3f} | {pr} | {tank:,.0f} · {bot:,.0f} | {sh} | {f'{r / c:.2f}' if c else '—'} |")
print()
print('- 소주 칸은 그 해에 살아 있던 판만 더한다(파산 뒤 해는 0). 매출 평균은 40판으로 나눈다.')
print('- 출고가 ÷ 권장가 = Σ 판매 병 × 그달 출고가 ÷ Σ 판매 병 × 그달 `currentSuggested`(BAL 로컬 패치 [9] · [10]).')
