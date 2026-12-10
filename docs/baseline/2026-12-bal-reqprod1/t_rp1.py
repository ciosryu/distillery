#!/usr/bin/env python3
"""[결정 #512] ② REQ-PROD-1 셈 (BAL · 읽는 법 = README §2). 실행: 저장소 루트에서 python3 docs/baseline/2026-12-bal-reqprod1/t_rp1.py
짝 t는 PERSEED 표(시드별 판 끝 순자산 · 파산 판 포함)로 셈. 같은 경로가 두 묶음에 들면 두 값이 같은지 확인(결정론 검사)."""
import math, re, statistics as st
R = 'docs/baseline/2026-12-bal-reqprod1/raw'
ROWS = {'B': '판정 행 P8_POLICY=B', 'A': '참고 행 정책 없음(A)'}
NW, BK, PAIRED = {}, {}, {}
for pol in ROWS:
    for g in (1, 2, 3, 4):
        f = f'{R}/{pol}-g{g}.txt'
        txt = open(f, encoding='utf-8').read().splitlines()
        per = False
        for l in txt:
            if '시드별 판 끝 순자산' in l: per = True; continue
            m = re.match(r'^\| (H\w+) [^|]*\| (\d+)/40 ', l)
            if m and not per: BK[(pol, m.group(1))] = int(m.group(2))
            if per and l.startswith('| H'):
                k = l.split('|')[1].strip().split(' ')[0]; v = [float(x) for x in l.split('|')[2].split(' · ')]
                assert len(v) == 40, (f, k)
                if (pol, k) in NW: assert NW[(pol, k)] == v, f'결정론 어긋남 {pol} {k}'
                NW[(pol, k)] = v
            if per and not l.strip(): per = False
            m = re.match(r'^PAIRED (\S+) − (\S+): (-?[\d.]+)억 · t (-?[\d.]+) · 이긴 시드 (\d+)/(\d+)', l)
            if m: PAIRED[(pol, m.group(1), m.group(2))] = (float(m.group(3)), float(m.group(4)), int(m.group(6)))

def pair(pol, a, b):
    d = [x - y for x, y in zip(NW[(pol, a)], NW[(pol, b)])]
    m = st.mean(d); sd = st.stdev(d); t = m / (sd / math.sqrt(len(d))) if sd > 0 else math.inf * (1 if m > 0 else -1)
    return m, t, sum(x > 0 for x in d), len(d)
def word(t): return '성립 쪽(t ≥ 2)' if t >= 2 else ('반대(t ≤ −2)' if t <= -2 else '보류')

FIX = [('HC', 'HA'), ('HC72', 'HA'), ('HC6', 'HA6'), ('HC672', 'HA6')]
for pol, name in ROWS.items():
    print(f'## {name}\n')
    print(f"파산 / 40: " + ' · '.join(f'{k} {v}' for (p, k), v in sorted(BK.items()) if p == pol) + '\n')
    m, t, w, n = pair(pol, 'HA', 'HE')
    one = '**① 성립**' if t >= 2 else ('① 위반' if t <= -2 else '① 보류')
    print(f'- 불변식 ①: HA − HE = {m:+.2f}억 · t {t:+.1f} · 이긴 시드 {w}/{n} → {one}')
    avg = sorted(((st.mean(v), k) for (p, k), v in NW.items() if p == pol), reverse=True)
    rank = [k for _, k in avg].index('HE') + 1
    print(f'  - HE 순위: 15경로 중 {rank}위 (경로 평균 순자산 높은 순: ' + ' · '.join(f'{k} {a:.2f}' for a, k in avg) + ')')
    print('\n- 불변식 ② (미리 고정한 넷):\n')
    print('| 짝 | 평균 차(억) | t | 이긴 시드 | 읽기 | 도구 PAIRED(생존 판만) |'); print('|---|---|---|---|---|---|')
    ts = []
    for a, b in FIX:
        m, t, w, n = pair(pol, a, b); ts.append(t); pd = PAIRED.get((pol, a, b))
        print(f"| {a} − {b} | {m:+.2f} | {t:+.1f} | {w}/{n} | {word(t)} | {'' if not pd else f'{pd[0]:+.2f} · t {pd[1]:+.1f} · {pd[2]}판'} |")
    win, lose = any(t >= 2 for t in ts), any(t <= -2 for t in ts)
    v = '**② 성립**' if win and lose else ('**② 불성립 — 늘 이김**' if win else ('**② 불성립 — 늘 짐**' if lose else '② 보류'))
    print(f'\n→ {v}\n')
    print('- 서술(판정 아님): ' + ' · '.join(f'{a} − {b} {pair(pol, a, b)[0]:+.2f} (t {pair(pol, a, b)[1]:+.1f})' for a, b in [('HD', 'HA'), ('HS', 'HA'), ('HD72', 'HA'), ('HB', 'HA'), ('HD6', 'HA6'), ('HS6', 'HA6'), ('HS672', 'HA6'), ('HD672', 'HA6')]) + '\n')

print('## B와 A의 방향 비교 (고정 넷)\n')
for a, b in FIX:
    mb, tb, _, _ = pair('B', a, b); ma, ta, _, _ = pair('A', a, b)
    flag = ' ← 방향 갈림' if (tb >= 2 and ta <= -2) or (tb <= -2 and ta >= 2) else ''
    print(f'- {a} − {b}: B {mb:+.2f} (t {tb:+.1f}) · A {ma:+.2f} (t {ta:+.1f}){flag}')
